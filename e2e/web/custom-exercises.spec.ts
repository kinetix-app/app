import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';

test.use({ actionTimeout: 10000 });

const api = process.env.KINETIX_API_URL ?? 'http://127.0.0.1:18143';
const users = ['', '_B'].map((suffix) => ({
  email: process.env[`KINETIX_E2E_EMAIL${suffix}`],
  password: process.env[`KINETIX_E2E_PASSWORD${suffix}`],
}));

async function request(pathSuffix: string, method = 'GET', body?: unknown, second = false) {
  const user = users[second ? 1 : 0];
  if (!user.email || !user.password || users[0].email === users[1].email)
    throw new Error('Two private test identities required');
  return fetch(`${api}/api/v1${pathSuffix}`, {
    method,
    headers: {
      Authorization: `Basic ${Buffer.from(`${user.email}:${user.password}`).toString('base64')}`,
      'Content-Type': 'application/json',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function signIn(page: Page) {
  await page.goto('/');
  await page.getByLabel('Email', { exact: true }).fill(users[0].email!);
  await page.getByLabel('Password', { exact: true }).fill(users[0].password!);
  const me = page.waitForResponse((response) => response.url().endsWith('/api/v1/auth/me'));
  await page.getByRole('button', { name: /^Sign in/ }).click();
  expect((await me).status()).toBe(200);
  await expect(page.getByRole('button', { name: 'Start workout', exact: true })).toBeVisible();
}

test('custom exercises full-stack create, image upload, origin filter, edit, delete, reload and isolation', async ({
  page,
}) => {
  test.setTimeout(120000);
  if (process.env.APP_ENV !== 'test' || !process.env.DATABASE_URL?.endsWith('_test'))
    throw new Error('Use an isolated run-owned test database');

  await page.setViewportSize({ width: 390, height: 844 });

  // Prepare both synthetic accounts so onboarding is complete.
  for (const second of [false, true]) {
    expect((await request('/auth/me', 'GET', undefined, second)).status).toBe(200);
    expect(
      (
        await request(
          '/me/profile',
          'PATCH',
          {
            display_name: second ? 'Custom user B' : 'Custom user A',
            age: 29,
            sex: 'male',
            activity_level: 'moderate',
            height_cm: '178',
            weight_kg: '76',
            measurement_system: 'metric',
            timezone: 'Europe/Madrid',
          },
          second,
        )
      ).status,
    ).toBe(200);
    expect(
      (await request('/me/objective', 'PUT', { objective: 'maintain_weight' }, second)).status,
    ).toBe(200);
  }

  // Clean any stale draft before starting.
  const staleDraft = await (await request('/session-drafts')).json();
  if (staleDraft) {
    expect(
      (await request(`/session-drafts/${staleDraft.client_session_id}`, 'DELETE')).status,
    ).toBe(204);
  }

  const suffix = Date.now().toString(36);
  const initialName = `E2E Split Squat ${suffix}`;
  const editedName = `E2E Split Squat Pro ${suffix}`;
  const sampleImage = path.resolve(__dirname, '../../assets/images/icon.png');

  await signIn(page);

  // Open ExercisePicker via New routine.
  await page.getByRole('tab', { name: 'Workout', exact: true }).click();
  await page.getByRole('button', { name: /^(New routine|Create routine)$/ }).click();
  await page.getByRole('button', { name: 'Add exercise', exact: true }).click();

  // Open Create exercise form.
  await page.getByRole('button', { name: 'Create exercise', exact: true }).click();
  await expect(page.getByText('New exercise', { exact: true })).toBeVisible();

  // Validation rejects empty name.
  await page.getByRole('button', { name: 'Create exercise', exact: true }).click();
  await expect(page.getByText('Enter an exercise name.', { exact: true })).toBeVisible();

  // Fill fields and attach a sample photo.
  await page.getByLabel('Exercise name', { exact: true }).fill(initialName);
  await page
    .getByLabel('Description (optional)', { exact: true })
    .fill('Controlled eccentric tempo.');
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Choose exercise photo', exact: true }).click(),
  ]);
  await chooser.setFiles(sampleImage);
  await expect(
    page.getByRole('button', { name: 'Remove exercise photo', exact: true }),
  ).toBeVisible();

  // Submit creation and verify 201 + auto-selection.
  const createRes = page.waitForResponse(
    (res) => res.request().method() === 'POST' && res.url().endsWith('/api/v1/exercises'),
  );
  await page.getByRole('button', { name: 'Create exercise', exact: true }).click();
  const createdResponse = await createRes;
  expect(createdResponse.status()).toBe(201);
  const created = (await createdResponse.json()) as { id: number; image_url: string | null };
  expect(created.image_url).toMatch(/^\/api\/v1\/exercises\/\d+\/picture\?v=/);

  // Returned to picker with new exercise auto-selected.
  await expect(page.getByRole('button', { name: 'Add exercises (1)', exact: true })).toBeVisible();

  // Origin filter -> Custom shows our exercise with Custom badge.
  await page.getByRole('button', { name: 'Custom', exact: true }).click();
  await expect(page.getByText(initialName, { exact: true })).toBeVisible();

  // Open ExerciseDetails and edit via 3-dot menu.
  await page.getByRole('button', { name: `Details for ${initialName}`, exact: true }).click();
  await expect(page.getByText('Controlled eccentric tempo.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Exercise options', exact: true }).click();
  await page.getByRole('button', { name: 'Edit exercise', exact: true }).click();
  await page.getByLabel('Exercise name', { exact: true }).fill(editedName);

  const patchRes = page.waitForResponse(
    (res) =>
      res.request().method() === 'PATCH' && res.url().endsWith(`/api/v1/exercises/${created.id}`),
  );
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  expect((await patchRes).status()).toBe(200);
  await expect(page.getByText(editedName, { exact: true })).toBeVisible();

  // Two-account isolation check via live API.
  const bobList = await (await request('/exercises?origin=custom', 'GET', undefined, true)).json();
  expect(bobList.items.some((item: { id: number }) => item.id === created.id)).toBe(false);
  expect((await request(`/exercises/${created.id}`, 'GET', undefined, true)).status).toBe(404);
  expect((await request(`/exercises/${created.id}/picture`, 'GET', undefined, true)).status).toBe(
    404,
  );

  // Reload persistence check, then delete via 3-dot menu.
  await page.reload();
  await signIn(page);
  await page.getByRole('tab', { name: 'Workout', exact: true }).click();
  await page.getByRole('button', { name: /^(New routine|Create routine)$/ }).click();
  await page.getByRole('button', { name: 'Add exercise', exact: true }).click();
  await page.getByRole('button', { name: 'Custom', exact: true }).click();
  await expect(page.getByText(editedName, { exact: true })).toBeVisible();

  await page.getByRole('button', { name: `Details for ${editedName}`, exact: true }).click();
  await page.getByRole('button', { name: 'Exercise options', exact: true }).click();
  await page.getByRole('button', { name: 'Delete exercise', exact: true }).click();
  const deleteRes = page.waitForResponse(
    (res) =>
      res.request().method() === 'DELETE' && res.url().endsWith(`/api/v1/exercises/${created.id}`),
  );
  await page.getByRole('button', { name: 'Delete exercise', exact: true }).click();
  expect((await deleteRes).status()).toBe(204);
  await expect(page.getByText(editedName, { exact: true })).toHaveCount(0);
});

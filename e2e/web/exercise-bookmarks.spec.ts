import { expect, test, type Page } from '@playwright/test';

test.use({ actionTimeout: 10000 });

const api = process.env.KINETIX_API_URL ?? 'http://127.0.0.1:18129';
const users = ['', '_B'].map((suffix) => ({
  email: process.env[`KINETIX_E2E_EMAIL${suffix}`],
  password: process.env[`KINETIX_E2E_PASSWORD${suffix}`],
}));

async function request(path: string, method = 'GET', body?: unknown, second = false) {
  const user = users[second ? 1 : 0];
  if (!user.email || !user.password || users[0].email === users[1].email)
    throw new Error('Two private test identities required');
  return fetch(`${api}/api/v1${path}`, {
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

test('exercise bookmarks toggle, filter popup, reload persistence, failure retry and account isolation', async ({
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
            display_name: second ? 'Bookmark user B' : 'Bookmark user A',
            age: 30,
            sex: 'male',
            activity_level: 'moderate',
            height_cm: '175',
            weight_kg: '75',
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

  // Ensure seeded catalogue exists and start from clean bookmark/draft state.
  const catalogue = (await (await request('/exercises?limit=100&name=Acceptance')).json())
    .items as { id: number; name: string; bookmarked: boolean }[];
  const expectedNames = [
    'Acceptance press',
    'Acceptance row',
    'Acceptance squat',
    'Acceptance cardio',
  ];
  if (!expectedNames.every((name) => catalogue.some((item) => item.name === name)))
    throw new Error('Seed the synthetic Acceptance exercises in the isolated catalogue');

  for (const item of catalogue) {
    if (item.bookmarked)
      expect((await request(`/exercises/${item.id}/bookmark`, 'DELETE')).status).toBe(200);
  }
  const staleDraft = await (await request('/session-drafts')).json();
  if (staleDraft) {
    expect(
      (await request(`/session-drafts/${staleDraft.client_session_id}`, 'DELETE')).status,
    ).toBe(204);
  }

  await signIn(page);

  // 1. Routine creation picker: toggle bookmarks and verify filter popup + Cancel/Save.
  await page.getByRole('tab', { name: 'Workout', exact: true }).click();
  await page.getByRole('button', { name: /^(New routine|Create routine)$/ }).click();
  await page.getByRole('button', { name: 'Add exercise', exact: true }).click();

  const savePress = page.getByRole('button', { name: 'Save Acceptance press', exact: true });
  await expect(savePress).toBeVisible();
  const putPress = page.waitForResponse(
    (res) => res.request().method() === 'PUT' && res.url().endsWith('/bookmark'),
  );
  await savePress.click();
  expect((await putPress).status()).toBe(200);
  await expect(
    page.getByRole('button', { name: 'Remove Acceptance press from saved', exact: true }),
  ).toBeVisible();

  const putCardio = page.waitForResponse(
    (res) => res.request().method() === 'PUT' && res.url().endsWith('/bookmark'),
  );
  await page.getByRole('button', { name: 'Save Acceptance cardio', exact: true }).click();
  expect((await putCardio).status()).toBe(200);
  await expect(
    page.getByRole('button', { name: 'Remove Acceptance cardio from saved', exact: true }),
  ).toBeVisible();

  // Cancel in filter popup must not apply saved filter.
  await page.getByRole('button', { name: /^Filter body parts/ }).click();
  await page.getByRole('checkbox', { name: 'Saved exercises only', exact: true }).click();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Remove saved exercises filter', exact: true }),
  ).toHaveCount(0);
  await expect(page.getByText('Acceptance row', { exact: true })).toBeVisible();

  // Save in filter popup filters to saved exercises only.
  await page.getByRole('button', { name: /^Filter body parts/ }).click();
  await page.getByRole('checkbox', { name: 'Saved exercises only', exact: true }).click();
  const filteredReq = page.waitForResponse(
    (res) =>
      res.request().method() === 'GET' &&
      res.url().includes('/api/v1/exercises') &&
      res.url().includes('bookmarked=true'),
  );
  await page.getByRole('button', { name: 'Save filters', exact: true }).click();
  expect((await filteredReq).status()).toBe(200);
  await expect(
    page.getByRole('button', { name: 'Remove saved exercises filter', exact: true }),
  ).toBeVisible();
  await expect(page.getByText('Acceptance press', { exact: true })).toBeVisible();
  await expect(page.getByText('Acceptance cardio', { exact: true })).toBeVisible();
  await expect(page.getByText('Acceptance row', { exact: true })).toHaveCount(0);

  // Unbookmarking inside saved-only view removes that item immediately.
  const delCardio = page.waitForResponse(
    (res) => res.request().method() === 'DELETE' && res.url().endsWith('/bookmark'),
  );
  await page
    .getByRole('button', { name: 'Remove Acceptance cardio from saved', exact: true })
    .click();
  expect((await delCardio).status()).toBe(200);
  await expect(page.getByText('Acceptance cardio', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Acceptance press', { exact: true })).toBeVisible();

  // Removing active Saved badge restores full catalogue with persisted bookmark state.
  await page.getByRole('button', { name: 'Remove saved exercises filter', exact: true }).click();
  await expect(page.getByText('Acceptance row', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Remove Acceptance press from saved', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Save Acceptance cardio', exact: true }),
  ).toBeVisible();

  // 2. Reload persistence + workout creation picker (OngoingSession -> ExercisePicker).
  await page.reload();
  await signIn(page);
  await page.getByRole('button', { name: 'Start workout', exact: true }).click();
  await page.getByRole('button', { name: 'Add exercise', exact: true }).click();

  await expect(
    page.getByRole('button', { name: 'Remove Acceptance press from saved', exact: true }),
  ).toBeVisible();

  // Filter saved exercises in workout picker too.
  await page.getByRole('button', { name: /^Filter body parts/ }).click();
  await page.getByRole('checkbox', { name: 'Saved exercises only', exact: true }).click();
  await page.getByRole('button', { name: 'Save filters', exact: true }).click();
  await expect(page.getByText('Acceptance press', { exact: true })).toBeVisible();
  await expect(page.getByText('Acceptance row', { exact: true })).toHaveCount(0);

  // 3. Failure handling: failed DELETE keeps saved state and alerts, retry succeeds.
  let failOnce = true;
  await page.route('**/api/v1/exercises/*/bookmark', async (route) => {
    if (failOnce && route.request().method() === 'DELETE') {
      failOnce = false;
      await route.fulfill({ status: 503, body: '{"detail":"unavailable"}' });
      return;
    }
    await route.continue();
  });
  await page
    .getByRole('button', { name: 'Remove Acceptance press from saved', exact: true })
    .click();
  await expect(
    page.getByText('Could not update saved exercise. Try again.', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Remove Acceptance press from saved', exact: true }),
  ).toBeVisible();

  // Retry succeeds and clears the saved list.
  const delPress = page.waitForResponse(
    (res) => res.request().method() === 'DELETE' && res.url().endsWith('/bookmark'),
  );
  await page
    .getByRole('button', { name: 'Remove Acceptance press from saved', exact: true })
    .click();
  expect((await delPress).status()).toBe(200);
  await expect(
    page.getByText('No saved exercises match your filters.', { exact: true }),
  ).toBeVisible();

  // 4. Two-account isolation check via live API.
  const press = catalogue.find((item) => item.name === 'Acceptance press')!;
  expect((await request(`/exercises/${press.id}/bookmark`, 'PUT')).status).toBe(200);
  const userBSaved = await (
    await request('/exercises?bookmarked=true', 'GET', undefined, true)
  ).json();
  expect(userBSaved.items).toEqual([]);
  const userBDetail = await (
    await request(`/exercises/${press.id}`, 'GET', undefined, true)
  ).json();
  expect(userBDetail.bookmarked).toBe(false);

  // Clean up test bookmark and workout draft.
  expect((await request(`/exercises/${press.id}/bookmark`, 'DELETE')).status).toBe(200);
  const activeDraft = await (await request('/session-drafts')).json();
  if (activeDraft) {
    expect(
      (await request(`/session-drafts/${activeDraft.client_session_id}`, 'DELETE')).status,
    ).toBe(204);
  }
});

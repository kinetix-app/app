import { expect, test, type Page } from '@playwright/test';

const api = process.env.KINETIX_API_URL ?? 'http://127.0.0.1:18016';
const emailA = process.env.KINETIX_E2E_EMAIL;
const passwordA = process.env.KINETIX_E2E_PASSWORD;
const emailB = process.env.KINETIX_E2E_EMAIL_B;
const passwordB = process.env.KINETIX_E2E_PASSWORD_B;

function authHeader(email: string, password: string) {
  return `Basic ${Buffer.from(`${email}:${password}`).toString('base64')}`;
}

async function apiRequest(email: string, password: string, path: string, init: RequestInit = {}) {
  const response = await fetch(`${api}/api/v1${path}`, {
    ...init,
    headers: {
      Authorization: authHeader(email, password),
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
  return response;
}

async function ensureOnboarded(email: string, password: string, displayName: string) {
  const me = await apiRequest(email, password, '/auth/me');
  expect(me.status).toBe(200);
  const patch = await apiRequest(email, password, '/me/profile', {
    method: 'PATCH',
    body: JSON.stringify({
      display_name: displayName,
      age: 26,
      sex: 'male',
      activity_level: 'moderate',
      height_cm: '178.00',
      weight_kg: '74.500000',
      measurement_system: 'metric',
      language: 'en',
    }),
  });
  expect(patch.status).toBe(200);
  const obj = await apiRequest(email, password, '/me/objective', {
    method: 'PUT',
    body: JSON.stringify({ objective: 'build_muscle' }),
  });
  expect(obj.status).toBe(200);
}

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  const account = page.waitForResponse((response) => response.url().endsWith('/api/v1/auth/me'));
  await page.getByRole('button', { name: /^Sign in/ }).click();
  expect((await account).status()).toBe(200);
}

test('first-run product tour, mock Premium lifecycle and two-account isolation', async ({
  page,
}) => {
  if (!emailA || !passwordA || !emailB || !passwordB || emailA === emailB) {
    throw new Error('Two distinct private E2E accounts are required');
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await ensureOnboarded(emailA, passwordA, 'Tour Runner A');
  await ensureOnboarded(emailB, passwordB, 'Tour Runner B');

  await signIn(page, emailA, passwordA);

  // 1. Welcome tour appears automatically on first Feed visit after onboarding
  await expect(page.getByTestId('tour-welcome-modal')).toBeVisible();
  await page.getByTestId('tour-start-button').click();

  // Step 1: Start workout (+)
  await expect(page.getByText('Tour 1 / 7')).toBeVisible();
  await page.getByTestId('bottom-bar-start-workout').click();

  // Step 2: Practice workout -> Record set 1 (no camera, no credits used)
  await expect(page.getByTestId('tour-practice-workout')).toBeVisible();
  await expect(page.getByText('Tour 2 / 7')).toBeVisible();
  await page.getByTestId('tour-record-set-button').click();

  // Sample rep-by-rep result
  await expect(page.getByTestId('tour-practice-result')).toBeVisible();
  await expect(page.getByText('Set analyzed')).toBeVisible();
  await page.getByTestId('tour-continue-from-result-button').click();

  // Step 3: Find friends (empty feed) or Profile (populated feed)
  await expect(page.getByText('Tour 3 / 7')).toBeVisible();
  const findFriends = page.getByRole('button', { name: 'Find friends', exact: true });
  if (await findFriends.isVisible()) {
    await findFriends.click();
  } else {
    await page.getByRole('button', { name: 'Open profile', exact: true }).click();
  }

  // Step 4: Practice Friends -> Workout tab
  await expect(page.getByTestId('tour-practice-friends')).toBeVisible();
  await expect(page.getByText('Tour 4 / 7')).toBeVisible();
  await page.getByRole('tab', { name: 'Workout', exact: true }).click();

  // Step 5: Real Workout screen -> Jams button
  await expect(page.getByText('Tour 5 / 7')).toBeVisible();
  await page.getByTestId('workout-jams-button').click();

  // Step 6: Practice Jams -> League tab
  await expect(page.getByTestId('tour-practice-jams')).toBeVisible();
  await expect(page.getByText('Tour 6 / 7')).toBeVisible();
  await page.getByRole('tab', { name: 'League', exact: true }).click();

  // Step 7: Practice League -> Finish tour
  await expect(page.getByTestId('tour-practice-league')).toBeVisible();
  await expect(page.getByText('Tour 7 / 7')).toBeVisible();
  const tourPut = page.waitForResponse(
    (res) => res.request().method() === 'PUT' && res.url().endsWith('/api/v1/me/tour'),
  );
  await page.getByTestId('tour-finish-button').click();
  expect((await tourPut).status()).toBe(200);

  // Verify backend state: tour completed, zero form checks consumed, no draft created
  const subAfterTour = await (await apiRequest(emailA, passwordA, '/me/subscription')).json();
  expect(subAfterTour.tour.status).toBe('completed');
  expect(subAfterTour.form_checks.used).toBe(0);
  const draftCheck = await apiRequest(emailA, passwordA, '/session-drafts');
  expect(draftCheck.status).toBe(200);
  expect(await draftCheck.json()).toBeNull();

  // 2. Reload & repeat sign-in: tour must NOT auto-open again
  await page.reload();
  await signIn(page, emailA, passwordA);
  await expect(page.getByRole('heading', { name: 'Feed', exact: true })).toBeVisible();
  await expect(page.getByTestId('tour-welcome-modal')).toHaveCount(0);

  // 3. Profile: owner sees Free badge, allowance card, Replay tour, and Mock Premium upgrade
  await page.getByRole('button', { name: 'Open profile', exact: true }).click();
  await expect(page.getByTestId('profile-subscription-card')).toBeVisible();
  await expect(page.getByText('Replay tour')).toBeVisible();

  await page.getByTestId('profile-upgrade-button').click();
  await expect(page.getByTestId('upgrade-sheet')).toBeVisible();
  await expect(page.getByText("Mock subscription · You won't be charged")).toBeVisible();

  // Dismiss then reopen and activate
  await page.getByTestId('upgrade-dismiss-button').click();
  await expect(page.getByTestId('upgrade-sheet')).toHaveCount(0);

  await page.getByTestId('profile-upgrade-button').click();
  await page.getByTestId('upgrade-activate-button').click();
  await expect(page.getByText('Unlimited', { exact: true })).toBeVisible();

  // Cancel renewal -> stays Premium with Restore renewal
  await page.getByTestId('profile-cancel-renewal-button').click();
  await expect(page.getByTestId('profile-restore-renewal-button')).toBeVisible();

  // Restore renewal -> back to Cancel renewal
  await page.getByTestId('profile-restore-renewal-button').click();
  await expect(page.getByTestId('profile-cancel-renewal-button')).toBeVisible();

  // 4. Sign out and verify Account B isolation (still Free & tour pending)
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await signIn(page, emailB, passwordB);
  await expect(page.getByTestId('tour-welcome-modal')).toBeVisible();
  const subB = await (await apiRequest(emailB, passwordB, '/me/subscription')).json();
  expect(subB.plan).toBe('free');
  expect(subB.is_premium).toBe(false);
  expect(subB.tour.status).toBe('pending');
});

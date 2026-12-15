import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import path from 'node:path';

const api = process.env.KINETIX_API_URL!;
const emails = [
  process.env.KINETIX_E2E_EMAIL!,
  process.env.KINETIX_E2E_EMAIL_B!,
  process.env.KINETIX_E2E_EMAIL_OUTSIDER!,
];
const passwords = [
  process.env.KINETIX_E2E_PASSWORD!,
  process.env.KINETIX_E2E_PASSWORD_B!,
  process.env.KINETIX_E2E_PASSWORD_OUTSIDER!,
];

async function request(index: number, route: string, method = 'GET', body?: unknown) {
  return fetch(`${api}/api/v1${route}`, {
    method,
    headers: {
      Authorization: `Basic ${Buffer.from(`${emails[index]}:${passwords[index]}`).toString('base64')}`,
      ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined || body instanceof FormData ? body : JSON.stringify(body),
  });
}

async function signIn(page: Page, index: number, route = '/') {
  await page.goto(route);
  await page.getByLabel('Email', { exact: true }).fill(emails[index]);
  await page.getByLabel('Password', { exact: true }).fill(passwords[index]);
  await page.getByRole('button', { name: /^Sign in/ }).click();
  await expect(page.getByRole('tab', { name: 'League', exact: true })).toBeVisible({
    timeout: 30000,
  });
}

function prepare(lid?: number, mode?: 'history' | 'roulette') {
  if (!process.env.KINETIX_BACKEND_ROOT) throw new Error('Set KINETIX_BACKEND_ROOT');
  const python = path.join(process.env.KINETIX_BACKEND_ROOT, '.venv/bin/python');
  execFileSync(
    python,
    [
      path.resolve('e2e/web/league_fixture.py'),
      ...(lid ? [String(lid), ...(mode ? [mode] : [])] : []),
    ],
    {
      cwd: process.env.KINETIX_BACKEND_ROOT,
      env: { ...process.env, PYTHONPATH: process.env.KINETIX_BACKEND_ROOT },
      stdio: 'pipe',
    },
  );
}

async function prepareAccounts() {
  if (
    process.env.APP_ENV !== 'test' ||
    !process.env.DATABASE_URL?.split('/').pop()?.startsWith('friends_league_') ||
    !process.env.DATABASE_URL.endsWith('_test') ||
    new Set(emails).size !== 3 ||
    passwords.some((value) => !value)
  )
    throw new Error('Three isolated identities and a run-owned _test database required');
  prepare();
  for (let i = 0; i < 3; i++) {
    expect((await request(i, '/me')).status).toBe(200);
    expect(
      (
        await request(i, '/me/profile', 'PATCH', {
          display_name: ['League Alice', 'League Bob', 'League Outsider'][i],
          age: 30,
          sex: 'female',
          activity_level: 'moderate',
          height_cm: '170',
          weight_kg: '80',
          measurement_system: 'metric',
          timezone: 'UTC',
        })
      ).status,
    ).toBe(200);
    expect(
      (await request(i, '/me/objective', 'PUT', { objective: 'maintain_weight' })).status,
    ).toBe(200);
  }
}

test('closes a round without auto-posting, shares revealed penalty to LEAGUE, enforces isolation, and allows later share from standings', async ({
  page,
  browser,
}) => {
  test.setTimeout(180000);
  page.setDefaultTimeout(20000);
  page.setDefaultNavigationTimeout(45000);
  await prepareAccounts();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });

  const name = `Acceptance league posts ${randomUUID().slice(0, 8)}`;
  const created = await request(0, '/leagues', 'POST', { name, timezone: 'UTC' });
  expect(created.status).toBe(201);
  const { id: lid } = await created.json();
  const inv = await request(0, `/leagues/${lid}/invitations`, 'POST');
  expect(inv.status).toBe(201);
  const { token } = await inv.json();
  expect((await request(1, `/league-invitations/${token}/accept`, 'POST')).status).toBe(200);
  expect(
    (
      await request(0, `/leagues/${lid}/penalty-pool`, 'PUT', {
        penalties: ['Bring protein shakes', '50 burpees'],
      })
    ).status,
  ).toBe(200);

  prepare(lid, 'roulette');

  // Closing the round must never automatically publish a feed post.
  const pendingRes = await request(0, `/leagues/${lid}/results/pending`);
  expect(pendingRes.status).toBe(200);
  const pending = await pendingRes.json();
  expect(pending).toHaveLength(1);
  const resultId = pending[0].id as number;
  const postsBefore = await (await request(0, '/posts?scope=everyone')).json();
  expect(postsBefore.items).toHaveLength(0);

  // Alice opens the league, spins the roulette, accepts the share suggestion, and posts to LEAGUE.
  await signIn(page, 0);
  await page.getByRole('tab', { name: 'League', exact: true }).click();
  await page.getByRole('button', { name, exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Round result', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Share penalty', exact: true })).toHaveCount(0);

  await page.getByRole('button', { name: 'Spin', exact: true }).click();
  await expect(page.getByText('Selected penalty', { exact: true })).toBeVisible();
  await expect(
    page.getByText('Want to share this penalty in a post?', { exact: true }),
  ).toBeVisible();

  const spinCheckBefore = await (
    await request(0, `/leagues/${lid}/results/${resultId}/spin`, 'POST')
  ).json();
  const revealedPenalty = spinCheckBefore.penalty as string;
  await expect(page.getByText(revealedPenalty, { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Share penalty', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'New post', exact: true })).toBeVisible();
  await expect(page.getByTestId(`league-result-card-${resultId}`)).toBeVisible();
  await expect(page.getByText(revealedPenalty, { exact: true })).toBeVisible();
  await expect(
    page.getByText(`All active members of ${name} can see this post.`, { exact: true }),
  ).toBeVisible();

  await page.getByLabel('Caption', { exact: true }).fill('Roulette decided!');
  await page.getByRole('button', { name: 'Share', exact: true }).click();

  // Feed displays Alice's LEAGUE post with score, formula, position, and exact penalty.
  await expect(page.getByRole('heading', { name: 'Roulette decided!', exact: true })).toBeVisible();
  await expect(page.getByTestId(`league-result-card-${resultId}`)).toBeVisible();
  await expect(page.getByText(revealedPenalty, { exact: true })).toBeVisible();
  await expect(page.getByText(/Formula: Gym volume/)).toBeVisible();

  // Verify the saved penalty draw was never altered by sharing.
  const spinCheckAfter = await (
    await request(0, `/leagues/${lid}/results/${resultId}/spin`, 'POST')
  ).json();
  expect(spinCheckAfter).toEqual(spinCheckBefore);

  // Identify Alice's created post ID via API.
  const alicePosts = await (await request(0, '/posts?scope=everyone')).json();
  expect(alicePosts.items).toHaveLength(1);
  const alicePostId = alicePosts.items[0].id as number;
  expect(alicePosts.items[0].visibility).toBe('LEAGUE');
  expect(alicePosts.items[0].type).toBe('LEAGUE_PENALTY');

  // Reload preserves Alice's post.
  await page.reload();
  await signIn(page, 0);
  await expect(page.getByRole('heading', { name: 'Roulette decided!', exact: true })).toBeVisible();

  // Bob (active league member, NOT friends with Alice) sees Alice's LEAGUE post in Feed,
  // and can later share the same closed round from LeagueStandings as PUBLIC.
  const bobContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const outsiderContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    const bobPage = await bobContext.newPage();
    bobPage.setDefaultTimeout(20000);
    await bobPage.emulateMedia({ reducedMotion: 'reduce' });
    await signIn(bobPage, 1);
    await expect(
      bobPage.getByRole('heading', { name: 'Roulette decided!', exact: true }),
    ).toBeVisible();
    await expect(bobPage.getByTestId(`league-result-card-${resultId}`)).toBeVisible();

    // Outsider cannot see Alice's LEAGUE post in feed or via direct API access.
    const outsiderPage = await outsiderContext.newPage();
    outsiderPage.setDefaultTimeout(20000);
    await signIn(outsiderPage, 2);
    await expect(
      outsiderPage.getByRole('heading', { name: 'Roulette decided!', exact: true }),
    ).toHaveCount(0);
    expect((await request(2, `/posts/${alicePostId}`)).status).toBe(404);

    // Bob acknowledges the modal, then shares the saved closed round later from Standings as PUBLIC.
    await bobPage.getByRole('tab', { name: 'League', exact: true }).click();
    await bobPage.getByRole('button', { name, exact: true }).click();
    await expect(bobPage.getByRole('heading', { name: 'Round result', exact: true })).toBeVisible();
    await bobPage.getByRole('button', { name: 'Got it', exact: true }).click();
    await expect(bobPage.getByRole('heading', { name: 'Round result', exact: true })).toHaveCount(
      0,
    );

    const rounds = await (await request(1, `/leagues/${lid}/standings/rounds`)).json();
    const past = rounds.rounds.find(
      (round: { id: number }) => round.id !== rounds.current_round_id,
    );
    const fmt = new Intl.DateTimeFormat('en', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    });
    const pastLabel = `${fmt.format(new Date(past.start_at))} – ${fmt.format(new Date(Date.parse(past.end_at) - 1))}`;
    await bobPage.getByRole('button', { name: 'Select round: Current round', exact: true }).click();
    await bobPage.getByRole('button', { name: pastLabel, exact: true }).click();
    await expect(
      bobPage.getByText(`Assigned penalty: ${revealedPenalty}`, { exact: true }),
    ).toBeVisible();
    await bobPage.getByRole('button', { name: 'Share penalty', exact: true }).click();

    await expect(bobPage.getByRole('heading', { name: 'New post', exact: true })).toBeVisible();
    await bobPage.getByRole('button', { name: `Audience: League · ${name}`, exact: true }).click();
    await bobPage.getByRole('button', { name: 'Public', exact: true }).click();
    await bobPage.getByLabel('Caption', { exact: true }).fill('Bob public penalty');
    await bobPage.getByRole('button', { name: 'Share', exact: true }).click();
    await expect(
      bobPage.getByRole('heading', { name: 'Bob public penalty', exact: true }),
    ).toBeVisible();

    const outsiderEveryone = await (await request(2, '/posts?scope=everyone')).json();
    expect(outsiderEveryone.items.map((item: { caption: string }) => item.caption)).toEqual([
      'Bob public penalty',
    ]);

    // When Bob leaves the league, Bob immediately loses access to Alice's LEAGUE post.
    expect((await request(1, `/leagues/${lid}/members/me`, 'DELETE')).status).toBe(204);
    expect((await request(1, `/posts/${alicePostId}`)).status).toBe(404);
  } finally {
    await bobContext.close();
    await outsiderContext.close();
  }
});

import { expect, test, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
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

async function verifyLeaguePicturePreview(page: Page, name: string) {
  const enlarge = page.getByRole('button', { name: `Enlarge ${name} league picture`, exact: true });
  let thumbnailWidth = 0;
  await expect
    .poll(async () => {
      thumbnailWidth = (await enlarge.boundingBox())?.width ?? 0;
      return thumbnailWidth;
    })
    .toBeGreaterThan(0);
  await enlarge.click();
  const picture = page.getByRole('img', { name: `Enlarged ${name} league picture`, exact: true });
  await expect(picture).toBeVisible();
  expect((await picture.boundingBox())!.width).toBeGreaterThan(thumbnailWidth);
  await page.getByRole('button', { name: 'Close league picture', exact: true }).click();
  await expect(picture).toHaveCount(0);
  await expect(enlarge).toBeVisible();
}

function prepare(lid?: number, mode?: 'history' | 'roulette') {
  if (!process.env.KINETIX_BACKEND_ROOT) throw new Error('Set KINETIX_BACKEND_ROOT');
  execFileSync(
    'uv',
    [
      'run',
      '--locked',
      '--no-build',
      'python',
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
          timezone: 'Europe/Madrid',
        })
      ).status,
    ).toBe(200);
    expect(
      (await request(i, '/me/objective', 'PUT', { objective: 'maintain_weight' })).status,
    ).toBe(200);
  }
}

test('creator schedules a frequency change beyond the current league-local round', async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
  await prepareAccounts();
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, 0);
  const leagueTab = page.getByRole('tab', { name: 'League', exact: true });
  const createLeague = page.getByRole('button', { name: 'Create league', exact: true });
  const backToLeagues = page.getByRole('button', { name: 'Back to leagues', exact: true });
  await leagueTab.click();
  await createLeague.click();
  await expect(page.getByRole('heading', { name: 'Create league', exact: true })).toBeVisible();
  await expect(backToLeagues).toContainText('Leagues');
  await expect(leagueTab).toHaveCount(0);
  await backToLeagues.click();
  await expect(leagueTab).toBeVisible();
  await createLeague.click();
  const name = `Acceptance league schedule ${randomUUID().slice(0, 8)}`;
  await page.getByLabel('League name', { exact: true }).fill(name);
  await page.getByRole('button', { name: /^Timezone:/ }).click();
  await page.getByLabel('Search timezones').fill('Madrid');
  await page.getByRole('button', { name: 'Europe/Madrid', exact: true }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(leagueTab).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Previous step', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Round frequency: Weekly', exact: true }).click();
  await page.getByRole('button', { name: 'Monthly', exact: true }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(leagueTab).toHaveCount(0);
  await page.getByRole('button', { name: 'Create league', exact: true }).click();
  const information = page.getByRole('button', { name: `View league information for ${name}` });
  await expect(information).toBeVisible();
  const { id } = (await (await request(0, '/leagues')).json()).find(
    (item: { name: string }) => item.name === name,
  );
  const league = `/leagues/${id}`;
  async function currentRound(index: number) {
    const catalog = await (await request(index, `${league}/standings/rounds`)).json();
    return catalog.rounds.find((round: { id: number }) => round.id === catalog.current_round_id);
  }
  const before = await currentRound(0);
  expect(before.round_frequency).toBe('monthly');
  const calendar = new Intl.DateTimeFormat('en', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'Europe/Madrid',
  });
  const firstDay = calendar.format(new Date(before.start_at));
  const lastDay = calendar.format(new Date(Date.parse(before.end_at) - 1));
  const schedule = `Monthly · ${firstDay} – ${lastDay}`;

  await information.click();
  await page.getByRole('button', { name: 'Edit league', exact: true }).click();
  await page.getByRole('button', { name: 'Round frequency: Monthly', exact: true }).click();
  await page.getByRole('button', { name: 'Every two weeks', exact: true }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('tab', { name: 'League rules', exact: true }).click();
  await expect(page.getByText(schedule, { exact: true })).toBeVisible();
  await expect(page.getByText('Next round: Every two weeks', { exact: true })).toBeVisible();
  expect(await currentRound(0)).toEqual(before);

  const invite = await (await request(0, `${league}/invitations`, 'POST')).json();
  const otherTimezone = await browser.newContext({
    viewport: { width: 390, height: 844 },
    timezoneId: 'America/Los_Angeles',
    locale: 'en',
  });
  try {
    const member = await otherTimezone.newPage();
    await signIn(member, 1, `/league-invitation/${invite.token}`);
    await member.getByRole('button', { name: 'Join league', exact: true }).click();
    await expect(member.getByText(schedule, { exact: true })).toBeVisible();
    expect(await currentRound(1)).toEqual(before);
    const unauthorized = new FormData();
    unauthorized.set(
      'data',
      JSON.stringify({ name, description: null, round_frequency: 'weekly' }),
    );
    expect((await request(1, `${league}/configuration`, 'POST', unauthorized)).status).toBe(403);
  } finally {
    await otherTimezone.close();
  }
  await page.reload();
  await signIn(page, 0);
  await page.getByRole('tab', { name: 'League', exact: true }).click();
  await page.getByRole('button', { name, exact: true }).click();
  await information.click();
  await page.getByRole('tab', { name: 'League rules', exact: true }).click();
  await expect(page.getByText('Next round: Every two weeks', { exact: true })).toBeVisible();
});

test('named scoring rules score eligible workouts and defer changes to the next round', async ({
  page,
}) => {
  test.setTimeout(120000);
  await prepareAccounts();
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, 0);
  await page.getByRole('tab', { name: 'League', exact: true }).click();
  await page.getByRole('button', { name: 'Create league', exact: true }).click();
  const name = `Acceptance league scoring ${randomUUID().slice(0, 8)}`;
  await page.getByLabel('League name', { exact: true }).fill(name);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('button', { name: 'Scoring formula: Gym volume', exact: true }).click();
  await page.getByRole('button', { name: 'Workout count', exact: true }).click();
  await page.getByRole('button', { name: 'Minimum workout duration: None', exact: true }).click();
  await page.getByRole('button', { name: '10 minutes', exact: true }).click();
  await page.getByRole('button', { name: 'Daily workout limit: 1 workout', exact: true }).click();
  await page.getByRole('button', { name: '2 workouts', exact: true }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('button', { name: 'Create league', exact: true }).click();
  const information = page.getByRole('button', { name: `View league information for ${name}` });
  await expect(information).toBeVisible();
  const { id } = (await (await request(0, '/leagues')).json()).find(
    (item: { name: string }) => item.name === name,
  );
  const league = `/leagues/${id}`;
  const rules = { formula: 'workout_count', minimum_workout_minutes: 10, daily_workout_limit: 2 };
  expect((await (await request(0, league)).json()).scoring_rules).toEqual(rules);
  await expect(
    page.getByRole('button', { name: 'About scoring formula: Workout count', exact: true }),
  ).toBeVisible();

  prepare(id);
  const catalogue = await (await request(0, '/exercises?name=League%20acceptance%20press')).json();
  const end = Date.now();
  const workouts = [20, 15, 11, 5].map((minutes) => ({
    client_session_id: randomUUID(),
    started_at: new Date(end - minutes * 60_000).toISOString(),
    ended_at: new Date(end).toISOString(),
    exercises: [{ exercise_id: catalogue.items[0].id, sets: [{ reps: 10, weight_kg: '40' }] }],
  }));
  for (const payload of [...workouts, workouts[0]])
    expect([200, 201]).toContain((await request(0, '/sessions', 'POST', payload)).status);
  const count = await (
    await request(0, `${league}/standings/page?scoring_formula=workout_count`)
  ).json();
  expect(count.items[0].score).toBe('2');
  const contributions = await (await request(0, `${league}/standings/contributions`)).json();
  expect(contributions.items).toHaveLength(2);
  expect(
    new Set(contributions.items.map((row: { session_id: number }) => row.session_id)).size,
  ).toBe(2);

  await information.click();
  await page.getByRole('button', { name: 'Edit league', exact: true }).click();
  await page.getByRole('button', { name: 'Scoring formula: Workout count', exact: true }).click();
  await page.getByRole('button', { name: 'Training minutes', exact: true }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Edit league', exact: true })).toBeVisible();
  expect((await (await request(0, league)).json()).scoring_rules.formula).toBe('training_minutes');
  const catalog = await (await request(0, `${league}/standings/rounds`)).json();
  expect(
    catalog.rounds.find((round: { id: number }) => round.id === catalog.current_round_id)
      .scoring_rules,
  ).toEqual(rules);

  await page.reload();
  await signIn(page, 0);
  await page.getByRole('tab', { name: 'League', exact: true }).click();
  await page.getByRole('button', { name, exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'About scoring formula: Workout count', exact: true }),
  ).toBeVisible();
  await page.getByRole('tab', { name: 'Points breakdown', exact: true }).click();
  await expect(page.getByText(/^Workout #/)).toHaveCount(2);
});

test('a delegated admin schedules a penalty pool and Spin reveals the saved draw', async ({
  page,
}) => {
  test.setTimeout(120000);
  await prepareAccounts();
  await page.setViewportSize({ width: 390, height: 844 });
  const name = `Acceptance league roulette ${randomUUID().slice(0, 8)}`;
  const created = await request(0, '/leagues', 'POST', { name, timezone: 'UTC' });
  expect(created.status).toBe(201);
  const { id } = await created.json();
  const league = `/leagues/${id}`;
  const { token } = await (await request(0, `${league}/invitations`, 'POST')).json();
  expect((await request(1, `/league-invitations/${token}/accept`, 'POST')).status).toBe(200);
  const bob = await (await request(1, '/me')).json();
  const pool = `${league}/penalty-pool`;
  const options = ['Choose the next playlist', 'Pick the next warm-up'];
  expect((await request(1, pool, 'PUT', { penalties: options })).status).toBe(403);
  expect((await request(2, pool)).status).toBe(404);
  expect(
    (await request(0, `${league}/members/${bob.id}/role`, 'PATCH', { role: 'admin' })).status,
  ).toBe(200);

  async function openLeague() {
    await signIn(page, 1);
    await page.getByRole('tab', { name: 'League', exact: true }).click();
    await page.getByRole('button', { name, exact: true }).click();
  }
  async function openPenalties() {
    await page.getByRole('button', { name: `View league information for ${name}` }).click();
    await page.getByRole('tab', { name: 'Penalties', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Penalty pool', exact: true })).toBeVisible();
  }

  await openLeague();
  await openPenalties();
  await page.getByRole('button', { name: 'Edit penalty pool', exact: true }).click();
  for (const option of options) {
    await page.getByRole('textbox', { name: 'New penalty', exact: true }).fill(option);
    await page.getByRole('button', { name: 'Add penalty', exact: true }).click();
  }
  await page.getByRole('button', { name: 'Save penalty pool', exact: true }).click();
  await expect(page.getByRole('heading', { name: /^Next round / })).toBeVisible();
  const saved = await (await request(0, pool)).json();
  expect(saved.active_penalties).toEqual([]);
  expect(saved.configured_penalties).toEqual(options);
  expect(saved.takes_effect_at).toBeTruthy();
  await page.reload();
  await openLeague();
  await openPenalties();
  for (const option of options) await expect(page.getByText(option, { exact: true })).toBeVisible();

  // Age the run-owned league and its scheduled pool. The real API closes and draws the result.
  prepare(id, 'roulette');
  await page.reload();
  await openLeague();
  await expect(page.getByRole('heading', { name: 'Round result', exact: true })).toBeVisible();
  const [result] = await (await request(1, `${league}/results/pending`)).json();
  expect(result.loser_user_ids).toHaveLength(2);
  expect(result.penalty_options).toEqual(options);
  expect(result).not.toHaveProperty('selected_penalty_index');
  const spin = `${league}/results/${result.id}/spin`;
  await page.route(`**${spin}`, (route) => route.abort('failed'), { times: 1 });
  const button = page.getByRole('button', { name: 'Spin', exact: true });
  await button.click();
  await expect(page.getByRole('alert')).toContainText('Could not reveal the penalty');
  await button.click();
  await expect(page.getByText('Selected penalty', { exact: true })).toBeVisible();
  const choice = await (await request(0, spin, 'POST')).json();
  expect(choice.penalty).toBe(options[choice.selected_index]);
  await expect(page.getByText(choice.penalty, { exact: true })).toBeVisible();
  await expect(button).toHaveCount(0);
  expect((await request(2, spin, 'POST')).status).toBe(404);
  await page.getByRole('button', { name: 'Got it', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Round result', exact: true })).toHaveCount(0);
  expect(await (await request(1, spin, 'POST')).json()).toEqual(choice);
});

test('private league create/join, persisted scoring, isolation and independent saved-result acknowledgement', async ({
  page,
  browser,
}) => {
  test.setTimeout(180000);
  await page.setViewportSize({ width: 390, height: 844 });
  await prepareAccounts();
  const name = `Acceptance league ${randomUUID().slice(0, 8)}`;
  await signIn(page, 0);
  await page.getByRole('tab', { name: 'League', exact: true }).click();
  await page.getByRole('button', { name: 'Create league', exact: true }).click();
  await page.getByLabel('League name', { exact: true }).fill(name);
  const description = 'A friendly weekly challenge for consistent lifters.';
  await page.getByLabel('League description', { exact: true }).fill(description);
  async function chooseLeagueImage(filename: string, replace = false) {
    const picker = page.waitForEvent('filechooser');
    await page
      .getByRole('button', {
        name: replace ? 'Replace league picture' : 'Choose league picture',
        exact: true,
      })
      .click();
    await (await picker).setFiles(path.resolve('assets/images', filename));
    await expect(
      page.getByRole('button', { name: 'Replace league picture', exact: true }),
    ).toBeVisible();
  }
  const timezone = 'Europe/Paris';
  await page.getByRole('button', { name: /^Timezone:/ }).click();
  await page.getByLabel('Search timezones').fill('Paris');
  const timezoneOption = page.getByRole('button', { name: timezone, exact: true });
  await expect(timezoneOption).toBeVisible();
  await timezoneOption.click();
  await expect(
    page.getByRole('button', { name: `Timezone: ${timezone}`, exact: true }),
  ).toBeVisible();
  await chooseLeagueImage('icon.png');
  await page.screenshot({
    path: '.codex/artifacts/previews/league-create.png',
    animations: 'disabled',
  });
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  const initialPenalty = 'Choose the next warm-up';
  await page.getByRole('textbox', { name: 'New penalty', exact: true }).fill(initialPenalty);
  await expect(page.getByRole('button', { name: 'Create league', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Add penalty', exact: true }).click();
  await page.route('**/api/v1/leagues/configuration', (route) => route.abort('failed'), {
    times: 1,
  });
  const create = page.getByRole('button', { name: 'Create league', exact: true });
  await create.click();
  await expect(page.getByRole('alert')).toContainText('Something went wrong');
  await expect(page.getByText(initialPenalty, { exact: true })).toBeVisible();
  await create.click();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  const createdLeagues = (await (await request(0, '/leagues')).json()).filter(
    (item: { name: string }) => item.name === name,
  );
  expect(createdLeagues).toHaveLength(1);
  const lid = createdLeagues[0].id;
  expect((await request(2, `/leagues/${lid}`)).status).toBe(404);
  await verifyLeaguePicturePreview(page, name);
  await page.getByRole('button', { name: 'Back to leagues', exact: true }).click();
  await verifyLeaguePicturePreview(page, name);
  await page.getByRole('button', { name, exact: true }).click();
  await page.getByRole('button', { name: `View league information for ${name}` }).click();
  const imagePath = `/api/v1/leagues/${lid}/picture`;
  const configPath = `/api/v1/leagues/${lid}/configuration`;
  expect((await (await request(0, `/leagues/${lid}`)).json()).timezone).toBe(timezone);
  await expect(page.getByRole('tab', { name: 'League', exact: true })).toHaveCount(0);
  await expect(page.getByRole('img', { name: `${name} league picture` })).toBeVisible();
  await verifyLeaguePicturePreview(page, name);
  await expect(page.getByRole('tab', { name: 'About', exact: true })).toBeVisible();
  expect(await (await request(0, `/leagues/${lid}/penalty-pool`)).json()).toEqual({
    active_penalties: [initialPenalty],
    configured_penalties: [initialPenalty],
    takes_effect_at: null,
  });
  await page.getByRole('tab', { name: 'Penalties', exact: true }).click();
  await expect(page.getByText(initialPenalty, { exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'About', exact: true }).click();

  await page.reload();
  await signIn(page, 0);
  await page.getByRole('tab', { name: 'League', exact: true }).click();
  await page.getByRole('button', { name, exact: true }).click();
  await page.getByRole('button', { name: `View league information for ${name}` }).click();
  await page.getByRole('tab', { name: 'Penalties', exact: true }).click();
  await expect(page.getByText(initialPenalty, { exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'About', exact: true }).click();

  await page.getByRole('button', { name: 'Generate invitation' }).click();
  await expect(page.getByRole('heading', { name: 'Invitation link', exact: true })).toBeVisible();
  const linkText = page.getByText(/league-invitation\//).first();
  const link = (await linkText.textContent())?.trim();
  expect(Boolean(link)).toBe(true);
  const token = link!.split('/').pop()!;
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await linkText.click();
  await expect(page.getByText('Link copied', { exact: true })).toBeVisible();
  expect(
    await page.evaluate(
      async (expected) => (await navigator.clipboard.readText()) === expected,
      link,
    ),
  ).toBe(true);
  await page.screenshot({
    path: '.codex/artifacts/previews/league-share-invitation.png',
    mask: [linkText],
    maskColor: '#1d2720',
    animations: 'disabled',
  });
  await page.evaluate((expected) => {
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (data: ShareData) => {
        document.documentElement.dataset.expectedInvitationShared = String(data.url === expected);
      },
    });
  }, link);
  await page.getByRole('button', { name: 'Share invitation', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-expected-invitation-shared', 'true');
  await page.getByRole('button', { name: 'Close invitation link', exact: true }).click();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const bob = await context.newPage();
  await signIn(bob, 1, `/league-invitation/${token}`);
  await expect(bob.getByRole('heading', { name, exact: true })).toBeVisible();
  await expect(bob.getByText(description, { exact: true })).toBeVisible();
  await expect(bob.getByText('Members', { exact: true })).toBeVisible();
  await expect(bob.getByText('1', { exact: true })).toBeVisible();
  const preview = await (await request(1, `/league-invitations/${token}`)).json();
  const created = new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeZone: timezone,
  }).format(new Date(preview.created_at));
  await expect(bob.getByText(created, { exact: true })).toBeVisible();
  await expect(bob.getByRole('img', { name: `${name} league picture`, exact: true })).toBeVisible();
  await verifyLeaguePicturePreview(bob, name);
  await expect(bob.getByRole('button', { name: 'Join league', exact: true })).toBeVisible();
  await bob.screenshot({ path: '.codex/artifacts/previews/league-invitation.png' });
  expect(
    (await (await request(1, '/leagues')).json()).some((item: { id: number }) => item.id === lid),
  ).toBe(false);
  await expect(bob.getByRole('button', { name: 'Cancel', exact: true })).toHaveCount(0);
  await bob.getByRole('button', { name: 'Close invitation', exact: true }).click();
  await expect(bob.getByRole('heading', { name: 'Your leagues', exact: true })).toBeVisible();
  await bob.getByRole('button', { name: 'Join a league', exact: true }).click();
  await expect(bob.getByRole('heading', { name: 'Join a league', exact: true })).toBeVisible();
  await expect(bob.getByRole('button', { name: 'Close join a league', exact: true })).toBeVisible();
  await bob.getByLabel('Invitation link or token').fill(token);
  await bob.getByRole('button', { name: 'Preview invitation' }).click();
  await expect(bob.getByRole('heading', { name, exact: true })).toBeVisible();
  await bob.getByRole('button', { name: 'Join league' }).click();
  await bob.getByRole('button', { name: 'Back to leagues', exact: true }).click();
  await bob.getByRole('button', { name: 'Join a league', exact: true }).click();
  await bob.getByLabel('Invitation link or token').fill(token);
  await bob.getByRole('button', { name: 'Preview invitation' }).click();
  await expect(
    bob.getByText('You’re already a member of this league.', { exact: true }),
  ).toBeVisible();
  await expect(bob.getByRole('button', { name: 'Join league', exact: true })).toHaveCount(0);
  await bob.screenshot({
    path: '.codex/artifacts/previews/league-already-member.png',
    animations: 'disabled',
  });
  await bob.getByRole('button', { name: 'Open league', exact: true }).click();

  await bob.getByRole('button', { name: `View league information for ${name}` }).click();
  await expect(bob.getByText('League Alice', { exact: true })).toBeVisible();
  await expect(bob.getByText('League Bob (you)', { exact: true })).toBeVisible();
  await expect(bob.getByText('Admin', { exact: true })).toBeVisible();
  await expect(bob.getByText('Member', { exact: true })).toBeVisible();
  await expect(bob.getByRole('button', { name: 'Generate invitation' })).toHaveCount(0);
  await expect(
    bob.getByRole('button', { name: 'Change role for League Alice', exact: true }),
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'Back to league', exact: true }).click();
  await page.getByRole('button', { name: 'Back to leagues', exact: true }).click();
  await page.getByRole('tab', { name: 'Nutrition', exact: true }).click();
  await page.getByRole('tab', { name: 'League', exact: true }).click();
  await page.getByRole('button', { name, exact: true }).click();
  await page
    .getByRole('button', { name: `View league information for ${name}`, exact: true })
    .click();
  await expect(page.getByRole('button', { name: 'League Alice role: Admin' })).toBeDisabled();
  const roleControl = page.getByRole('button', { name: 'Change role for League Bob', exact: true });
  await expect(roleControl).toBeVisible();
  await roleControl.click();
  await page.getByRole('button', { name: 'Make admin', exact: true }).click();
  await expect
    .poll(async () => (await (await request(1, `/leagues/${lid}`)).json()).role)
    .toBe('admin');
  await page.getByRole('button', { name: 'Change role for League Bob', exact: true }).click();
  await page.getByRole('button', { name: 'Make member', exact: true }).click();
  await expect
    .poll(async () => (await (await request(1, `/leagues/${lid}`)).json()).role)
    .toBe('member');
  await page.getByRole('tab', { name: 'League rules', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Members', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'About score', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Dismiss rule tip', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Dismiss rule tip', exact: true }).click();

  expect((await request(1, `/leagues/${lid}`, 'PATCH', { name: 'forbidden' })).status).toBe(403);
  expect((await request(1, `/leagues/${lid}/invitations`, 'POST')).status).toBe(403);
  expect((await request(1, `/league-invitations/${token}/accept`, 'POST')).status).toBe(200);
  expect((await request(1, '/league-invitations/invalid')).status).toBe(404);
  // Upload only repository-owned test images; real private storage and member authorization.
  const profileForm = new FormData();
  profileForm.append(
    'file',
    new Blob([readFileSync(path.resolve('assets/images/icon.png'))], { type: 'image/png' }),
    'icon.png',
  );
  const profileUpload = await fetch(`${api}/api/v1/me/profile/picture`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${emails[0]}:${passwords[0]}`).toString('base64')}`,
    },
    body: profileForm,
  });
  expect(profileUpload.status).toBe(200);
  const aliceId = (await profileUpload.json()).id;
  const firstPhoto = await request(1, `/leagues/${lid}/picture`);
  expect(firstPhoto.status).toBe(200);
  expect(firstPhoto.headers.get('cache-control')).toContain('no-store');
  const firstBytes = Buffer.from(await firstPhoto.arrayBuffer());
  expect((await request(2, `/leagues/${lid}/picture`)).status).toBe(404);
  expect((await request(1, `/leagues/${lid}/picture`, 'DELETE')).status).toBe(403);
  expect((await fetch(`${api}${imagePath}`)).status).toBe(401);
  const detailB = await (await request(1, `/leagues/${lid}`)).json();
  const alicePhoto = detailB.members.find(
    (member: { user_id: number }) => member.user_id === aliceId,
  ).picture_url;
  expect(alicePhoto).toMatch(new RegExp(`/leagues/${lid}/members/${aliceId}/picture`));
  expect(
    (
      await fetch(`${api}${alicePhoto}`, {
        headers: {
          Authorization: `Basic ${Buffer.from(`${emails[1]}:${passwords[1]}`).toString('base64')}`,
        },
      })
    ).status,
  ).toBe(200);
  expect((await request(2, `/leagues/${lid}/members/${aliceId}/picture`)).status).toBe(404);
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Edit league', exact: true }).click();
  await page.getByLabel('League name', { exact: true }).fill(`${name} renamed`);
  await page.getByLabel('League description', { exact: true }).fill('Ready for another week.');
  await chooseLeagueImage('android-icon-background.png', true);
  await page.screenshot({
    path: '.codex/artifacts/previews/league-edit.png',
    animations: 'disabled',
  });
  await page.route(`**${configPath}`, async (route) => {
    await route.abort('failed');
  });
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Please try again');
  expect((await (await request(0, `/leagues/${lid}`)).json()).name).toBe(name);
  expect(Buffer.from(await (await request(0, `/leagues/${lid}/picture`)).arrayBuffer())).toEqual(
    firstBytes,
  );
  await page.unroute(`**${configPath}`);
  const updated = page.waitForResponse((response) => response.url().endsWith(configPath));
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  expect((await updated).status()).toBe(200);
  await expect(page.getByRole('heading', { name: `${name} renamed`, exact: true })).toBeVisible();
  await expect(page.getByText('Ready for another week.', { exact: true })).toBeVisible();
  expect(
    Buffer.from(await (await request(0, `/leagues/${lid}/picture`)).arrayBuffer()),
  ).not.toEqual(firstBytes);
  // Historical membership/creation fixture only: real scoring still uses completed-session API.
  prepare(lid);
  const catalogue = await (await request(0, '/exercises?name=League%20acceptance%20press')).json();
  const exerciseId = catalogue.items[0].id;
  const ended = new Date();
  const started = new Date(ended.getTime() - 3600000);
  const session = (reps: number) => ({
    client_session_id: randomUUID(),
    started_at: started.toISOString(),
    ended_at: ended.toISOString(),
    exercises: [{ exercise_id: exerciseId, sets: [{ reps, weight_kg: '80' }] }],
  });
  const high = session(20);
  for (const payload of [session(10), session(5), high, high])
    expect([200, 201]).toContain((await request(0, '/sessions', 'POST', payload)).status);
  const standings = await (await request(0, `/leagues/${lid}/standings`)).json();
  expect(
    standings.general.find((row: { display_name: string }) => row.display_name === 'League Alice')
      .score,
  ).toBe('20');
  expect(
    standings.general.find((row: { display_name: string }) => row.display_name === 'League Bob')
      .score,
  ).toBe('0');
  const other = await (await request(1, `/leagues/${lid}/standings`)).json();
  expect(
    other.rounds
      .flatMap((round: { contributions: unknown[] }) => round.contributions)
      .every((entry: { calculation?: unknown }) => !entry.calculation),
  ).toBe(true);
  // Reopen, display persisted closed all-zero round, and acknowledge as A only.
  prepare(lid, 'history');
  await page.getByRole('button', { name: 'Back to league', exact: true }).click();
  await page.getByRole('button', { name: 'Back to leagues' }).click();
  await expect(page.getByRole('tab', { name: 'League', exact: true })).toBeVisible();
  const aliceCard = page.getByRole('button', { name: `${name} renamed`, exact: true });
  await expect(aliceCard.getByText('#1 this round', { exact: true })).toBeVisible();
  await expect(aliceCard.getByText('2 members', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('button', { name: `Enlarge ${name} renamed league picture`, exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: '.codex/artifacts/previews/league-list.png' });
  await aliceCard.click();
  await expect(page.getByRole('heading', { name: 'Round result', exact: true })).toBeVisible();
  const pendingA = await (await request(0, `/leagues/${lid}/results/pending`)).json();
  expect(pendingA).toHaveLength(1);
  expect(pendingA[0].loser_user_ids).toHaveLength(2);
  await page.getByRole('button', { name: 'Got it', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Round result', exact: true })).toHaveCount(0);
  expect(await (await request(0, `/leagues/${lid}/results/pending`)).json()).toEqual([]);
  expect(await (await request(1, `/leagues/${lid}/results/pending`)).json()).toHaveLength(1);
  await expect(page.getByLabel('#1 League Alice: 20 points, you', { exact: true })).toBeVisible();
  const currentPicker = page.getByRole('button', {
    name: 'Select round: Current round',
    exact: true,
  });
  const rankingsTab = page.getByRole('tab', { name: 'Rankings', exact: true, includeHidden: true });
  const rankingsTop = await rankingsTab.evaluate((tab) => tab.getBoundingClientRect().top);
  await currentPicker.click();
  await expect(currentPicker).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('button', { name: 'Current round', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  expect(await rankingsTab.evaluate((tab) => tab.getBoundingClientRect().top)).toBe(rankingsTop);
  await expect(page.getByTestId('league-round-menu')).toHaveCSS('opacity', '1');
  await page.screenshot({
    path: '.codex/artifacts/previews/league-round-dropdown.png',
    animations: 'disabled',
  });
  await page.keyboard.press('Escape');
  await expect(currentPicker).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByTestId('league-round-menu')).toHaveCount(0);
  await currentPicker.click();
  await page.getByRole('button', { name: 'All rounds', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Select round: All rounds' })).toBeVisible();
  await page.getByRole('tab', { name: 'Points breakdown', exact: true }).click();
  await expect(page.getByText(/Workout #/)).toBeVisible();
  await expect(page.getByText(/Body weight/)).toBeVisible();
  await expect(
    page.getByRole('img', { name: 'League Alice profile picture', exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: '.codex/artifacts/previews/league-points-breakdown.png',
    animations: 'disabled',
  });
  await page.getByRole('button', { name: 'View score history for League Alice' }).click();
  await expect(page.getByRole('heading', { name: 'Score history' })).toBeVisible();
  await page.getByRole('button', { name: 'Back to standings' }).click();
  await expect(page.getByRole('tab', { name: 'Points breakdown' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await page.getByRole('tab', { name: 'Rankings', exact: true }).click();

  await expect(page.getByLabel('#1 League Alice: 20 points, you', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '#1 League Alice: 20 points, you', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Score history' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'League', exact: true })).toHaveCount(0);
  await expect(page.getByText(/^Workout #/)).toBeVisible();
  await expect(page.getByText(/Body weight/)).toBeVisible();
  await page.getByRole('button', { name: 'Back to standings' }).click();
  await expect(page.getByRole('button', { name: 'Select round: All rounds' })).toBeVisible();
  await page.reload();
  await signIn(page, 0);
  await page.getByRole('tab', { name: 'League', exact: true }).click();
  const reloadedCard = page.getByRole('button', { name: `${name} renamed`, exact: true });
  await expect(reloadedCard.getByText('#1 this round', { exact: true })).toBeVisible();
  await expect(reloadedCard.getByText('2 members', { exact: true })).toBeVisible();
  await reloadedCard.click();
  await expect(page.getByRole('heading', { name: 'Standings', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Round result', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Select round: Current round', exact: true }).click();
  const catalog = await (await request(0, `/leagues/${lid}/standings/rounds`)).json();
  const past = catalog.rounds.find(
    (round: { id: number }) => round.id !== catalog.current_round_id,
  );
  const emptyContributions = await request(
    0,
    `/leagues/${lid}/standings/contributions?round_id=${past.id}`,
  );
  expect(emptyContributions.status).toBe(200);
  expect(await emptyContributions.json()).toEqual({ items: [], next_offset: null });
  const generalContributions = await request(0, `/leagues/${lid}/standings/contributions`);
  expect(generalContributions.status).toBe(200);
  expect((await generalContributions.json()).items).toHaveLength(1);
  const formatRound = new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: timezone,
  });
  const historicalRound = `${formatRound.format(new Date(past.start_at))} – ${formatRound.format(new Date(Date.parse(past.end_at) - 1))}`;
  await page.getByRole('button', { name: historicalRound, exact: true }).click();
  await page.getByRole('tab', { name: 'Points breakdown', exact: true }).click();
  await expect(
    page.getByText('No credited workouts in this period.', { exact: true }),
  ).toBeVisible();
  const historicalPicker = page.getByRole('button', {
    name: `Select round: ${historicalRound}`,
    exact: true,
  });
  await historicalPicker.click();
  await page.getByRole('button', { name: 'All rounds', exact: true }).click();
  await expect(page.getByText(/^Workout #/)).toBeVisible();
  await page.getByRole('button', { name: 'Select round: All rounds', exact: true }).click();
  await page.getByRole('button', { name: historicalRound, exact: true }).click();
  await expect(
    page.getByText('No credited workouts in this period.', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: `Select round: ${historicalRound}`, exact: true }).click();
  await page.getByRole('button', { name: 'Current round', exact: true }).click();
  await page.getByRole('tab', { name: 'Rankings', exact: true }).click();

  await expect(
    page.getByRole('img', { name: `${name} renamed league picture`, exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('img', { name: 'League Alice profile picture', exact: true }).first(),
  ).toBeVisible();
  await page.screenshot({ path: '.codex/artifacts/previews/league-standings.png' });
  await page.getByRole('button', { name: `View league information for ${name} renamed` }).click();
  await expect(page.getByRole('tab', { name: 'League', exact: true })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'About', exact: true })).toBeVisible();
  await expect(
    page.getByRole('img', { name: 'League Alice profile picture', exact: true }),
  ).toBeVisible();
  await expect(page.getByText('Daily credit', { exact: true })).toHaveCount(0);
  await page.getByRole('tab', { name: 'League rules', exact: true }).click();
  await expect(page.getByText('Daily credit', { exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'About', exact: true }).click();
  await page.getByRole('button', { name: 'Back to league', exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({
    path: '.codex/artifacts/previews/league-information.png',
    fullPage: true,
  });
  await page.getByRole('heading', { name: 'Members', exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: '.codex/artifacts/previews/league-members.png' });
  await page.getByRole('button', { name: 'View score history for League Alice' }).click();
  await expect(page.getByRole('heading', { name: 'League Alice' })).toBeVisible();
  await expect(
    page.getByText('Volume 1600 kg reps · Duration 1 h · Body weight 80 kg'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Back to league information' }).click();
  await expect(page.getByRole('heading', { name: 'Members' })).toBeVisible();
  await page.getByRole('button', { name: 'Edit league', exact: true }).click();
  await page.getByRole('button', { name: 'Remove league picture', exact: true }).click();
  expect((await request(0, `/leagues/${lid}/picture`)).status).toBe(200);
  const removedPicture = page.waitForResponse((response) => response.url().endsWith(configPath));
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  expect((await removedPicture).status()).toBe(200);
  await expect(page.getByRole('button', { name: 'Edit league', exact: true })).toBeVisible();
  expect((await request(0, `/leagues/${lid}/picture`)).status).toBe(404);
  expect((await (await request(0, `/leagues/${lid}`)).json()).picture_url).toBeNull();
  await expect(page.getByRole('button', { name: /^Enlarge .* league picture$/ })).toHaveCount(0);
  await bob.reload();
  await signIn(bob, 1);
  await bob.getByRole('tab', { name: 'League', exact: true }).click();
  const bobCard = bob.getByRole('button', { name: `${name} renamed`, exact: true });
  await expect(bobCard.getByText('#2 this round', { exact: true })).toBeVisible();
  await expect(bobCard.getByText('2 members', { exact: true })).toBeVisible();
  await bobCard.click();
  await expect(bob.getByRole('heading', { name: 'Round result', exact: true })).toBeVisible();
  await bob.getByRole('button', { name: 'Got it', exact: true }).click();
  await expect(bob.getByRole('heading', { name: 'Round result', exact: true })).toHaveCount(0);
  expect(await (await request(1, `/leagues/${lid}/results/pending`)).json()).toEqual([]);
  await bob.getByRole('button', { name: '#1 League Alice: 20 points', exact: true }).click();
  await expect(bob.getByRole('heading', { name: 'Score history' })).toBeVisible();
  await expect(bob.getByText(/^Workout #/)).toBeVisible();
  await expect(bob.getByText(/Body weight/)).toHaveCount(0);
  await bob.screenshot({
    path: '.codex/artifacts/previews/league-score-history.png',
    animations: 'disabled',
  });
  await context.close();
});

test('members can leave and admins can permanently delete a league', async ({ page, browser }) => {
  test.setTimeout(120000);
  page.setDefaultTimeout(15000);
  page.setDefaultNavigationTimeout(45000);
  await prepareAccounts();
  const name = `Acceptance league lifecycle ${randomUUID().slice(0, 8)}`;
  const created = await request(0, '/leagues', 'POST', { name, timezone: 'UTC' });
  expect(created.status).toBe(201);
  const { id } = await created.json();
  const league = `/leagues/${id}`;
  const invitation = await request(0, `${league}/invitations`, 'POST');
  const { token } = await invitation.json();
  expect((await request(1, `/league-invitations/${token}/accept`, 'POST')).status).toBe(200);

  async function openAbout(view: Page, index: number) {
    await signIn(view, index);
    await view.getByRole('tab', { name: 'League', exact: true }).click();
    await view.getByRole('button', { name, exact: true }).click();
    await view.getByRole('button', { name: `View league information for ${name}` }).click();
  }

  const memberContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    const member = await memberContext.newPage();
    member.setDefaultTimeout(15000);
    member.setDefaultNavigationTimeout(45000);
    await openAbout(member, 1);
    await expect(member.getByRole('button', { name: 'Delete league', exact: true })).toHaveCount(0);
    expect((await request(1, league, 'DELETE')).status).toBe(403);
    await member.getByRole('button', { name: 'Leave league', exact: true }).click();
    await expect(member.getByText(/existing round scores will stay/)).toBeVisible();
    await member.getByRole('button', { name: 'Cancel', exact: true }).click();
    expect((await request(1, league)).status).toBe(200);
    await member.getByRole('button', { name: 'Leave league', exact: true }).click();
    await member.getByRole('button', { name: 'Confirm leaving', exact: true }).click();
    await expect(member.getByRole('heading', { name: 'Your leagues', exact: true })).toBeVisible();
    await expect(member.getByRole('button', { name, exact: true })).toHaveCount(0);
    expect((await request(1, league)).status).toBe(404);

    await page.setViewportSize({ width: 390, height: 844 });
    await openAbout(page, 0);
    await page.getByRole('button', { name: 'Leave league', exact: true }).click();
    await page.getByRole('button', { name: 'Confirm leaving', exact: true }).click();
    await expect(page.getByRole('alert')).toHaveText(
      'Appoint another league admin before leaving.',
    );
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await page.getByRole('button', { name: 'Delete league', exact: true }).click();
    await expect(page.getByText(/This action cannot be undone/)).toBeVisible();
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    expect((await request(0, league)).status).toBe(200);

    await page.getByRole('button', { name: 'Delete league', exact: true }).click();
    await page.getByRole('button', { name: 'Confirm deletion', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Your leagues', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
    await page.reload();
    await signIn(page, 0);
    await page.getByRole('tab', { name: 'League', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Your leagues', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
    expect((await request(0, league)).status).toBe(404);
    expect((await request(1, `/league-invitations/${token}`)).status).toBe(404);
  } finally {
    await memberContext.close();
  }
});

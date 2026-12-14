# Kinetix — frontend

Nutrition's Edit goal opens a recommendation preview with explicit acceptance and
a manual-entry alternative. See [nutrition](docs/features/nutrition.md).

The [translation guide](docs/translations.md) explains the language preference and bilingual contribution requirements.

The authenticated [onboarding flow](docs/onboarding.md) requires a complete profile and selected objective; manual nutrition targets remain optional.

The Android and iOS client for a university fitness project, built with **React Native, Expo, Expo Router and TypeScript**. The product brings together goals, nutrition, workout/activity tracking, shared training, a social feed, FriendsLeague competitions, reusable community content, exercise-form analysis and an AI personal trainer.

**Current status:** the routine workspace supports catalogue browsing with clickable body parts and name search, named routine creation/editing with expandable image-and-summary exercise cards with inline set editing, planned kg/repetition sets and themed autoplay exercise videos with image fallback. [Routine workflow and implementation plan](docs/routines.md) documents the API increment. The Expo foundation includes typed API requests, Zod response schemas, an auth header service and a development email/password sign-in form. The form verifies access through the backend account endpoint. Backend development Basic Auth must be configured with a local credential allowlist; the Clerk SDK implements email OTP, Google/Apple OAuth, secure native session storage, restoration and logout. Production dashboard setup and native/provider verification remain required.

For a code-backed status and known gaps for each mobile feature, start at the [feature status index](docs/features/README.md). It links the detailed routine, workout, home and authentication notes.

Android and iOS are the delivery targets. Web-compatible code and browser previews are useful, but complete web support is not currently committed.

Design conventions and UI review requirements are declared in [UI conventions](docs/ui-conventions.md), with implementation and testing rules in [frontend conventions](docs/agent-conventions.md). Coding agents start from [AGENTS.md](AGENTS.md). Project-scoped Expo and Playwright MCP servers are also available through the workspace agent harness and are documented in the management repository (`agent-harness/README.md`). Runtime design tokens live in `src/theme/`.

## API requests and authentication

Use `apiClient.get(path, { schema: responseSchema })` and the other HTTP helpers from feature API modules to validate JSON responses and infer their types. The shared auth service supplies the Authorization header using environment-selected Clerk or development Basic Auth. See [usage examples](docs/api-client.md).

## Clerk authentication work

[Frontend issue #7](https://github.com/kinetix-app/app/issues/7) tracks Clerk setup and release configuration. Both the Android package and iOS bundle identifier are **`cat.udl.kinetix`**; the app URL scheme is `kinetix`.

See [Clerk setup and owner actions](docs/clerk-setup.md) for native registrations, Google/Apple credentials, public environment values, backend coordination and release verification. Development builds default to the Basic email/password form ([DEV02 #6](https://github.com/kinetix-app/app/issues/6)); release builds show the production Clerk methods. The SDK supports email OTP and Google/Apple through the system browser, with SecureStore session persistence. Release builds require a production Clerk key. Profile editing and picture management are available from Profile, opened by the profile picture in the Home header.

## Where this repository fits

| Area                       | Responsibility                                                                                                                     |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Frontend — this repository | React Native screens, navigation, application state, API integration, runtime design-token exports and app assets                  |
| Backend                    | FastAPI services, PostgreSQL persistence/migrations, authentication/authorization, real-time services and AI/provider integrations |
| Management                 | Product requirements, sprint commitments, designs, authoritative token definitions, architecture and decision records              |

The API and monitoring areas were also named, but their repository mapping/scope remains unresolved. Verified repository and GitHub Project links will be added when supplied. Develop against documented API contracts and a reachable backend URL; no sibling repository checkout is required to install this frontend.

GitHub issues define work and acceptance criteria; the shared GitHub Project tracks planning and current status. Documentation, mock responses and starter screens do not prove that a feature is complete. Initial frontend work supports the Sprint 1 account → goal → gym routine → recorded workout → logged meal journey. The broader product evolves across later sprints.

## React Native in a few minutes

Most application work is written in **TypeScript**, not Java or Swift. **React** describes screens as components: functions that return UI. Props supply inputs; state holds values that change; Hooks such as `useState` let components use state. Updating state causes React to render the relevant UI again. [React quick start](https://react.dev/learn)

**React Native** renders platform UI from components such as `View`, `Text`, `TextInput` and `Pressable`. Shared mobile screens use these instead of HTML tags, and styles are JavaScript objects rather than ordinary browser stylesheets. A `.tsx` file combines TypeScript with JSX, the markup-like syntax for components. [Core components](https://reactnative.dev/docs/intro-react-native-components)

| Tool              | What it does here                                                                    |
| ----------------- | ------------------------------------------------------------------------------------ |
| Expo              | React Native framework with project tooling and device libraries                     |
| Expo Router       | Turns files in `src/app/` into routes; `_layout.tsx` configures navigation/providers |
| Metro             | Bundles JavaScript/TypeScript and serves it during development                       |
| Development build | Our own installed native app, containing the native libraries our project uses       |
| CNG / Prebuild    | Generates Android/iOS projects from app configuration and config plugins             |
| pnpm / lockfile   | Installs dependencies reproducibly; the lockfile records resolved versions           |

The installed development app supplies native capabilities, while Metro supplies development JavaScript. Most screen changes use Fast Refresh. Adding a native library or changing native permissions/configuration needs a new native build. Expo Go is an optional learning tool with a fixed native runtime; use our development build for integration. [Development builds](https://docs.expo.dev/develop/development-builds/faq/)

## Development prerequisites

Everyone needs Git, **Node 24.21.0 LTS**, **pnpm 11.23.0**, an editor with TypeScript support, and access to this repository. Node is pinned in `.node-version`/`.nvmrc`; pnpm is pinned in `package.json`. Install pnpm using its [official installation guide](https://pnpm.io/installation), then check the versions below. The application uses Expo SDK 58, React 19.3.0 and React Native 0.88.1; keep their versions aligned. [Expo system requirements](https://docs.expo.dev/get-started/create-a-project/)

Docker Compose v2 is optional for the local SonarQube verification described below. The app's type, lint, test and bundle checks do not require Docker.

pnpm reuses a shared dependency store across installations. We use the hoisted dependency layout generated by Expo's pnpm template, configured in `pnpm-workspace.yaml`, to keep native tooling setup familiar. This file configures this single application; it does not join other repositories into a workspace. Use pnpm consistently and commit only `pnpm-lock.yaml`. [Expo package-manager support](https://docs.expo.dev/more/create-expo/)

| Target                             | Additional local requirements                                                                                                                                   |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Android on Linux, Windows or macOS | Android Studio, SDK Platform 37, Build Tools 37.0.0, NDK 27.1.12297006, SDK environment configuration, JDK 17, and an emulator or physical device               |
| Android physical device            | USB debugging/device authorization for the initial local installation, or the agreed team distribution method; network access to Metro and the development API  |
| iOS local build                    | macOS, a supported Xcode version and its command-line tools, and CocoaPods for native dependency installation; an iOS simulator or signed physical-device build |
| iOS from another operating system  | An agreed Mac/cloud build and installation route; cloud build access and signing are not configured yet                                                         |
| Optional browser preview           | A modern browser and compatible web dependencies; native-only APIs still need native testing                                                                    |

Use the [React Native environment guide](https://reactnative.dev/docs/set-up-your-environment) and [Expo environment guide](https://docs.expo.dev/get-started/set-up-your-environment/) for platform-specific installation. The SDK 58 baseline targets Android API 24+ (Android 7+) and iOS 16.4+; it compiles with Android SDK 37 and targets SDK 36. Confirm the team's demo devices meet these minimums; generated project settings remain the source of truth after SDK upgrades. On Windows, use one supported shell/toolchain consistently; avoid mixing Windows and WSL installations.

Check `node --version` and `pnpm --version`; for local Android builds also check `java -version` and `adb devices`. The emulator/device should appear as authorized. Tool installation alone is not proof that the project builds.

## Android emulator

Follow the [Android emulator guide](docs/android-emulator.md) to install the SDK and ADB, create and select a virtual device, and run the app.

## First setup

Clone this repository and use the existing app; do not run `create-expo-app` inside it. No Expo account or cloud service is required for a local build.

1. Open a terminal in this repository's root, where `package.json` lives. Switch to the pinned Node version using your preferred version manager.
2. Run `pnpm install --frozen-lockfile` to install dependencies from `pnpm-lock.yaml`. A missing/outdated lockfile must be fixed rather than bypassed.
3. Copy `.env.example` to `.env.local`. Set `EXPO_PUBLIC_API_URL` to the backend origin reachable from your device. Leave `EXPO_PUBLIC_AUTH_MODE` blank for Basic in development builds and Clerk in release builds. Optionally set `EXPO_PUBLIC_MAX_IMAGE_UPLOAD_MB` (default `5`, matching backend `MAX_IMAGE_UPLOAD_MB`) to configure the client-side image size limit. The app rejects malformed/non-HTTP URLs and URLs containing credentials, query strings or fragments. Keep local environment files untracked.
4. Start an Android emulator or connect/authorize a physical device. On macOS, choose an iOS simulator or arrange device signing.
5. Build/install the development app using `pnpm android` or, on macOS, `pnpm ios`. Keep Metro running; for later JavaScript-only sessions use the start script.
6. Development builds show email/password inputs. Enter credentials from the backend development allowlist; sign-in calls `GET /api/v1/me` and only succeeds after the server accepts the credentials. The [DEV01 backend adapter](https://github.com/kinetix-app/app-rest/issues/7) is required for this flow. Report the platform/device and actual result.

The following commands are configured:

| Command                          | Expected purpose                                                  |
| -------------------------------- | ----------------------------------------------------------------- |
| `pnpm install --frozen-lockfile` | Install the committed dependency tree                             |
| `pnpm start`                     | Start Metro for the development build (`expo start --dev-client`) |
| `pnpm android`                   | Build/install/run Android (`expo run:android`)                    |
| `pnpm ios`                       | Build/install/run iOS on macOS (`expo run:ios`)                   |
| `pnpm web`                       | Optional browser preview (`expo start --web`)                     |
| `pnpm typecheck`                 | Check TypeScript without emitting files                           |
| `pnpm lint`                      | Check code with the project's Expo ESLint configuration           |
| `pnpm format:check`              | Check Prettier formatting                                         |
| `pnpm test`                      | Run configuration, API and authentication behavior tests          |

The platform run commands generate native projects, install native dependencies and can start Metro themselves. Reuse an existing server instead of starting competing sessions. Rebuild native development clients after adding Expo Video. `pnpm start` connects to an already installed development build; `pnpm web` provides the optional browser preview without Android/iOS tools.

Also use `pnpm run doctor` for Expo compatibility checks, `pnpm export --platform all` to bundle Android/iOS and export static web pages, and `pnpm format` to apply formatting. Exporting bundles does not compile or install a native app.

### Native configuration and app identity

`app.json` defines the display name **Kinetix**, slug/scheme `kinetix` and Android/iOS identifiers `cat.udl.kinetix`. Expo template icons and neutral starter styles are placeholders, not approved branding or design tokens.

Android/iOS directories are generated and ignored under Continuous Native Generation. Make reproducible native changes through app configuration/config plugins. After such a change, rebuild with the platform command. If regenerated native projects are necessary, use `pnpm exec expo prebuild --clean`; it replaces generated directories, so first preserve any manual native work. Never treat unrecorded native edits as durable application source. [CNG guide](https://docs.expo.dev/workflow/continuous-native-generation/)

### Connecting to the backend

`localhost` on an Android emulator or phone refers to that device. Use `http://10.0.2.2:8000` for the standard Android Emulator, `http://localhost:8000` for an iOS simulator or browser, and `http://<computer-LAN-IP>:8000` for a physical device. For physical-device access, set backend `API_BIND_ADDRESS=0.0.0.0`, allow port 8000 through the computer firewall, and keep both devices on the same trusted network. The backend otherwise binds to loopback only. [Android Emulator networking](https://developer.android.com/studio/run/emulator-networking)

Use HTTPS for deployed APIs. A local HTTP setup may need platform-specific configuration; do not weaken production transport settings. Native Android/iOS requests do not use browser CORS; CORS applies to the optional browser preview and is configured on the backend through `CORS_ALLOWED_ORIGINS`. Metro connectivity and API connectivity are separate: loading the UI does not prove the API is reachable. [React Native security](https://reactnative.dev/docs/security), [FastAPI CORS](https://fastapi.tiangolo.com/tutorial/cors/)

`EXPO_PUBLIC_` configuration is visible in the compiled app. Use it only for public values such as the API URL. AI/provider keys and service credentials belong in the backend. [Expo environment variables](https://docs.expo.dev/guides/environment-variables/)

## Where to put code

Current feature modules are listed in the [feature status index](docs/features/README.md). Add new feature directories only when consuming code needs them:

| Location                             | Contents                                                            |
| ------------------------------------ | ------------------------------------------------------------------- |
| `src/app/`                           | Thin route files and navigation layouts; no general utilities/tests |
| `src/features/<feature>/`            | Feature API/schema modules and focused hooks                        |
| `src/features/<feature>/components/` | Feature components and screen compositions                          |
| `src/features/<feature>/test/`       | Feature tests, fixtures and mocks (singular `test`)                 |
| `src/components/`                    | Reusable UI primitives shared by features                           |
| `src/providers/`                     | Session, query and theme composition                                |
| `src/services/api/`                  | Shared request client, errors and contract types                    |
| `src/services/storage/`              | Platform-specific storage adapters                                  |
| `src/theme/`                         | Standalone runtime exports of agreed design tokens                  |
| `src/config/`                        | Public configuration and validation                                 |
| `src/test/`                          | Shared test setup and fixtures                                      |
| `assets/`                            | Fonts and images used by the running app                            |

Keep route files thin: delegate to a feature screen, where API operations use the shared request client and validate responses. Feature tests and fixtures live in the feature's `test/` directory; shared setup stays in `src/test/`. Saving returns authoritative backend data, and affected cached queries are updated or invalidated. Keep request construction and domain calculations out of route files.

Use local React state for transient UI, TanStack Query for server data when integrated, and React Hook Form/Zod for substantial forms. TanStack Query and React Hook Form are installed for the routine workflow; Zod validates its API boundaries. Start with React Native primitives and StyleSheet; design tokens come from management. Keep platform differences behind adapters so optional web support remains practical.

## Your first contribution

1. Read the relevant GitHub issue/acceptance criteria and [AGENTS.md](AGENTS.md). Confirm the API contract and design; do not invent unresolved product behavior.
2. Make a small change in the appropriate feature. Component filenames use PascalCase; hooks/functions use camelCase; route filenames follow Expo Router notation.
3. Check loading, empty, success and failure states where relevant. Validate input, preserve it after failed saves, and use accessible labels/roles with keyboard and safe-area handling.
4. Run available type/lint/format checks and meaningful tests. Exercise the flow on the affected native platform; browser/Jest results do not establish native behavior.
5. Open a reviewable change linked to its repository-qualified issue. State what changed, checks actually run, device/platform evidence and remaining limitations. Include the lockfile when changing dependencies.

Install SDK/native packages with `pnpm exec expo install <package> --pnpm` to select compatible versions. Add libraries for a concrete feature; check native architecture/platform support, run Expo Doctor, and rebuild when native code changes. Do not independently upgrade React or React Native. [Dependency compatibility](https://docs.expo.dev/guides/new-architecture/)

## Common setup problems

| Symptom                                 | First checks                                                                                                       |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `package.json` missing / script missing | Current terminal directory and actual files/scripts; run commands from this repository root                        |
| App cannot connect to Metro             | Development build installed, Metro running, reachable address/network and no conflicting server                    |
| UI loads but API requests fail          | API URL, backend availability, device-versus-computer localhost, network/firewall; browser CORS if applicable      |
| Native module missing                   | Compatible package version and fresh development build; JavaScript reload cannot add native code                   |
| Android build fails                     | Pinned Node, JDK/SDK configuration, required build tools and first actionable build error                          |
| iOS build unavailable                   | Local builds need macOS/Xcode; use the agreed alternate route rather than treating web preview as iOS verification |
| Old values after an environment change  | Fully reload the app; check intended local environment values without sharing secrets                              |

Use cache-clearing or dependency reinstallation only when the error justifies it. Preserve uncommitted work and diagnose the first failure before changing tool versions.

## Local verification with SonarQube

Run `pnpm verify` before pushing frontend changes. It runs the same TypeScript, ESLint, Prettier, Jest coverage, Expo Doctor and Android/iOS/web export checks as CI, then submits the analysis to a local SonarQube Community Server. Docker Compose runs SonarQube and the scanner; no Java or scanner installation is needed on the host. The local server uses port **9001** so it can run alongside the backend's local SonarQube on port 9000. Analysis results and coverage are local and do not replace the SonarCloud CI job.

On first use, copy `.env.sonar.example` to the ignored `.env.sonar`, then run `pnpm verify`. It starts SonarQube, changes the default local admin password, and creates a scanner token through SonarQube's Web API. Both credentials are saved in `.env.sonar`; no token setup is needed in the UI. Later runs reuse the existing service, token and named Docker volumes. View results at [http://127.0.0.1:9001/dashboard?id=kinetix-frontend](http://127.0.0.1:9001/dashboard?id=kinetix-frontend).

If this repository already has a SonarQube volume initialized with a manually changed admin password and no scanner token, set `SONAR_ADMIN_PASSWORD` in `.env.sonar` once; the verification command can then create the scanner token automatically. Keep credentials only in the ignored `.env.sonar`; `.env.sonar.example` contains only the default port.

When upgrading from the former two-file setup, copy `SONAR_ADMIN_PASSWORD` from `.env.sonar.local` into `.env.sonar` if the scanner token has not yet been created. The scripts no longer read `.env.sonar.local`; remove it after moving any needed value.

For only script tests, Jest coverage and SonarQube analysis, run `pnpm sonar:local`. Both commands wait for the submitted background task, report its quality gate and save unresolved findings to `.scannerwork/sonar-issues.json`. Analysis completion does not mean the quality gate passed; its status remains visible and advisory. The report includes task/analysis IDs and issue keys, paths, lines, rules and messages, with validated pagination. Security hotspots need separate review. Consume the report only after a successful command; a failed refresh preserves the earlier report, which may be stale.

For workflow-driven fixes, read the report, preserve behavior, run relevant checks, rescan and compare issue keys in the new analysis. Do not suppress rules or add exclusions to hide findings. Serialize local scans for this project so one task does not overwrite another task’s analysis.

Stop the server with `docker compose --env-file .env.sonar --profile sonar stop sonarqube`; this keeps its database and analysis history in the volumes for the next run. If SonarQube is still starting after five minutes, inspect it with `docker compose --env-file .env.sonar --profile sonar logs sonarqube`.

## CI

[.github/workflows/ci.yml](.github/workflows/ci.yml) runs on every pull request and on pushes to `master`, using Node from `.node-version` and pnpm from `package.json`. It runs these jobs:

- **Detect code changes** compares the pull request merge commit with its base, or a push with its previous commit. Changes outside `docs/` and Markdown files count as code changes, including assets, dependencies, configuration and workflows. If the base is unavailable, checks run.
- **Static checks** always run TypeScript, ESLint and Prettier. When code changes, **Tests and coverage** and **Expo checks** also run, in parallel with static checks. Each restores the pnpm store and installs with `--frozen-lockfile`. Tests upload the LCOV report; Expo runs Doctor and the Android/iOS/web export. Coverage appears in the test logs and has no percentage threshold yet.
- **Frontend checks:** waits for change detection and the check jobs; it accepts skipped test and Expo jobs only when there are no code changes, preserving the required branch-protection check.
- **SonarCloud:** uploads the analysis and coverage report to SonarCloud, then waits up to 300 seconds for the quality gate. Both pull-request and main-branch scans fail the job when the project's configured coverage or analysis requirements fail, or when the gate result cannot be obtained before the timeout. Quality gate thresholds are managed in SonarCloud; confirm that the assigned gate includes the required coverage and analysis conditions.

For code changes, SonarCloud starts after the tests job uploads coverage, independently of the other checks. For documentation-only changes, its job reports success without running analysis because there is no new coverage report. Parallel jobs repeat setup, so elapsed time and total runner minutes depend on runner availability and job durations.

The workflow uses commit-pinned actions, a read-only repository token and no persisted checkout credentials. A newer commit cancels the previous run for the same PR; each job has a timeout. No branch/path filters are used, so the required check can run for every PR.

Once the workflow has run on GitHub, configure branch protection/rulesets to require **Frontend checks**, **SonarCloud** and a teammate's review. Creating this workflow does not configure repository protection. Read the failed step's logs, reproduce its command from this repository root and push the fix; keep CI commands aligned with local development scripts.

This workflow verifies code, tests and bundling. Native compilation/device testing, API integration and release signing/distribution require their own verification. The parallel workflow must be verified on GitHub to measure elapsed time and runner usage.

### SonarCloud setup

The SonarCloud job writes a GitHub Actions summary even after a failed scan, identifying the repository, source branch, source commit, job result and UTC timestamp, with links to SonarCloud results and workflow logs. Each scan also supplies `sonar.links.ci` with the workflow run URL. The job result includes scanner/setup failures as well as quality gate failures; inspect the logs for the specific cause.

CI-based analysis needs a SonarCloud project bound to the GitHub repository and a repository secret:

1. In the SonarCloud organization `kinetix-app`, import `kinetix-app/app`, then disable **Automatic Analysis** so CI-based analysis with coverage is used.
2. Confirm `sonar.projectKey` in [sonar-project.properties](sonar-project.properties) matches the imported project (`kinetix-frontend`) and the `-Dsonar.organization` value in the workflow matches (`kinetix-app`).
3. Create a personal access token and store it as the `SONAR_TOKEN` repository secret.

Pull requests from forks do not receive repository secrets, so the SonarCloud job is skipped for fork pull requests; the **Frontend checks** job still runs. The scanner needs full history, so the SonarCloud job checks out with `fetch-depth: 0` and downloads the coverage artifact produced by **Tests and coverage**. Pull-request runs are analyzed in the pull-request context, and pushes to `master` update the project's main branch.

## Verification and known limits

Verified on 4 October 2026 with Node 24.21.0 and pnpm 11.23.0 on Linux:

| Check                                                                | Result                                               |
| -------------------------------------------------------------------- | ---------------------------------------------------- |
| Clean `pnpm install --frozen-lockfile`                               | Passed with the committed build-script configuration |
| TypeScript, ESLint and Prettier                                      | Passed                                               |
| `pnpm test`                                                          | 11 configuration tests passed                        |
| `pnpm run doctor`                                                    | 21/21 Expo checks passed                             |
| `pnpm export --platform all`                                         | Android/iOS bundles and static web export passed     |
| `pnpm exec expo prebuild --clean --no-install`                       | Android/iOS project generation passed                |
| Exported home page in a browser                                      | Kinetix starter screen loaded                        |
| Native compile/device run, backend save/read, second developer setup | Not verified                                         |

These checks do not establish native compilation, device behavior or backend integration. A second developer must still follow this README on a clean clone and demonstrate the agreed API save/read flow for the sprint foundation commitment. The verification host lacks Android SDK/device tools and macOS/Xcode.

The dependency audit currently reports upstream advisories involving `braces`, `node-forge`, `decode-uri-component` and `uuid`, in the SDK dependency tree (including Router URL parsing and development/build tooling). Track compatible fixes and reassess before release; do not force an audit fix that changes the Expo SDK or bypass version compatibility. Run `pnpm audit` after dependency changes. Third-party template asset licensing is recorded in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

pnpm requires an explicit decision for dependencies with install scripts. If installation reports an unreviewed build, inspect the dependency/script and update the repository's `allowBuilds` configuration as part of a reviewed change. Do not enable every dependency script to suppress the error.

## Learn just enough to start

Read [React quick start](https://react.dev/learn) for components, props, state, events and Hooks, then [React Native core components](https://reactnative.dev/docs/intro-react-native-components) for mobile equivalents. Follow with [Expo Router core concepts](https://docs.expo.dev/router/basics/core-concepts/) and the development-build guide linked above. Practice with a small local screen before camera or real-time work; keep exercises separate from claims of delivered features.

The full scope and research rationale live in management. Until verified cross-repository links are available, this README and `AGENTS.md` provide standalone frontend onboarding and coding guidance.

## Routine workspace and design tokens

After verified Basic or Clerk sign-in, the account opens its private routine workspace.
Create a routine, choose catalogue exercises, add planned kg/repetition sets and save.
Reopen it to edit its name, selection, order and default sets. Reorder exercise cards by mouse drag or touch hold-and-drag; click a name to edit its sets or a thumbnail for exercise details. Failed saves retain input;
Cancel asks before discarding a dirty form. Routine and workout editing share the exercise cards,
inline expanded editor and numbered set fields; session ticks persist actual results separately.
The backend must include the planned-set extension documented in [the routine contract](docs/routines.md).

`src/theme/design-tokens.json` is the standalone export of the supplied Kinetix design
system. `src/theme/tokens.ts` exposes the dark palette, spacing, radii, sizes, typography
and shadows. The app always uses the dark tokens. Bricolage Grotesque/Figtree font files are not bundled; system fonts
are the current fallback. No sibling checkout is needed at runtime.

Exercise lists use compact summary responses, with full details fetched on demand. A filter modal supports multiple body parts with removable selection badges and automatic page loading. Routine and exercise lists support name search.

Server queries use identity/filters in their keys, native focus/connectivity integration
and abort signals. Leaving the account cancels queries and clears its private cache/forms.
Mutations are not automatically retried. This increment adds `expo-network`; rebuild native
development clients after installing locked dependencies.

## Workout recording and server drafts

Start a blank workout or start a saved routine with its card’s play button or Train action, record kg/lb and repetitions,
minimize/resume, and save each result with its tick. Start creates a server draft; Finish
atomically moves saved results into completed history. Start actions are disabled while a workout is ongoing. Newly added exercises use the latest saved
configuration as placeholders. Drafts resume after sign-in, including
on another device. Explicit logout clears local unsent changes and retains the server draft.
See [workout lifecycle, units and retry behavior](docs/workouts.md). Finish omits unticked sets and can optionally update the source routine with the recorded results. Rebuild native development clients
for AsyncStorage. Sprint 2 measurement formats remain outside this increment.

## Home navigation and feature folders

The authenticated [Home shell](docs/home.md) shows profile and objective information after setup.
Nutrition-goal editing is optional and available from Home and Nutrition.
Its shared bottom bar connects Home, Workout, blank workout start (+), Nutrition and the FriendsLeague tab (see [league behavior](docs/leagues.md)); the Home header's profile picture opens Profile. Profile groups account editing, sign-out, completed training history and a prepared Progress screen.
Feature components live in `components/`; tests and fixtures live in `test/`.

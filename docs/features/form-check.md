# Form check

**Status: partial.** The flow (consent, record, analyze, result, cannot-assess) and real analysis
are implemented on web, Android and iOS. Only the web build has been run; Android and iOS have not
been tried on a device yet.

## Pipeline

Everything runs on the device; the video never leaves it.

```
Record (expo-camera; MediaRecorder on the web)
  → Pose: MediaPipe pose landmarker, 33 landmarks per frame        pose/
      web: in the page · Android/iOS: same code in a hidden WebView
  → Engine: clean → signals → reps → metrics → score → feedback    engine/
  → FormAnalysis (reps, their times and the checks each failed,    engineAnalysis.ts
                  per-check stats and the main fault, or reasons)
  → existing result / cannot-assess screens                         components/
  → replay with the tracked joints drawn on top (faulty joints red) poseTrack.ts, PoseOverlay.tsx
```

| Piece              | Where                                                                   | Notes                                                                                                                                                                                                                             |
| ------------------ | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Analyzer contract  | `analyzer.ts`                                                           | Screens depend only on `FormAnalyzer`.                                                                                                                                                                                            |
| On-device analyzer | `onDeviceAnalyzer.ts`                                                   | Pose source + engine. `createDefaultAnalyzer` picks it when the platform has a pose source and `EXPO_PUBLIC_FORM_CHECK_ANALYZER` is `engine` (the default); otherwise the demo.                                                   |
| Pose extractor     | `pose/browserExtractor.ts`                                              | The one pose extraction, as browser JavaScript: `@mediapipe/tasks-vision` 1.2.0 and the `pose_landmarker_full` model, loaded from their CDNs on first use (Metro cannot bundle the library). Reads the recording at 15 fps.       |
| Pose, web          | `pose/poseSource.web.ts`                                                | Runs the extractor in the page.                                                                                                                                                                                                   |
| Pose, Android/iOS  | `pose/poseSource.ts`, `pose/webViewPose.ts`, `pose/PoseWebViewHost.tsx` | Runs the same extractor in an invisible `react-native-webview`, mounted by `FormCheckProvider` on first use. The recording is sent in base64 chunks and the landmarks come back as JSON. Works in Expo Go and development builds. |
| Web recording      | `webRecorder.web.ts`                                                    | expo-camera cannot record on the web; the preview stream is recorded with `MediaRecorder` (WebM).                                                                                                                                 |
| Engine             | `engine/`                                                               | TypeScript port of the Python reference (`model/kinetix_technique.py`, engine 0.2.0).                                                                                                                                             |
| Specs              | `engine/specs/*.json`                                                   | One per exercise: signals, rep detection, criteria, bands. Same content as `model/specs`.                                                                                                                                         |
| Wording            | `profiles.ts`, `reasons.ts`                                             | App copy per check; check ids are the spec's criterion ids. Disabled criteria have no copy and are never reported.                                                                                                                |

## Supported exercises

All filmed side-on, working side toward the phone, except the lateral raise, which is filmed from the front. A front-view exercise filmed side-on is rejected with the `wrong_angle_front` reason.

| Profile                    | Spec                    | Catalogue names matched                                             |
| -------------------------- | ----------------------- | ------------------------------------------------------------------- |
| Back squat                 | `back_squat`            | Squat, Back squat, Barbell (back) squat                             |
| Push-up                    | `push_up`               | Push-up                                                             |
| Hammer curl                | `hammer_curl`           | Hammer curl, Dumbbell (hammer) curl, Biceps curl                    |
| Seated shoulder press      | `seated_shoulder_press` | Seated shoulder press, (Dumbbell) shoulder press, Military press    |
| One-arm dumbbell row       | `dumbbell_row`          | Dumbbell one arm bent-over row, One arm bent-over row, Dumbbell row |
| Triceps dip                | `triceps_dip`           | Triceps dip, Dip on floor with chair, Bench dip                     |
| Front raise                | `front_raise`           | Front raise, Dumbbell front raise                                   |
| Lateral raise (front view) | `lateral_raise`         | Lateral raise, Dumbbell lateral raise                               |
| Hip thrust                 | `hip_thrust`            | Hip thrusts, Barbell hip thrust                                     |
| Crunch                     | `crunch`                | Crunch floor, Crunch                                                |

The API decides which exercises can be analysed: each catalogue exercise carries a `form_check`
flag, set from the name list in app-rest `app/features/training/form_check.py` (custom exercises
are always `false`, even with the same name). The exercise picker shows a **Form check** badge on
flagged exercises, and the **Form check exercises only** filter asks the list API for
`form_check=true`, so the server filters and paginates. The names in `profiles.json` must match
that backend list: the flag shows the badge, and the profile found by name runs the analysis.
When you add an exercise here, add its catalogue names to the backend list and a migration that
flags the existing rows.

Variants of these exercises reuse the family's analysis (see [Exercise variants](#exercise-variants)):

| Family                | Variants (catalogue names)                                                                |
| --------------------- | ----------------------------------------------------------------------------------------- |
| Push-up               | Diamond, Close-grip, Wide hand, Incline (and "Elevanted"), Decline push-up                |
| Back squat            | Goblet squat, Sumo squat                                                                  |
| Hammer curl           | Cross body hammer curl                                                                    |
| Seated shoulder press | Arnold press (the "dumbbells in front" check is off: the press starts with them in front) |

The consent screen lists the families only. Variants keep the family's bands until they are
checked against side-view recordings of the variant itself; the catalogue demonstration videos are
three-quarter-view animations and are rejected as not side-on. Validation notes are in the model
repository (`docs/EVALUATION.md`, section 8).

Bands were calibrated on a public dataset of real gym videos; see the evaluation write-up in the
model repository (`docs/EVALUATION.md`). They separate good from bad sets only modestly and still
need review with a coach.

## Result feedback (app#147)

`view.ts` turns a stored `FormAnalysis` into what the result screen shows. Everything comes from
the analysis; nothing is inferred on screen.

- **One card per fault**, with the reps it affected, the explanation, the engine's measured finding
  (e.g. "In 3 of 8 reps your hips stayed ~4 cm above your knees", the same template and rounding
  as `engine/feedback.ts`) and a correction cue (`tip` in `profiles.json`, `fix.es` from the spec in
  Spanish).
- **Order**: the engine's main fault first, marked "Fix this first" when there are several faults;
  then by the points each fault costs (the engine's `priority`), then by how many reps it reaches.
  A fault on one rep only is never the main fault, as in the engine.
- **Replay at the moment**: each rep keeps its start and end in seconds. Tapping a rep, or "Watch
  rep N" on a fault card, opens the recording half a second before that rep (`RecordingPlayer`
  `startAt`). Without a playable recording or a stored time, nothing is a button.
- **Not measured**: a check that could not be measured on any rep is listed under "Not measured",
  naming the joints the camera missed. It is never praised (praise needs at least one measured rep
  and no fault) and never reported as a fault.
- Results stored before these fields existed still load: the new fields are optional, the order
  falls back to reach, and there are no findings, jumps or "not measured" lines.

## Exercise variants

A variant reuses the analysis of a supported exercise and changes only what its geometry needs,
for example a diamond push-up. Adding one takes two small pieces of data and no engine code:

1. **Spec** in `model/specs/variants/<id>.json`, copied to `engine/specs/variants/` and listed in
   `rawVariants` in `engine/specs/index.ts`:

   ```json
   {
     "id": "diamond_push_up",
     "extends": "push_up",
     "version": 1,
     "catalog": "diamond-push-up",
     "name": { "es": "Flexiones diamante", "en": "Diamond push-ups" },
     "override": { "criteria": [{ "id": "depth", "ideal_max": 100 }] }
   }
   ```

   `override` follows the same rules in Python and TypeScript: objects merge by key, `criteria`
   merge by `id` (a patch may only touch criteria the base has, and `"disabled": true` turns one
   off), and any other value, arrays included, is replaced. A variant cannot extend another
   variant. The base's calibration record is not inherited. Results record the base as
   `source.baseSpec`, for example `push_up@2`.

2. **Profile** in the family's `variants` list in `profiles.json`: `id`, `specId`, `name`,
   `exerciseNames`, and optionally the `camera` fields and `checks` (by `id`) whose wording differs.
   Everything else comes from the family profile. Checks of criteria the variant disables are dropped.

## Engine parity

`engine/test/parity.test.ts` runs the TypeScript engine on fixtures exported by the Python
reference (synthetic sets, unassessable cases and real gym videos) and requires the same reps,
metrics, scores, texts and reasons. To regenerate after changing the reference:

```bash
# in the model repository
python export_fixtures.py --out <app>/src/features/formcheck/engine/test/fixtures
```

Copy changed specs from `model/specs` into `engine/specs` in the same change; a test checks the
fixtures and the bundled specs agree.

## Verification

- Unit and parity tests: `pnpm test`.
- Web bundle: `npx expo export --platform web` builds.
- Web pipeline, run in headless Firefox 160 on public gym videos (Mendeley "Seven Fitness
  Exercises", CC BY 4.0) through `createOnDeviceAnalyzer` and the web pose source, 16 November 2026:

  | Video        | Result                        | Python reference    |
  | ------------ | ----------------------------- | ------------------- |
  | Squat, side  | 16 reps, score 97             | 16 reps, score 96   |
  | Curl, side   | 6 reps, score 96              | 6 reps, score 94–95 |
  | Squat, front | not assessable: `wrong_angle` | `not_side_view`     |

  Scores differ slightly because the web samples at 15 fps with MediaPipe's JavaScript build. On
  that machine (CPU fallback, CPU clocked at 600 MHz) a 32 s video took 3.5–8 minutes; expect
  far less with WebGL on a normal computer, but it has not been measured.

- WebView page (`POSE_PAGE_HTML`) with the app-side bridge, run in headless Firefox on the curl
  video above: 6 reps, score 96 (same as the web path), 281 s on that machine. This checks the protocol and the page, not a phone's WebView.

- **Not verified:** recording with a real webcam through `MediaRecorder`; Android and iOS
  WebViews on a device (decoding `.mp4`/`.mov` from a blob URL, WebGL, speed and memory with
  long recordings). iOS is the main doubt: WebKit may return blank frames when seeking a video
  that was never played.

## Validation record (app#146)

Expected results come from the Python reference engine; "observed" is what the app's engine
returned. The test videos are kept outside the repository; their sources are named below.

**Existing exercises (no regression).** Parity fixtures include real side-view sets of all five
original exercises (Mendeley "Seven Fitness Exercises", CC BY 4.0) and pass with the new specs and
variants. In the web build on 21 December 2026, a shallow squat gave 15 reps, score 55 and the
depth fault on every rep (expected: 15 reps, 55), and a squat filmed from the front gave "cannot
assess: camera angle" (expected: not side-on).

**Variants.** On the same side-view Mendeley sets as their family, each variant counts the same
reps and reports the same faults as its base, except the Arnold press, which no longer reports
"dumbbells in front" (switched off on purpose). The catalogue animations of the variants are
three-quarter views and are rejected as not side-on, so no variant has its own recording yet.

**New exercises.** No public recordings exist; the dataset folders named "tricep" and "abs" hold
other exercises. The results below use the catalogue animations, looped to about 30 s; each loop is
one rep, and the "3×" clips are sped up to trigger the descent tempo check. The app's engine
returned exactly the Python results on the same landmarks (22 December 2026).

| Catalogue name          | Clip              | Expected                       | Observed                                                |
| ----------------------- | ----------------- | ------------------------------ | ------------------------------------------------------- |
| Triceps Dip             | 5 loops           | 5 reps, no faults              | 5 reps, score 96, no faults                             |
| Triceps Dip             | 10 loops at 3×    | 10 reps, descent tempo flagged | 10 reps, score 94, tempo flagged on 1 rep only          |
| Hip Thrusts             | 5 loops           | 5 reps, no faults              | 5 reps, score 100, no faults                            |
| Hip Thrusts             | 10 loops at 3×    | 10 reps, descent tempo flagged | 10 reps, score 95, the headline names the tempo         |
| Front Raise             | 5 loops, 3/4 view | cannot assess: not side-on     | cannot assess: not side-on                              |
| Crunch Floor            | 5 loops, 3/4 view | cannot assess: not side-on     | cannot assess: not side-on                              |
| Lateral Raise           | 5 loops, front    | 5 reps, no faults              | unusable: the pose model puts the wrist at the shoulder |
| Bench dip on floor      | 5 loops           | 5 reps, no faults              | 16 reps, shoulders and lockout faults                   |
| Dip on Floor with Chair | 5 loops           | 5 reps, no faults              | 5 reps, score 71, shoulders and lockout faults          |

**Known limitations.**

- The new exercises' bands are set by hand and checked only on synthetic sets and animations. They
  need recordings of real people, with correct technique and with each fault, before they can be
  trusted. The lateral raise and the crunch have no assessable clip at all.
- Floor dips use the triceps dip analysis, but on the animations they over-count reps and report
  faults on a correct demonstration. Check them first when recording; if real sets behave the same,
  give them their own variant or remove them from the matched names.
- At 3× speed most triceps dip descents stay inside the tempo band, so a rushed descent may go
  unreported.
- **Not verified on a physical Android device.** Every run above was on a computer.

## Next steps for Android and iOS

1. Try a recorded set on a mid-range Android phone and an iPhone; measure time per set.
2. If the WebView is too slow, replace only the pose source with a native one (e.g.
   `react-native-vision-camera` with a pose model, or a local Expo module wrapping MediaPipe
   Tasks); it needs a development build. Nothing else changes, but the engine's parity must be
   rechecked if the model differs.

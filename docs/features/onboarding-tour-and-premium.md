# First-run product tour & Mock Premium

## First-run product tour

After sign-in and mandatory profile/objective onboarding (plus optional nutrition setup), Kinetix offers an interactive 7-step product tour on the first Feed visit once per account across devices (`tour.status === "pending"` from `GET /api/v1/me/subscription`).

- **Non-interrupting:** The tour never opens while a pending Jam/League invitation, an active workout draft, a post composer, or the notification inbox is open.
- **Persistence:** Completing the tour sends `PUT /api/v1/me/tour` with `{"status": "completed"}`; skipping on first run sends `{"status": "dismissed"}`.
- **Interactive targets:** The tour highlights real controls (`+` in `BottomBar`, `Record set 1`, `Find friends` on empty feeds or `Profile` on populated feeds, `Workout` tab, `Jams` in `TrainingWorkspace`, `League` tab, and `Finish tour`).
- **Zero side effects:** Practice screens use isolated fixtures with real Kinetix UI components (`SetFields`, `ResultScreen`, `PageHeader`, `SurfaceCard`, `Badge`). They never request camera permission, consume form-check allowance, create workouts or drafts, send friend requests, publish posts, or create Jams or leagues.
- **Replay:** Available anytime from **Profile → Replay tour**, preserving all real account data and state.

## Free plan allowance & Mock Premium

- **Server-owned configuration:** `GET /api/v1/me/subscription` returns the tier, configured price per 30 days, remaining/limit form checks, reset date, and renewal/end date. No limits or prices are hardcoded in the client.
- **On-device metering:** Video and pose extraction remain 100% on device. Only a usable (`status === "assessed"`) analysis sends `POST /api/v1/me/form-checks/consume` with a unique client-generated `attempt_id`. Failed, unassessable, cancelled, camera-denied, result-review, duplicate, and tour preview flows are always free. Manual set logging always works.
- **Three upgrade paths:**
  1. **Profile** (`ProfileSubscriptionCard` → Upgrade to Premium).
  2. **Remaining-checks counter** (`FormCheckQuotaBar` alongside recording controls).
  3. **Zero-credit Record tap** (tapping Record with 0 free checks opens the upgrade sheet before requesting camera permission; activating resumes the normal camera permission flow).
- **Owner-only badge & lifecycle:** The Free / Premium badge appears only on the signed-in owner's Profile, never on other users' profiles (`PersonScreen`). One-tap activation, cancellation (keeping Premium through `premium_period_ends_at`), and renewal restoration are simulated with clear mock/no-charge wording and no billing SDK.
- **Agent chat:** Hidden until launch; its lifetime allowance is reserved on the backend only.

# Notification inbox

The signed-in shell exposes a bell and unread count. The account-scoped server
inbox lists newest notifications first, loads older pages, supports refresh and
marks individual or all notifications as read. Read state lives in PostgreSQL,
independently of Android permissions, push registrations and delivery providers.

Friend requests/acceptances, post likes/comments and new league memberships
create notifications in the originating event transaction. Repeating an existing
friend request, like or league membership does not create another notification.
Self-interactions do not notify. Existing push registration, permission prompts,
test delivery and workout notifications are unchanged.

Opening a post uses the existing comments/detail screen; friendship notifications
open the person's profile, and league notifications open that league. Those
screens recheck content access. Unknown or currently unsupported targets show an
unavailable message. Jam has no backend feature or navigable screen in this
checkout: its event generation and destination remain pending that implementation.
Existing historical interactions are not backfilled.

The unread badge refreshes every 30 seconds and after read mutations. Server
responses are validated and queries include the authenticated account ID.

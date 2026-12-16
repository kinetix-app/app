package cat.udl.kinetix.workoutnotification

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.os.Build
import android.os.SystemClock
import android.view.View
import android.widget.RemoteViews
import androidx.core.app.NotificationCompat
import java.util.UUID

internal object WorkoutNotificationBuilder {
  const val CHANNEL_ID = "kinetix_active_workout"
  const val NOTIFICATION_ID = 4201
  const val ACTION_SAVE_SET = "cat.udl.kinetix.workoutnotification.ACTION_SAVE_SET"
  const val EXTRA_SLOT_ID = "slotId"
  const val EXTRA_SET_ID = "setId"
  const val EXTRA_ACTION_ID = "actionId"

  private const val REQUEST_CODE_OPEN_APP = 42010
  private const val REQUEST_CODE_SAVE_SET = 42011

  fun ensureChannel(context: Context, snapshot: WorkoutNotificationSnapshot) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
      ?: return
    val channel = NotificationChannel(
      CHANNEL_ID,
      snapshot.channelName.ifBlank { "Active workout" },
      NotificationManager.IMPORTANCE_LOW,
    ).apply {
      description = snapshot.channelDescription
      lockscreenVisibility = Notification.VISIBILITY_PUBLIC
      setShowBadge(false)
      enableVibration(false)
      setSound(null, null)
    }
    manager.createNotificationChannel(channel)
  }

  fun buildFallbackStopNotification(context: Context): Notification {
    val placeholder = WorkoutNotificationSnapshot(
      mode = "empty",
      channelName = "Active workout",
      channelDescription = "",
      sessionName = "",
      startedAtMs = System.currentTimeMillis(),
      endedAtMs = null,
      exerciseName = null,
      exerciseImageUrl = null,
      setProgressText = null,
      previousValuesText = null,
      statusText = null,
      slotId = null,
      setId = null,
      canSaveSet = false,
      saveButtonLabel = null,
      saving = false,
    )
    ensureChannel(context, placeholder)
    return NotificationCompat.Builder(context, CHANNEL_ID)
      .setSmallIcon(R.drawable.ic_workout_notification)
      .setSilent(true)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .build()
  }

  fun build(
    context: Context,
    snapshot: WorkoutNotificationSnapshot,
    exerciseBitmap: Bitmap?,
  ): Notification {
    ensureChannel(context, snapshot)

    val elapsedMs = if (snapshot.endedAtMs != null) {
      maxOf(0L, snapshot.endedAtMs - snapshot.startedAtMs)
    } else {
      maxOf(0L, System.currentTimeMillis() - snapshot.startedAtMs)
    }
    val chronometerBase = SystemClock.elapsedRealtime() - elapsedMs
    val timerRunning = snapshot.endedAtMs == null

    val collapsed = buildCollapsedViews(context, snapshot, exerciseBitmap, chronometerBase, timerRunning)
    val expanded = buildExpandedViews(context, snapshot, exerciseBitmap, chronometerBase, timerRunning)

    val builder = NotificationCompat.Builder(context, CHANNEL_ID)
      .setSmallIcon(R.drawable.ic_workout_notification)
      .setStyle(NotificationCompat.DecoratedCustomViewStyle())
      .setCustomContentView(collapsed)
      .setCustomBigContentView(expanded)
      .setOngoing(true)
      .setAutoCancel(false)
      .setOnlyAlertOnce(true)
      .setSilent(true)
      .setShowWhen(false)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .setCategory(NotificationCompat.CATEGORY_WORKOUT)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)

    buildOpenAppPendingIntent(context)?.let { builder.setContentIntent(it) }

    if (
      snapshot.mode == "exercise_pending" &&
      snapshot.canSaveSet &&
      !snapshot.saving &&
      !snapshot.slotId.isNullOrBlank() &&
      !snapshot.setId.isNullOrBlank() &&
      !snapshot.saveButtonLabel.isNullOrBlank()
    ) {
      val saveIntent = Intent(context, WorkoutNotificationActionReceiver::class.java).apply {
        action = ACTION_SAVE_SET
        putExtra(EXTRA_SLOT_ID, snapshot.slotId)
        putExtra(EXTRA_SET_ID, snapshot.setId)
        putExtra(EXTRA_ACTION_ID, UUID.randomUUID().toString())
      }
      val savePendingIntent = PendingIntent.getBroadcast(
        context,
        REQUEST_CODE_SAVE_SET,
        saveIntent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
      val saveAction = NotificationCompat.Action.Builder(
        0,
        snapshot.saveButtonLabel,
        savePendingIntent,
      )
        .setAuthenticationRequired(false)
        .build()
      builder.addAction(saveAction)
    }

    return builder.build()
  }

  private fun buildCollapsedViews(
    context: Context,
    snapshot: WorkoutNotificationSnapshot,
    exerciseBitmap: Bitmap?,
    chronometerBase: Long,
    timerRunning: Boolean,
  ): RemoteViews {
    val views = RemoteViews(context.packageName, R.layout.workout_notification_collapsed)
    views.setChronometer(R.id.workout_collapsed_chronometer, chronometerBase, null, timerRunning)

    if (snapshot.mode == "empty") {
      views.setViewVisibility(R.id.workout_collapsed_image, View.GONE)
      views.setTextViewText(R.id.workout_collapsed_title, snapshot.sessionName)
      views.setTextViewText(R.id.workout_collapsed_subtitle, snapshot.statusText.orEmpty())
      return views
    }

    views.setViewVisibility(R.id.workout_collapsed_image, View.VISIBLE)
    applyExerciseImage(views, R.id.workout_collapsed_image, exerciseBitmap)
    views.setTextViewText(
      R.id.workout_collapsed_title,
      snapshot.exerciseName ?: snapshot.sessionName,
    )

    val subtitle = when (snapshot.mode) {
      "exercise_pending" -> listOfNotNull(
        snapshot.setProgressText?.takeIf { it.isNotBlank() },
        snapshot.previousValuesText?.takeIf { it.isNotBlank() },
      ).joinToString(" · ")
      else -> snapshot.statusText.orEmpty()
    }
    views.setTextViewText(R.id.workout_collapsed_subtitle, subtitle)
    return views
  }

  private fun buildExpandedViews(
    context: Context,
    snapshot: WorkoutNotificationSnapshot,
    exerciseBitmap: Bitmap?,
    chronometerBase: Long,
    timerRunning: Boolean,
  ): RemoteViews {
    val views = RemoteViews(context.packageName, R.layout.workout_notification_expanded)
    views.setTextViewText(R.id.workout_expanded_session_name, snapshot.sessionName)
    views.setChronometer(R.id.workout_expanded_chronometer, chronometerBase, null, timerRunning)

    if (snapshot.mode == "empty") {
      views.setViewVisibility(R.id.workout_expanded_exercise_row, View.GONE)
      views.setViewVisibility(R.id.workout_expanded_empty_text, View.VISIBLE)
      views.setTextViewText(R.id.workout_expanded_empty_text, snapshot.statusText.orEmpty())
      return views
    }

    views.setViewVisibility(R.id.workout_expanded_empty_text, View.GONE)
    views.setViewVisibility(R.id.workout_expanded_exercise_row, View.VISIBLE)
    applyExerciseImage(views, R.id.workout_expanded_image, exerciseBitmap)
    views.setTextViewText(
      R.id.workout_expanded_exercise_name,
      snapshot.exerciseName ?: snapshot.sessionName,
    )

    if (snapshot.mode == "exercise_pending") {
      setOptionalText(views, R.id.workout_expanded_set_progress, snapshot.setProgressText)
      setOptionalText(views, R.id.workout_expanded_previous_values, snapshot.previousValuesText)
      setOptionalText(views, R.id.workout_expanded_status, snapshot.statusText)
    } else {
      views.setViewVisibility(R.id.workout_expanded_set_progress, View.GONE)
      views.setViewVisibility(R.id.workout_expanded_previous_values, View.GONE)
      setOptionalText(views, R.id.workout_expanded_status, snapshot.statusText)
    }
    return views
  }

  private fun setOptionalText(views: RemoteViews, viewId: Int, text: String?) {
    if (text.isNullOrBlank()) {
      views.setViewVisibility(viewId, View.GONE)
    } else {
      views.setViewVisibility(viewId, View.VISIBLE)
      views.setTextViewText(viewId, text)
    }
  }

  private fun applyExerciseImage(views: RemoteViews, viewId: Int, bitmap: Bitmap?) {
    if (bitmap != null) {
      views.setImageViewBitmap(viewId, bitmap)
    } else {
      views.setImageViewResource(viewId, R.drawable.ic_workout_exercise_placeholder)
    }
  }

  private fun buildOpenAppPendingIntent(context: Context): PendingIntent? {
    val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)
      ?: return null
    launchIntent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    return PendingIntent.getActivity(
      context,
      REQUEST_CODE_OPEN_APP,
      launchIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
  }
}

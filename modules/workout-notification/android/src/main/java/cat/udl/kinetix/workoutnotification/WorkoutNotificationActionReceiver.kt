package cat.udl.kinetix.workoutnotification

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

internal class WorkoutNotificationActionReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != WorkoutNotificationBuilder.ACTION_SAVE_SET) return
    val slotId = intent.getStringExtra(WorkoutNotificationBuilder.EXTRA_SLOT_ID) ?: return
    val setId = intent.getStringExtra(WorkoutNotificationBuilder.EXTRA_SET_ID) ?: return
    val actionId = intent.getStringExtra(WorkoutNotificationBuilder.EXTRA_ACTION_ID) ?: return

    val pendingResult = goAsync()
    WorkoutNotificationRuntime.handleSaveSetBroadcast(
      context = context,
      slotId = slotId,
      setId = setId,
      actionId = actionId,
      pendingResult = pendingResult,
    )
  }
}

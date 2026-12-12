package cat.udl.kinetix.workoutnotification

import androidx.core.os.bundleOf
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val MODULE_NAME = "KinetixWorkoutNotification"
private const val EVENT_SAVE_SET = "onSaveSetAction"

class WorkoutNotificationModule : Module() {
  override fun definition() = ModuleDefinition {
    Name(MODULE_NAME)

    Events(EVENT_SAVE_SET)

    OnCreate {
      WorkoutNotificationRuntime.attachActionSink { slotId, setId, actionId ->
        if (!appContext.hasActiveReactInstance) {
          return@attachActionSink false
        }
        sendEvent(
          EVENT_SAVE_SET,
          bundleOf(
            "slotId" to slotId,
            "setId" to setId,
            "actionId" to actionId,
          ),
        )
        true
      }
    }

    OnDestroy {
      WorkoutNotificationRuntime.detachActionSink()
    }

    AsyncFunction("syncNotification") { record: WorkoutNotificationPayloadRecord ->
      appContext.reactContext?.let { context ->
        WorkoutNotificationRuntime.showOrUpdate(context, record.toSnapshot())
      }
      Unit
    }

    AsyncFunction("dismissNotification") {
      appContext.reactContext?.let { context ->
        WorkoutNotificationRuntime.dismiss(context)
      }
      Unit
    }

    AsyncFunction("completeAction") { actionId: String ->
      WorkoutNotificationRuntime.completeAction(actionId)
      Unit
    }

    AsyncFunction("areNotificationsEnabled") {
      val context = appContext.reactContext ?: return@AsyncFunction false
      WorkoutNotificationRuntime.canPostNotifications(context)
    }
  }
}

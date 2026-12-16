package cat.udl.kinetix.pushnotifications

import androidx.core.os.bundleOf
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val MODULE_NAME = "KinetixPushNotifications"
private const val EVENT_TOKEN_CHANGED = "onPushTokenChanged"
private const val EVENT_NOTIFICATION_RECEIVED = "onPushNotificationReceived"

class PushNotificationsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name(MODULE_NAME)

    Events(EVENT_TOKEN_CHANGED, EVENT_NOTIFICATION_RECEIVED)

    OnCreate {
      appContext.reactContext?.let { context ->
        PushNotificationChannelManager.ensureDefaultChannel(context)
      }
      PushNotificationsRuntime.attachListeners(
        onToken = { token ->
          if (appContext.hasActiveReactInstance) {
            sendEvent(EVENT_TOKEN_CHANGED, bundleOf("token" to token))
          }
        },
        onMessage = { title, body, data ->
          if (appContext.hasActiveReactInstance) {
            sendEvent(
              EVENT_NOTIFICATION_RECEIVED,
              bundleOf(
                "title" to title,
                "body" to body,
                "data" to bundleOf(*data.entries.map { it.key to it.value }.toTypedArray()),
              ),
            )
          }
        },
      )
    }

    OnDestroy {
      PushNotificationsRuntime.detachListeners()
    }

    AsyncFunction("ensureDefaultChannel") { name: String, description: String ->
      appContext.reactContext?.let { context ->
        PushNotificationChannelManager.ensureDefaultChannel(context, name, description)
      }
      Unit
    }

    AsyncFunction("isFirebaseConfigured") { config: FirebaseClientRecord? ->
      val context = appContext.reactContext ?: return@AsyncFunction false
      PushNotificationsRuntime.ensureFirebaseInitialized(context, config)
    }

    AsyncFunction("areNotificationsEnabled") {
      val context = appContext.reactContext ?: return@AsyncFunction false
      PushNotificationChannelManager.canPostNotifications(context)
    }

    AsyncFunction("openNotificationSettings") {
      appContext.reactContext?.let { context ->
        PushNotificationsRuntime.openNotificationSettings(context)
      }
      Unit
    }

    AsyncFunction("getDevicePushToken") Coroutine { config: FirebaseClientRecord? ->
      val context = appContext.reactContext ?: return@Coroutine null
      PushNotificationsRuntime.getDevicePushToken(context, config)
    }

    AsyncFunction("deleteDevicePushToken") Coroutine { ->
      appContext.reactContext?.let { context ->
        PushNotificationsRuntime.deleteDevicePushToken(context)
      }
      Unit
    }
  }
}

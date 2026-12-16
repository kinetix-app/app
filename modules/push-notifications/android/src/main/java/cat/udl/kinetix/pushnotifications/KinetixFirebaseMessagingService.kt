package cat.udl.kinetix.pushnotifications

import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

class KinetixFirebaseMessagingService : FirebaseMessagingService() {
  override fun onNewToken(token: String) {
    super.onNewToken(token)
    if (token.isNotBlank()) {
      PushNotificationsRuntime.notifyTokenChanged(token)
    }
  }

  override fun onMessageReceived(message: RemoteMessage) {
    super.onMessageReceived(message)
    val data = HashMap(message.data)
    val title = message.notification?.title ?: data["title"]
    val body = message.notification?.body ?: data["body"]

    if (!title.isNullOrBlank() || !body.isNullOrBlank()) {
      PushNotificationChannelManager.showNotification(
        context = applicationContext,
        title = title ?: "Kinetix",
        body = body.orEmpty(),
        data = data,
      )
    }
    PushNotificationsRuntime.notifyMessageReceived(title, body, data)
  }
}

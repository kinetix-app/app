package cat.udl.kinetix.pushnotifications

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import com.google.android.gms.tasks.Task
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.messaging.FirebaseMessaging
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

internal object PushNotificationsRuntime {
  @Volatile
  private var tokenSink: ((token: String) -> Unit)? = null

  @Volatile
  private var messageSink: ((title: String?, body: String?, data: Map<String, String>) -> Unit)? = null

  fun attachListeners(
    onToken: (String) -> Unit,
    onMessage: (String?, String?, Map<String, String>) -> Unit,
  ) {
    tokenSink = onToken
    messageSink = onMessage
  }

  fun detachListeners() {
    tokenSink = null
    messageSink = null
  }

  fun notifyTokenChanged(token: String) {
    tokenSink?.invoke(token)
  }

  fun notifyMessageReceived(title: String?, body: String?, data: Map<String, String>) {
    messageSink?.invoke(title, body, data)
  }

  fun ensureFirebaseInitialized(context: Context, fallback: FirebaseClientRecord?): Boolean {
    val appContext = context.applicationContext
    if (FirebaseApp.getApps(appContext).isNotEmpty()) return true

    val resId = appContext.resources.getIdentifier("google_app_id", "string", appContext.packageName)
    if (resId != 0 && appContext.getString(resId).isNotBlank()) {
      FirebaseApp.initializeApp(appContext)
      if (FirebaseApp.getApps(appContext).isNotEmpty()) return true
    }

    if (
      fallback != null &&
      fallback.projectId.isNotBlank() &&
      fallback.appId.isNotBlank() &&
      fallback.apiKey.isNotBlank() &&
      fallback.messagingSenderId.isNotBlank()
    ) {
      val options = FirebaseOptions.Builder()
        .setProjectId(fallback.projectId)
        .setApplicationId(fallback.appId)
        .setApiKey(fallback.apiKey)
        .setGcmSenderId(fallback.messagingSenderId)
        .build()
      runCatching { FirebaseApp.initializeApp(appContext, options) }
      return FirebaseApp.getApps(appContext).isNotEmpty()
    }

    return false
  }

  suspend fun getDevicePushToken(context: Context, fallback: FirebaseClientRecord?): String? {
    val appContext = context.applicationContext
    PushNotificationChannelManager.ensureDefaultChannel(appContext)
    if (!ensureFirebaseInitialized(appContext, fallback)) return null
    return runCatching {
      FirebaseMessaging.getInstance().token.awaitTask()
    }.getOrNull()?.takeIf { it.isNotBlank() }
  }

  suspend fun deleteDevicePushToken(context: Context) {
    val appContext = context.applicationContext
    if (FirebaseApp.getApps(appContext).isEmpty()) return
    runCatching {
      FirebaseMessaging.getInstance().deleteToken().awaitTask()
    }
  }

  fun openNotificationSettings(context: Context) {
    val appContext = context.applicationContext
    val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
        putExtra(Settings.EXTRA_APP_PACKAGE, appContext.packageName)
      }
    } else {
      Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
        data = Uri.fromParts("package", appContext.packageName, null)
      }
    }
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    runCatching { appContext.startActivity(intent) }
  }
}

private suspend fun <T> Task<T>.awaitTask(): T = suspendCancellableCoroutine { continuation ->
  addOnCompleteListener { completed ->
    if (!continuation.isActive) return@addOnCompleteListener
    val error = completed.exception
    if (error != null) {
      continuation.resumeWithException(error)
    } else {
      continuation.resume(completed.result)
    }
  }
}

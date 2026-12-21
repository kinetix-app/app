package cat.udl.kinetix.pushnotifications

import android.Manifest
import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import java.util.concurrent.atomic.AtomicInteger

internal object PushNotificationChannelManager {
  const val DEFAULT_CHANNEL_ID = "kinetix_push_general"
  private val nextNotificationId = AtomicInteger(9000)

  fun ensureDefaultChannel(
    context: Context,
    name: String = "Kinetix notifications",
    description: String = "Updates for friend requests, league rounds, and workout reminders.",
  ) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
      ?: return
    val channel = NotificationChannel(
      DEFAULT_CHANNEL_ID,
      name.ifBlank { "Kinetix notifications" },
      NotificationManager.IMPORTANCE_HIGH,
    ).apply {
      this.description = description
      lockscreenVisibility = Notification.VISIBILITY_PUBLIC
    }
    manager.createNotificationChannel(channel)
  }

  fun canPostNotifications(context: Context): Boolean {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      val granted = ContextCompat.checkSelfPermission(
        context,
        Manifest.permission.POST_NOTIFICATIONS,
      ) == PackageManager.PERMISSION_GRANTED
      if (!granted) return false
    }
    return NotificationManagerCompat.from(context).areNotificationsEnabled()
  }

  @SuppressLint("MissingPermission")
  fun showNotification(
    context: Context,
    title: String,
    body: String,
    data: Map<String, String>,
  ) {
    val appContext = context.applicationContext
    ensureDefaultChannel(appContext)
    if (!canPostNotifications(appContext)) return

    val id = nextNotificationId.incrementAndGet()
    val builder = NotificationCompat.Builder(appContext, DEFAULT_CHANNEL_ID)
      .setSmallIcon(R.drawable.ic_push_notification)
      .setContentTitle(title)
      .setContentText(body)
      .setStyle(NotificationCompat.BigTextStyle().bigText(body))
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setAutoCancel(true)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)

    buildOpenAppIntent(appContext, id, data)?.let { builder.setContentIntent(it) }
    NotificationManagerCompat.from(appContext).notify(id, builder.build())
  }

  private fun buildOpenAppIntent(
    context: Context,
    requestCode: Int,
    data: Map<String, String>,
  ): PendingIntent? {
    val launch = context.packageManager.getLaunchIntentForPackage(context.packageName)
      ?: return null
    launch.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    if (
      data["kind"] in listOf(
        "friend_request",
        "friend_accepted",
        "post_like",
        "post_comment",
        "league",
        "league_invitation",
        "league_accepted",
        "league_round_result",
        "league_penalty",
        "jam_invitation",
        "jam_ended",
      )
    ) {
      launch.action = Intent.ACTION_VIEW
      launch.data = android.net.Uri.Builder().scheme("kinetix").authority("")
        .appendQueryParameter("friendActor", data["actor_id"])
        .appendQueryParameter("friendRecipient", data["recipient_id"])
        .appendQueryParameter("notificationKind", data["kind"])
        .appendQueryParameter("notificationTarget", data["target_id"])
        .build()
    }
    for ((key, value) in data) {
      launch.putExtra(key, value)
    }
    return PendingIntent.getActivity(
      context,
      requestCode,
      launch,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
  }
}

package cat.udl.kinetix.workoutnotification

import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.ServiceCompat

internal class WorkoutNotificationService : Service() {
  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val snapshot = WorkoutNotificationRuntime.currentSnapshot
    val serviceType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
    } else {
      0
    }

    if (snapshot == null || !WorkoutNotificationRuntime.canPostNotifications(this)) {
      // Fulfill startForegroundService contract before stopping to prevent ForegroundServiceDidNotStartInTimeException.
      val fallback = WorkoutNotificationBuilder.buildFallbackStopNotification(this)
      runCatching {
        ServiceCompat.startForeground(
          this,
          WorkoutNotificationBuilder.NOTIFICATION_ID,
          fallback,
          serviceType,
        )
      }
      WorkoutNotificationRuntime.serviceRunning = false
      ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
      stopSelf()
      return START_NOT_STICKY
    }

    val bitmap = WorkoutNotificationImageCache.get(snapshot.exerciseImageUrl)
    val notification = WorkoutNotificationBuilder.build(this, snapshot, bitmap)

    try {
      ServiceCompat.startForeground(
        this,
        WorkoutNotificationBuilder.NOTIFICATION_ID,
        notification,
        serviceType,
      )
      WorkoutNotificationRuntime.serviceRunning = true
    } catch (_: Exception) {
      WorkoutNotificationRuntime.serviceRunning = false
      WorkoutNotificationRuntime.postDirectly(this, snapshot, bitmap)
      stopSelf()
    }

    return START_NOT_STICKY
  }

  override fun onTaskRemoved(rootIntent: Intent?) {
    super.onTaskRemoved(rootIntent)
    // User explicitly swiped the app away from Recents; avoid leaving a stale notification.
    WorkoutNotificationRuntime.dismiss(this)
    stopSelf()
  }

  override fun onDestroy() {
    WorkoutNotificationRuntime.serviceRunning = false
    ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
    super.onDestroy()
  }
}

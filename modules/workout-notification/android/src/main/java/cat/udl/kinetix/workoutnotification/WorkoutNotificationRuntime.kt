package cat.udl.kinetix.workoutnotification

import android.Manifest
import android.annotation.SuppressLint
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import java.util.concurrent.ConcurrentHashMap

internal object WorkoutNotificationRuntime {
  private const val ACTION_TIMEOUT_MS = 9_000L

  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
  private val mainHandler = Handler(Looper.getMainLooper())
  private val pendingResults = ConcurrentHashMap<String, BroadcastReceiver.PendingResult>()

  @Volatile
  var currentSnapshot: WorkoutNotificationSnapshot? = null
    private set

  @Volatile
  var serviceRunning: Boolean = false

  @Volatile
  private var imageFetchJob: Job? = null

  @Volatile
  private var actionSink: ((slotId: String, setId: String, actionId: String) -> Boolean)? = null

  fun attachActionSink(sink: (slotId: String, setId: String, actionId: String) -> Boolean) {
    actionSink = sink
  }

  fun detachActionSink() {
    actionSink = null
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

  fun showOrUpdate(context: Context, snapshot: WorkoutNotificationSnapshot) {
    val appContext = context.applicationContext
    currentSnapshot = snapshot
    if (!canPostNotifications(appContext)) return

    val cachedBitmap = WorkoutNotificationImageCache.get(snapshot.exerciseImageUrl)
    if (serviceRunning) {
      postDirectly(appContext, snapshot, cachedBitmap)
    } else {
      startForegroundOrFallback(appContext, snapshot, cachedBitmap)
    }

    val imageUrl = snapshot.exerciseImageUrl
    if (!imageUrl.isNullOrBlank() && cachedBitmap == null) {
      scheduleImageFetch(appContext, imageUrl)
    }
  }

  fun dismiss(context: Context) {
    val appContext = context.applicationContext
    currentSnapshot = null
    imageFetchJob?.cancel()
    imageFetchJob = null
    serviceRunning = false
    runCatching {
      appContext.stopService(Intent(appContext, WorkoutNotificationService::class.java))
    }
    NotificationManagerCompat.from(appContext).cancel(WorkoutNotificationBuilder.NOTIFICATION_ID)
    finishAllPendingResults()
  }

  fun handleSaveSetBroadcast(
    context: Context,
    slotId: String,
    setId: String,
    actionId: String,
    pendingResult: BroadcastReceiver.PendingResult,
  ) {
    val appContext = context.applicationContext
    val sink = actionSink
    if (sink == null) {
      pendingResult.finish()
      return
    }

    pendingResults[actionId] = pendingResult
    mainHandler.postDelayed({ completeAction(actionId) }, ACTION_TIMEOUT_MS)

    currentSnapshot?.let { existing ->
      if (existing.slotId == slotId && existing.setId == setId && !existing.saving) {
        val savingSnapshot = existing.copy(saving = true, canSaveSet = false)
        currentSnapshot = savingSnapshot
        if (canPostNotifications(appContext)) {
          val bitmap = WorkoutNotificationImageCache.get(savingSnapshot.exerciseImageUrl)
          postDirectly(appContext, savingSnapshot, bitmap)
        }
      }
    }

    val dispatched = runCatching { sink(slotId, setId, actionId) }.getOrDefault(false)
    if (!dispatched) {
      completeAction(actionId)
    }
  }

  fun completeAction(actionId: String) {
    pendingResults.remove(actionId)?.let { result ->
      runCatching { result.finish() }
    }
  }

  private fun finishAllPendingResults() {
    val keys = pendingResults.keys.toList()
    keys.forEach { completeAction(it) }
  }

  private fun startForegroundOrFallback(
    context: Context,
    snapshot: WorkoutNotificationSnapshot,
    bitmap: android.graphics.Bitmap?,
  ) {
    val intent = Intent(context, WorkoutNotificationService::class.java)
    try {
      ContextCompat.startForegroundService(context, intent)
    } catch (_: Exception) {
      // Android 12+ may restrict starting a foreground service while backgrounded.
      // Fall back to posting the ongoing notification directly so updates never crash.
      postDirectly(context, snapshot, bitmap)
    }
  }

  @SuppressLint("MissingPermission")
  fun postDirectly(
    context: Context,
    snapshot: WorkoutNotificationSnapshot,
    bitmap: android.graphics.Bitmap?,
  ) {
    if (!canPostNotifications(context)) return
    val notification = WorkoutNotificationBuilder.build(context, snapshot, bitmap)
    NotificationManagerCompat.from(context).notify(
      WorkoutNotificationBuilder.NOTIFICATION_ID,
      notification,
    )
  }

  private fun scheduleImageFetch(context: Context, url: String) {
    imageFetchJob?.cancel()
    imageFetchJob = scope.launch {
      val fetched = WorkoutNotificationImageCache.fetchAndCache(url) ?: return@launch
      val latest = currentSnapshot ?: return@launch
      if (latest.exerciseImageUrl == url) {
        postDirectly(context, latest, fetched)
      }
    }
  }
}

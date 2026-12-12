package cat.udl.kinetix.workoutnotification

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.LruCache
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL

internal object WorkoutNotificationImageCache {
  private const val MAX_ENTRIES = 16
  private const val MAX_IMAGE_DIMENSION_PX = 256
  private const val MAX_DOWNLOAD_BYTES = 5 * 1024 * 1024
  private const val CONNECT_TIMEOUT_MS = 5_000
  private const val READ_TIMEOUT_MS = 5_000

  private val cache = object : LruCache<String, Bitmap>(MAX_ENTRIES) {}

  fun get(url: String?): Bitmap? {
    if (url.isNullOrBlank()) return null
    return synchronized(cache) { cache.get(url) }
  }

  fun fetchAndCache(url: String): Bitmap? {
    get(url)?.let { return it }
    val parsed = runCatching { URL(url) }.getOrNull() ?: return null
    val protocol = parsed.protocol.lowercase()
    if (protocol != "http" && protocol != "https") return null

    var connection: HttpURLConnection? = null
    return try {
      connection = (parsed.openConnection() as? HttpURLConnection) ?: return null
      connection.connectTimeout = CONNECT_TIMEOUT_MS
      connection.readTimeout = READ_TIMEOUT_MS
      connection.instanceFollowRedirects = true
      connection.requestMethod = "GET"
      if (connection.responseCode !in 200..299) return null

      val bytes = connection.inputStream.use { stream ->
        val output = ByteArrayOutputStream()
        val buffer = ByteArray(8192)
        var total = 0
        while (true) {
          val count = stream.read(buffer)
          if (count <= 0) break
          total += count
          if (total > MAX_DOWNLOAD_BYTES) return null
          output.write(buffer, 0, count)
        }
        output.toByteArray()
      }

      val bitmap = decodeBoundedBitmap(bytes) ?: return null
      synchronized(cache) { cache.put(url, bitmap) }
      bitmap
    } catch (_: Exception) {
      null
    } finally {
      connection?.disconnect()
    }
  }

  private fun decodeBoundedBitmap(bytes: ByteArray): Bitmap? {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
    if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null

    var sampleSize = 1
    while (
      bounds.outWidth / (sampleSize * 2) >= MAX_IMAGE_DIMENSION_PX &&
      bounds.outHeight / (sampleSize * 2) >= MAX_IMAGE_DIMENSION_PX
    ) {
      sampleSize *= 2
    }

    val decodeOptions = BitmapFactory.Options().apply {
      inSampleSize = sampleSize
      inPreferredConfig = Bitmap.Config.ARGB_8888
    }
    return BitmapFactory.decodeByteArray(bytes, 0, bytes.size, decodeOptions)
  }
}

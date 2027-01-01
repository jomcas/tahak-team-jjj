package expo.modules.tahakreel

import android.content.*
import android.net.Uri
import android.os.*
import android.provider.MediaStore
import androidx.core.content.FileProvider
import androidx.media3.common.MimeTypes
import androidx.media3.transformer.*
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.ConcurrentHashMap
import org.json.JSONArray

class ReelProvider : FileProvider()

class TahakReelModule : Module() {
  private val main = Handler(Looper.getMainLooper())
  private val worker = Executors.newSingleThreadExecutor()
  private var running: Transformer? = null
  private var pending: File? = null
  private var destroyed = false
  private val exports = ConcurrentHashMap.newKeySet<String>()

  override fun definition() = ModuleDefinition {
    Name("TahakReel")
    AsyncFunction("findSaved") { clips: List<Map<String, Any>> ->
      val context = requireNotNull(appContext.reactContext).applicationContext
      val stored = context.getSharedPreferences("reels", 0).getString(reelKey(clips), null)
      stored?.takeIf {
        runCatching {
          context.contentResolver.openFileDescriptor(Uri.parse(it), "r")?.use { fd -> fd.statSize > 0 } == true
        }.getOrDefault(false)
      }?.also { exports.add(it) }
    }
    AsyncFunction("save") { clips: List<Map<String, Any>>, promise: Promise ->
      val context = requireNotNull(appContext.reactContext).applicationContext
      main.post {
        if (pending != null || destroyed) {
          promise.reject("BUSY", "Export unavailable", null)
          return@post
        }
        val dir = File(context.cacheDir, "reel-" + UUID.randomUUID())
        pending = dir
        worker.execute {
          try {
            check(dir.mkdirs())
            val key = reelKey(clips)
            val composition = timeline(context, clips, File(dir, "outro.png"))
            main.post {
              if (destroyed) dir.deleteRecursively()
              else try {
                encode(context, dir, composition, key, promise)
              } catch (e: Exception) {
                fail(dir, promise, e)
              }
            }
          } catch (e: Exception) {
            main.post { fail(dir, promise, e) }
          }
        }
      }
      Unit
    }
    AsyncFunction("share") { uri: String, promise: Promise ->
      main.post {
        try {
          require(uri in exports)
          val send = shareVideo(uri)
          requireNotNull(appContext.currentActivity).startActivity(Intent.createChooser(send, null))
          promise.resolve(null)
        } catch (e: Exception) {
          promise.reject("SHARE", "Cannot open chooser", e)
        }
      }
      Unit
    }
    OnDestroy {
      main.post {
        destroyed = true
        running?.cancel()
        val remaining = pending
        worker.execute { remaining?.deleteRecursively() }
        worker.shutdown()
      }
    }
  }

  private fun fail(dir: File, promise: Promise, error: Exception) {
    dir.deleteRecursively()
    running = null
    pending = null
    promise.reject("EXPORT", "Cannot create reel", error)
  }

  private fun encode(context: Context, dir: File, composition: Composition, key: String, promise: Promise) {
    val file = File(dir, "reel.mp4")
    val listener = object : Transformer.Listener {
      override fun onError(composition: Composition, result: ExportResult, error: ExportException) {
        fail(dir, promise, error)
      }
      override fun onCompleted(composition: Composition, result: ExportResult) {
        running = null
        worker.execute {
          try {
            val uri = publish(context, file)
            context.getSharedPreferences("reels", 0).edit().putString(key, uri.toString()).apply()
            dir.deleteRecursively()
            main.post {
              pending = null
              exports.add(uri.toString())
              promise.resolve(uri.toString())
            }
          } catch (e: Exception) {
            main.post { fail(dir, promise, e) }
          }
        }
      }
    }
    val transformer = Transformer.Builder(context).setVideoMimeType(MimeTypes.VIDEO_H264)
      .setAudioMimeType(MimeTypes.AUDIO_AAC).addListener(listener).build()
    running = transformer
    transformer.start(composition, file.path)
  }
}

// Only expose complete MP4s. Android 9 and earlier keep the export private to avoid storage permission.
internal fun publish(context: Context, source: File): Uri {
  val name = "Tahak-" + UUID.randomUUID() + ".mp4"
  if (Build.VERSION.SDK_INT < 29) {
    val folder = File(context.filesDir, "reels").apply { mkdirs() }
    val target = File(folder, name)
    check(source.renameTo(target))
    return FileProvider.getUriForFile(context, context.packageName + ".reels", target)
  }
  val resolver = context.contentResolver
  val values = ContentValues().apply {
    put(MediaStore.Video.Media.DISPLAY_NAME, name)
    put(MediaStore.Video.Media.MIME_TYPE, "video/mp4")
    put(MediaStore.Video.Media.RELATIVE_PATH, "Movies/Tahak")
    put(MediaStore.Video.Media.IS_PENDING, 1)
  }
  val dest = requireNotNull(resolver.insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, values))
  try {
    requireNotNull(resolver.openOutputStream(dest)).use { out -> source.inputStream().use { it.copyTo(out) } }
    values.clear()
    values.put(MediaStore.Video.Media.IS_PENDING, 0)
    check(resolver.update(dest, values, null, null) == 1)
    return dest
  } catch (e: Exception) {
    resolver.delete(dest, null, null)
    throw e
  }
}

internal fun shareVideo(uri: String): Intent = Intent(Intent.ACTION_SEND).apply {
  type = "video/mp4"
  putExtra(Intent.EXTRA_STREAM, Uri.parse(uri))
  clipData = ClipData.newRawUri("Tahak", Uri.parse(uri))
  addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
}

// Reopen the same export after leaving Past hikes. A changed caption or order needs a new render.
internal fun reelKey(clips: List<Map<String, Any>>): String {
  val timeline = JSONArray(clips.map { listOf(it["uri"], it["photoMs"], it["caption"], it["top"]) })
  return UUID.nameUUIDFromBytes(timeline.toString().toByteArray()).toString()
}

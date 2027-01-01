package expo.modules.tahakreel

import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.media.MediaMetadataRetriever
import android.net.Uri
import androidx.media3.common.MimeTypes
import androidx.media3.transformer.*
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Test
import java.io.File
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit

class ReelTest {
  @Test fun mixedMemoriesExportLocally() = checkReel(true)
  @Test fun photoOnlyExport() = checkReel(false)

  private fun checkReel(withVideo: Boolean) {
    val instrument = InstrumentationRegistry.getInstrumentation()
    val context = instrument.targetContext
    val dir = File(context.filesDir, "memories/test").apply { mkdirs() }
    val photo = File(dir, "test.jpg")
    val video = File(dir, "test.mp4")
    val frame = Bitmap.createBitmap(360, 640, Bitmap.Config.ARGB_8888)
    frame.eraseColor(Color.RED)
    photo.outputStream().use { frame.compress(Bitmap.CompressFormat.JPEG, 95, it) }
    instrument.context.assets.open("blue.mp4").use { input -> video.outputStream().use { input.copyTo(it) } }
    fun clip(file: File, ms: Int) = mapOf("uri" to Uri.fromFile(file).toString(),
      "photoMs" to ms, "caption" to "Trail", "top" to false)
    val clips = if (withVideo) listOf(clip(photo, 1000), clip(video, 0)) else listOf(clip(photo, 2000))
    val composition = timeline(context, clips, File(dir, "card.png"))
    val output = File(dir, "reel.mp4")
    val done = CompletableFuture<Unit>()
    instrument.runOnMainSync {
      Transformer.Builder(context).setVideoMimeType(MimeTypes.VIDEO_H264).setAudioMimeType(MimeTypes.AUDIO_AAC)
        .addListener(object : Transformer.Listener {
          override fun onCompleted(c: Composition, r: ExportResult) { done.complete(Unit) }
          override fun onError(c: Composition, r: ExportResult, e: ExportException) { done.completeExceptionally(e) }
        }).build().start(composition, output.path)
    }
    done.get(60, TimeUnit.SECONDS)
    val saved = publish(context, output)
    val reader = MediaMetadataRetriever()
    try {
      reader.setDataSource(context, saved)
      check(reader.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)!!.toInt() in 3900..4200)
      check((reader.extractMetadata(MediaMetadataRetriever.METADATA_KEY_HAS_AUDIO) == "yes") == withVideo)
      check(reader.extractMetadata(MediaMetadataRetriever.METADATA_KEY_LOCATION) == null)
      fun at(time: Long) = reader.getFrameAtTime(time, MediaMetadataRetriever.OPTION_CLOSEST)!!
      val red = at(500000)
      check(red.height > red.width && Color.red(red.getPixel(360,640)) > 200)
      if (withVideo) check(Color.blue(at(1500000).getPixel(360,640)) > 200)
      val share = shareVideo(saved.toString())
      check(share.action == Intent.ACTION_SEND && share.type == "video/mp4")
      check(share.clipData?.getItemAt(0)?.uri == saved)
      check(share.flags and Intent.FLAG_GRANT_READ_URI_PERMISSION != 0)
      check(share.flags and Intent.FLAG_GRANT_WRITE_URI_PERMISSION == 0)
      check(share.`package` == null && share.component == null)
      val end = at(3300000)
      check(Color.green(end.getPixel(50,50)) > 180)
      check((150..570).any { Color.green(end.getPixel(it,640)) < 100 })
    } finally {
      reader.release()
      context.contentResolver.delete(saved, null, null)
      dir.deleteRecursively()
    }
  }
}

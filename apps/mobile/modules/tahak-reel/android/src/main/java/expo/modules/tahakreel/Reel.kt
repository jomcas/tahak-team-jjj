package expo.modules.tahakreel

import android.content.Context
import android.graphics.*
import android.net.Uri
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import androidx.media3.common.Effect
import androidx.media3.common.MediaItem
import androidx.media3.effect.BitmapOverlay
import androidx.media3.effect.OverlayEffect
import androidx.media3.effect.Presentation
import androidx.media3.transformer.*
import java.io.File

private const val WIDTH = 720
private const val HEIGHT = 1280
private const val OUTRO_MS = 2000L

// Build a new timeline from only local media and user captions, never GPS or track data.
internal fun timeline(context: Context, clips: List<Map<String, Any>>, outro: File): Composition {
  require(clips.isNotEmpty())
  val root = File(context.filesDir, "memories").canonicalPath + File.separator
  val items = clips.map { clip ->
    val uri = Uri.parse(clip["uri"] as String)
    require(uri.scheme == "file")
    val file = File(requireNotNull(uri.path)).canonicalFile
    require(file.path.startsWith(root) && file.isFile)
    val duration = (clip["photoMs"] as Number).toLong()
    item(file, duration, clip["caption"] as String, clip["top"] as Boolean)
  }
  val card = Bitmap.createBitmap(WIDTH, HEIGHT, Bitmap.Config.ARGB_8888)
  val canvas = Canvas(card)
  canvas.drawColor(Color.rgb(221, 232, 209))
  val logo = BitmapFactory.decodeResource(context.resources, R.drawable.tahak_reel_logo)
  val half = 225f * logo.height / logo.width
  canvas.drawBitmap(logo, null, RectF(135f, 640-half, 585f, 640+half), Paint(Paint.FILTER_BITMAP_FLAG))
  outro.outputStream().use { check(card.compress(Bitmap.CompressFormat.PNG, 100, it)) }
  card.recycle()
  val sequence = items + item(outro, OUTRO_MS, "", false)
  val tracks = if (clips.any { (it["photoMs"] as Number).toLong() == 0L })
    EditedMediaItemSequence.withAudioAndVideoFrom(sequence)
  else EditedMediaItemSequence.withVideoFrom(sequence)
  return Composition.Builder(tracks).build()
}

private fun item(file: File, photoMs: Long, caption: String, top: Boolean): EditedMediaItem {
  val input = MediaItem.Builder().setUri(Uri.fromFile(file))
  if (photoMs > 0) input.setImageDurationMs(photoMs)
  val effects = mutableListOf<Effect>(
    Presentation.createForWidthAndHeight(WIDTH, HEIGHT, Presentation.LAYOUT_SCALE_TO_FIT)
  )
  if (caption.isNotBlank()) effects.add(OverlayEffect(listOf(Caption(caption, top))))
  val edit = EditedMediaItem.Builder(input.build()).setEffects(Effects(emptyList(), effects))
  if (photoMs > 0) edit.setFrameRate(30)
  return edit.build()
}

// Render the caption only when Media3 reaches this clip. Keep text clear of social app controls.
private class Caption(val text: String, val top: Boolean) : BitmapOverlay() {
  private var cached: Bitmap? = null
  override fun getBitmap(presentationTimeUs: Long): Bitmap {
    cached?.let { return it }
    val paint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
      color = Color.WHITE
      typeface = Typeface.DEFAULT_BOLD
      textSize = 35f
    }
    val layout = StaticLayout.Builder.obtain(text, 0, text.length, paint, 560)
      .setAlignment(Layout.Alignment.ALIGN_CENTER).build()
    val bitmap = Bitmap.createBitmap(WIDTH, HEIGHT, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bitmap)
    val y = if (top) 145f else HEIGHT - 220f - layout.height
    canvas.drawRoundRect(58f, y-14, 662f, y+layout.height+14, 20f, 20f,
      Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xB3000000.toInt() })
    canvas.translate(80f, y)
    layout.draw(canvas)
    cached = bitmap
    return bitmap
  }
  override fun release() {
    super.release()
    cached = null
  }
}

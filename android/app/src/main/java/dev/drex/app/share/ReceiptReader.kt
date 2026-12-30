package dev.drex.app.share

import android.content.ContentResolver
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.pdf.PdfRenderer
import android.media.ExifInterface
import android.net.Uri
import android.os.Build
import android.os.ParcelFileDescriptor
import android.provider.OpenableColumns
import androidx.core.content.IntentCompat
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import dev.drex.app.data.ApiException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import java.io.File
import java.io.IOException
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

/** One thing shared to the app, already copied out of the sender's URI. */
sealed interface Shared {
    val name: String?

    data class Text(val text: String) : Shared {
        override val name: String? = null
    }
    class Pdf(val bytes: ByteArray, override val name: String?) : Shared
    class Image(val bytes: ByteArray, override val name: String?) : Shared
}

class SharedTooLarge : Exception()

/** What a shared PDF yielded on the device: its text layer, or text recognized from its rendered pages. */
sealed interface PdfRead {
    data class Text(val text: String) : PdfRead

    /** [firstPage] is kept for the review screen, so the person can compare the recognized id with the page. */
    class Recognized(val text: String, val firstPage: Bitmap) : PdfRead
}

object ReceiptReader {
    /** Files are read on the device only; a receipt is small, and the caps keep a hostile file out of memory. */
    private const val MAX_DOCUMENT = 5L * 1024 * 1024
    private const val MAX_IMAGE = 20L * 1024 * 1024

    /**
     * Reads everything an ACTION_SEND / ACTION_SEND_MULTIPLE intent carries, right away, while the sender's
     * read grant is alive. Text extras become [Shared.Text]; streams become PDFs or images by MIME type.
     */
    suspend fun read(context: Context, intent: Intent): List<Shared> = withContext(Dispatchers.IO) {
        val resolver = context.contentResolver
        val uris = when (intent.action) {
            Intent.ACTION_SEND -> listOfNotNull(IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri::class.java))
            Intent.ACTION_SEND_MULTIPLE ->
                IntentCompat.getParcelableArrayListExtra(intent, Intent.EXTRA_STREAM, Uri::class.java).orEmpty()
            else -> emptyList()
        }
        val items = ArrayList<Shared>()
        for (uri in uris) {
            val mime = resolver.getType(uri) ?: intent.type ?: ""
            val name = displayName(resolver, uri)
            when {
                mime == "application/pdf" || name?.endsWith(".pdf", ignoreCase = true) == true ->
                    items += Shared.Pdf(readCapped(resolver, uri, MAX_DOCUMENT), name)
                mime.startsWith("image/") -> items += Shared.Image(readCapped(resolver, uri, MAX_IMAGE), name)
                mime.startsWith("text/") -> items += Shared.Text(String(readCapped(resolver, uri, MAX_DOCUMENT), Charsets.UTF_8))
            }
        }
        if (uris.isEmpty()) {
            intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString()?.takeIf { it.isNotBlank() }?.let { items += Shared.Text(it) }
        }
        items
    }

    private fun readCapped(resolver: ContentResolver, uri: Uri, max: Long): ByteArray {
        val stream = resolver.openInputStream(uri) ?: throw java.io.FileNotFoundException(uri.toString())
        return stream.use { input ->
            val out = java.io.ByteArrayOutputStream()
            val buf = ByteArray(64 * 1024)
            var total = 0L
            while (true) {
                val n = input.read(buf)
                if (n < 0) break
                total += n
                if (total > max) throw SharedTooLarge()
                out.write(buf, 0, n)
            }
            out.toByteArray()
        }
    }

    private fun displayName(resolver: ContentResolver, uri: Uri): String? = runCatching {
        resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
            if (c.moveToFirst()) c.getString(0) else null
        }
    }.getOrNull() ?: uri.lastPathSegment

    /** Decodes an image no larger than [maxSide] px on its longest side, upright per its EXIF orientation. */
    fun decode(bytes: ByteArray, maxSide: Int = 2400): Bitmap? {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
        if (bounds.outWidth <= 0) return null
        var sample = 1
        while (maxOf(bounds.outWidth, bounds.outHeight) / sample > maxSide) sample *= 2
        val bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply { inSampleSize = sample })
            ?: return null
        // Missing or damaged EXIF (or a format without it, like PNG) leaves the image as decoded.
        val orientation = runCatching {
            ExifInterface(bytes.inputStream()).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
        }.getOrDefault(ExifInterface.ORIENTATION_NORMAL)
        val matrix = orientationMatrix(orientation) ?: return bitmap
        val upright = Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, matrix, true)
        if (upright !== bitmap) bitmap.recycle()
        return upright
    }

    /** Matrix for each EXIF orientation value; null for normal, undefined or unknown tags. */
    private fun orientationMatrix(orientation: Int): Matrix? {
        val matrix = Matrix()
        when (orientation) {
            ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> matrix.postScale(-1f, 1f)
            ExifInterface.ORIENTATION_ROTATE_180 -> matrix.postRotate(180f)
            ExifInterface.ORIENTATION_FLIP_VERTICAL -> matrix.postScale(1f, -1f)
            ExifInterface.ORIENTATION_TRANSPOSE -> {
                matrix.postRotate(90f)
                matrix.postScale(-1f, 1f)
            }
            ExifInterface.ORIENTATION_ROTATE_90 -> matrix.postRotate(90f)
            ExifInterface.ORIENTATION_TRANSVERSE -> {
                matrix.postRotate(270f)
                matrix.postScale(-1f, 1f)
            }
            ExifInterface.ORIENTATION_ROTATE_270 -> matrix.postRotate(270f)
            else -> return null
        }
        return matrix
    }

    /**
     * Reads a shared PDF entirely on the device ([PdfReceipt] decides how): the text layer through the platform
     * renderer on API 35+, else every page rendered and recognized like an image. Pages are recognized one at a
     * time so only the first stays in memory, for the review screen.
     */
    suspend fun readPdf(context: Context, bytes: ByteArray): PdfRead = withContext(Dispatchers.IO) {
        val dir = File(context.cacheDir, "share").apply { mkdirs() }
        val file = File.createTempFile("receipt", ".pdf", dir)
        try {
            file.writeBytes(bytes)
            ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY).use { fd ->
                val renderer = try {
                    PdfRenderer(fd)
                } catch (e: SecurityException) {
                    throw ApiException(0, PdfReceipt.LOCKED, "")
                } catch (e: IOException) {
                    throw ApiException(0, PdfReceipt.UNREADABLE, "")
                }
                renderer.use { r ->
                    try {
                        when (val plan = PdfReceipt.plan(RendererPages(r))) {
                            is PdfPlan.TextLayer -> PdfRead.Text(plan.text)
                            is PdfPlan.Recognize -> {
                                val first = renderPage(r, 0)
                                val text = buildList {
                                    add(recognize(first))
                                    for (i in 1 until plan.pages) add(recognize(renderPage(r, i)))
                                }.joinToString("\n")
                                PdfRead.Recognized(PdfReceipt.recognized(text), first)
                            }
                        }
                    } catch (e: IllegalStateException) {
                        // A damaged page the platform renderer cannot open.
                        throw ApiException(0, PdfReceipt.UNREADABLE, "")
                    }
                }
            }
        } finally {
            file.delete()
        }
    }

    private class RendererPages(private val renderer: PdfRenderer) : PdfPages {
        override val pageCount: Int get() = renderer.pageCount

        override fun text(index: Int): String? =
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.VANILLA_ICE_CREAM) {
                renderer.openPage(index).use { page -> page.textContents.joinToString("\n") { it.text } }
            } else {
                null
            }
    }

    /** One page on white, 1600 px on its longest side: enough for the recognizer to read a receipt. */
    private fun renderPage(renderer: PdfRenderer, index: Int): Bitmap = renderer.openPage(index).use { page ->
        val scale = 1600f / maxOf(page.width, page.height).coerceAtLeast(1)
        val bmp = Bitmap.createBitmap(
            (page.width * scale).toInt().coerceAtLeast(1),
            (page.height * scale).toInt().coerceAtLeast(1),
            Bitmap.Config.ARGB_8888,
        )
        bmp.eraseColor(Color.WHITE)
        page.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
        bmp
    }

    /** The server takes at most 64 KB of receipt text; recognized text beyond that is noise from a long image. */
    fun capText(text: String, maxBytes: Int = 64 * 1024): String {
        val bytes = text.toByteArray(Charsets.UTF_8)
        if (bytes.size <= maxBytes) return text
        var end = maxBytes
        // Do not cut a multi-byte UTF-8 sequence in half.
        while (end > 0 && (bytes[end].toInt() and 0xC0) == 0x80) end--
        return String(bytes, 0, end, Charsets.UTF_8)
    }

    /** On-device text recognition with the bundled Latin model: no network, no model download. */
    suspend fun recognize(bitmap: Bitmap): String {
        val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
        try {
            return suspendCancellableCoroutine { cont ->
                recognizer.process(InputImage.fromBitmap(bitmap, 0))
                    .addOnSuccessListener { cont.resume(it.text) }
                    .addOnFailureListener { cont.resumeWithException(it) }
            }
        } finally {
            recognizer.close()
        }
    }
}

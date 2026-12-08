package dev.drex.app.share

import dev.drex.app.data.ApiException

/** A PDF's pages as far as the receipt decision needs them: the platform renderer in the app, a fake in tests. */
interface PdfPages {
    val pageCount: Int

    /** The page's text layer, or null when this Android version cannot read text layers (before API 35). */
    fun text(index: Int): String?
}

/** How a shared PDF becomes receipt text. The server never receives the file itself. */
sealed interface PdfPlan {
    /** A usable text layer: sent as text with `ocr = false`. */
    data class TextLayer(val text: String) : PdfPlan

    /** No usable text layer, or none readable on this Android version: render [pages] pages and recognize them. */
    data class Recognize(val pages: Int) : PdfPlan
}

object PdfReceipt {
    /** A Pix receipt is one or two pages; anything longer is some other document. */
    const val MAX_PAGES = 5

    /** The server's limit for receipt text. */
    const val MAX_TEXT_BYTES = 64 * 1024

    /** Fewer letters and digits than this is not a text layer: scans often carry only stray marks. */
    private const val MIN_TEXT_CHARS = 16

    // Local error codes, shown by the share screen.
    const val LOCKED = "pdf_locked"
    const val UNREADABLE = "pdf_unreadable"
    const val NOT_ONE_RECEIPT = "not_one_receipt"

    fun plan(pdf: PdfPages): PdfPlan {
        val pages = pdf.pageCount
        if (pages <= 0) throw ApiException(0, UNREADABLE, "")
        if (pages > MAX_PAGES) throw ApiException(0, NOT_ONE_RECEIPT, "")
        val texts = (0 until pages).map { pdf.text(it) ?: return PdfPlan.Recognize(pages) }
        val text = texts.joinToString("\n").trim()
        if (text.count { it.isLetterOrDigit() } < MIN_TEXT_CHARS) return PdfPlan.Recognize(pages)
        return PdfPlan.TextLayer(withinLimit(text))
    }

    /** Text recognized from the rendered pages, refused when empty or longer than one receipt can be. */
    fun recognized(text: String): String {
        if (text.isBlank()) throw ApiException(0, "no_text", "")
        return withinLimit(text)
    }

    private fun withinLimit(text: String): String =
        if (text.toByteArray(Charsets.UTF_8).size > MAX_TEXT_BYTES) throw ApiException(0, NOT_ONE_RECEIPT, "") else text
}

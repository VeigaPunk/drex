package dev.drex.app

import dev.drex.app.data.ApiException
import dev.drex.app.share.PdfPages
import dev.drex.app.share.PdfPlan
import dev.drex.app.share.PdfReceipt
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class PdfReceiptTest {
    /** [texts] per page; a null page text is what Android before API 35 reports (no text layer API). */
    private class FakePdf(private val texts: List<String?>) : PdfPages {
        var textReads = 0
        override val pageCount: Int get() = texts.size
        override fun text(index: Int): String? = texts[index].also { textReads++ }
    }

    private val receiptPage = """
        Comprovante de transferência Pix
        Valor R$ 45,60
        ID da transação E18236120202612031900abcDEF12345
    """.trimIndent()

    @Test
    fun textLayerIsSentAsTextWithoutOcr() {
        val plan = PdfReceipt.plan(FakePdf(listOf(receiptPage, "Página 2 · Ouvidoria 0800 000 0000")))
        assertEquals(PdfPlan.TextLayer("$receiptPage\nPágina 2 · Ouvidoria 0800 000 0000"), plan)
    }

    @Test
    fun noTextLayerIsRecognizedWithOcr() {
        assertEquals(PdfPlan.Recognize(2), PdfReceipt.plan(FakePdf(listOf("", " \n "))))
        // A scan whose only "text" is a few stray marks is not a text layer either.
        assertEquals(PdfPlan.Recognize(1), PdfReceipt.plan(FakePdf(listOf("— . 1 ·"))))
    }

    @Test
    fun withoutTheTextApiEveryPageIsRecognized() {
        val pdf = FakePdf(listOf(null, receiptPage))
        assertEquals(PdfPlan.Recognize(2), PdfReceipt.plan(pdf))
        assertEquals(1, pdf.textReads)
    }

    @Test
    fun overThePageLimitIsRefusedBeforeReadingText() {
        val pdf = FakePdf(List(PdfReceipt.MAX_PAGES + 1) { receiptPage })
        assertEquals(PdfReceipt.NOT_ONE_RECEIPT, assertThrows(ApiException::class.java) { PdfReceipt.plan(pdf) }.code)
        assertEquals(0, pdf.textReads)
        assertEquals(PdfPlan.Recognize(PdfReceipt.MAX_PAGES), PdfReceipt.plan(FakePdf(List(PdfReceipt.MAX_PAGES) { null })))
    }

    @Test
    fun overTheTextLimitIsRefused() {
        val long = "Pix 0123456789 ".repeat(PdfReceipt.MAX_TEXT_BYTES / 15 + 1)
        assertEquals(PdfReceipt.NOT_ONE_RECEIPT, assertThrows(ApiException::class.java) { PdfReceipt.plan(FakePdf(listOf(long))) }.code)
        assertEquals(PdfReceipt.NOT_ONE_RECEIPT, assertThrows(ApiException::class.java) { PdfReceipt.recognized(long) }.code)
        // Counted in UTF-8 bytes, as the server counts: 40 000 "ç" are 80 000 bytes.
        assertThrows(ApiException::class.java) { PdfReceipt.recognized("ç".repeat(40_000)) }
        assertEquals(receiptPage, PdfReceipt.recognized(receiptPage))
    }

    @Test
    fun emptyOrBlankResultsAreRefused() {
        assertEquals(PdfReceipt.UNREADABLE, assertThrows(ApiException::class.java) { PdfReceipt.plan(FakePdf(emptyList())) }.code)
        assertEquals("no_text", assertThrows(ApiException::class.java) { PdfReceipt.recognized(" \n") }.code)
    }
}

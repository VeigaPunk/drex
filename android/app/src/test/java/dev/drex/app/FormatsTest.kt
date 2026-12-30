package dev.drex.app

import dev.drex.app.data.ReceiptText
import dev.drex.app.data.SampleRepository
import dev.drex.app.format.Dates
import dev.drex.app.format.Documents
import dev.drex.app.format.E2eParts
import dev.drex.app.format.LogFormat
import dev.drex.app.format.Money
import dev.drex.app.format.groupByCivilDay
import dev.drex.app.model.AccountRef
import dev.drex.app.model.Counterparty
import dev.drex.app.model.Direction
import dev.drex.app.model.Kind
import dev.drex.app.model.PixEntry
import dev.drex.app.model.Source
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant
import java.time.LocalDate

class FormatsTest {
    private fun entry(id: String, at: String, direction: Direction = Direction.OUT, cents: Long = 15000) = PixEntry(
        e2eId = id, shortId = id.takeLast(8), accountId = "acc_1", direction = direction, kind = Kind.PIX,
        amountCents = cents, occurredAt = Instant.parse(at), source = Source.RECEIPT,
    )

    @Test
    fun e2eDecodingWithIspbAgent() {
        val p = E2eParts.decode("E18236120202612071812s0a1b2c3d4e")!!
        assertEquals('E', p.prefix)
        assertFalse(p.isReturn)
        assertEquals("18236120", p.agent)
        assertTrue(p.agentIsIspb)
        assertEquals("202612071812", p.stamp)
        assertEquals(Instant.parse("2026-12-07T18:12:00Z"), p.timestamp)
        assertEquals("s0a1b2c3d4e", p.sequence)
    }

    @Test
    fun e2eDecodingWithInitiatorCnpjRootAgent() {
        // A Pix initiated through Open Finance: the agent is the initiator's alphanumeric CNPJ root.
        val p = E2eParts.decode("E12ABC345202612071812s0a1b2c3d4e")!!
        assertEquals("12ABC345", p.agent)
        assertFalse(p.agentIsIspb)
        assertEquals(Instant.parse("2026-12-07T18:12:00Z"), p.timestamp)
    }

    @Test
    fun e2eDecodingOfRefundsAndInvalidIds() {
        val d = E2eParts.decode("D60701190202601310005ABCDEFGHIJK")!!
        assertTrue(d.isReturn)
        assertEquals(Instant.parse("2026-01-31T00:05:00Z"), d.timestamp)
        // 13 Feb 30 is not a date: the id shape is right but the stamp is unreadable.
        assertNull(E2eParts.decode("E18236120202602301812s0a1b2c3d4e")!!.timestamp)
        assertNull(E2eParts.decode("X18236120202612071812s0a1b2c3d4e"))
        assertNull(E2eParts.decode("E18236120202612071812s0a1b2c3d4"))
        assertNull("lowercase agent", E2eParts.decode("E12abc345202612071812s0a1b2c3d4e"))
    }

    @Test
    fun moneyPtBr() {
        assertEquals("R$ 150,00", Money.brl(15000))
        assertEquals("R$ 0,05", Money.brl(5))
        assertEquals("R$ 0,00", Money.brl(0))
        assertEquals("R$ 1.234.567,89", Money.brl(123456789))
        assertEquals("R$ 100.000,00", Money.brl(10000000))
        assertEquals("+R$ 150,00", Money.signed(15000, Direction.IN))
        assertEquals("\u2212R$ 150,00", Money.signed(15000, Direction.OUT))
        assertEquals("\u2212R$ 12,30", Money.net(-1230))
        assertEquals(15000L, Money.parseReais("150"))
        assertEquals(15050L, Money.parseReais("150,5"))
        assertEquals(123456L, Money.parseReais("1.234,56"))
        assertEquals(123456L, Money.parseReais("R$ 1234.56"))
        assertNull(Money.parseReais("abc"))
        assertNull(Money.parseReais("1,234"))
        assertNull(Money.parseReais("99999999999999999999"))
        assertNull(Money.parseReais("99999999999999999,99"))
    }

    @Test
    fun civilDayInSaoPaulo() {
        // 02:30Z is 23:30 of the previous day in São Paulo (UTC−3).
        assertEquals(LocalDate.of(2026, 12, 7), Dates.civilDay(Instant.parse("2026-12-08T02:30:00Z")))
        assertEquals(LocalDate.of(2026, 12, 8), Dates.civilDay(Instant.parse("2026-12-08T03:00:00Z")))
        val groups = groupByCivilDay(
            listOf(
                entry("E18236120202612081200aaaaaaaaaaa", "2026-12-08T12:00:00Z", Direction.IN, 1000),
                entry("E18236120202612080230bbbbbbbbbbb", "2026-12-08T02:30:00Z", Direction.OUT, 2000),
                entry("E18236120202612071500ccccccccccc", "2026-12-07T15:00:00Z", Direction.IN, 500),
            ),
        )
        assertEquals(listOf(LocalDate.of(2026, 12, 8), LocalDate.of(2026, 12, 7)), groups.map { it.day })
        assertEquals(1, groups[0].entries.size)
        assertEquals(2, groups[1].entries.size)
        assertEquals(500L, groups[1].inCents)
        assertEquals(2000L, groups[1].outCents)
        assertEquals("23:30", Dates.time(Instant.parse("2026-12-08T02:30:00Z")))
    }

    @Test
    fun logFormatsMatchContract() {
        val e = entry("E18236120202612071812s0a1b2c3d4e", "2026-12-07T18:12:03Z").copy(
            counterparty = Counterparty("MARIA DA SILVA", "***.123.456-**", "60701190", "ITAÚ UNIBANCO S.A.", null),
            description = "almoço",
        )
        val account = AccountRef("acc_1", "18236120", "NU PAGAMENTOS - IP", "0001", "1234567-8", "Nubank pessoal")
        assertEquals(
            """
            pix E18236120202612071812s0a1b2c3d4e (out)
            Account: Nubank pessoal · NU PAGAMENTOS - IP 0001/1234567-8
            To:      MARIA DA SILVA <***.123.456-**> · ITAÚ UNIBANCO S.A.
            Date:    2026-12-07 15:12:03 -03:00

                R$ 150,00  almoço

            """.trimIndent(),
            LogFormat.medium(e, account),
        )
        assertEquals(
            "1b2c3d4e 2026-12-07 15:12 - R$ 150,00 MARIA DA SILVA [Nubank pessoal]",
            LogFormat.oneline(e, account),
        )
    }

    @Test
    fun documents() {
        assertTrue(Documents.isValidCpf("12345678909"))
        assertFalse(Documents.isValidCpf("12345678900"))
        assertFalse(Documents.isValidCpf("11111111111"))
        assertTrue(Documents.isValidCnpj("11222333000181"))
        assertTrue("alphanumeric CNPJ", Documents.isValidCnpj("12ABC34501DE35"))
        assertFalse(Documents.isValidCnpj("12ABC34501DE36"))
        assertEquals("12ABC34501DE35", Documents.normalize("12.abc.345/01de-35"))
        assertEquals("123.456.789-09", Documents.format("12345678909"))
        assertEquals("12.ABC.345/01DE-35", Documents.format("12ABC34501DE35"))
        assertEquals("***.123.456-**", Documents.format("***.123.456-**"))
    }

    @Test
    fun sampleReceiptParserRepairsOcrDigitsAndReadsTheCounterparty() {
        val text = """
            Comprovante de transferência
            Pix enviado
            Valor: R$ 42,50
            Data: 06/12/2026 13:34:10
            Destino
            Nome: RAFAEL OLIVEIRA
            CPF/CNPJ: ***.321.654-**
            Origem
            Nome: FULANO DE TAL
            ID da transação: E18236120 2O2612061634abcdefghijk
        """.trimIndent()
        val p = ReceiptText.parse(text, null)!!
        assertEquals("E18236120202612061634abcdefghijk", p.e2eId)
        assertTrue(p.repaired)
        assertEquals(4250L, p.amountCents)
        assertEquals(Direction.OUT, p.direction)
        assertEquals("RAFAEL OLIVEIRA", p.counterparty?.name)
        assertEquals("***.321.654-**", p.counterparty?.document)
        assertTrue(SampleRepository.documentsAgree("***.321.654-**", "12332165400"))
        assertTrue("letters compare case-insensitively", SampleRepository.documentsAgree("12abc34501de35", "12.ABC.345/01DE-35"))
        assertTrue("different lengths are not comparable", SampleRepository.documentsAgree("***.321.654-**", "11222333000181"))
        assertTrue("bullet and X masks", SampleRepository.documentsAgree("•••.321.654-XX", "12332165400"))
        assertFalse(SampleRepository.documentsAgree("***.321.654-**", "12399965400"))
    }

    @Test
    fun logFormatWithoutCounterpartyNameAndWithControlCharacters() {
        val e = entry("E18236120202612071812s0a1b2c3d4e", "2026-12-07T18:12:03Z", Direction.IN).copy(
            counterparty = Counterparty(null, "12345678000195", null, null, null),
            description = "a\u0007b",
        )
        val text = LogFormat.medium(e, null)
        assertTrue(text.contains("\nFrom:    - <12345678000195>\n"))
        assertTrue(text.contains("R$ 150,00  a?b"))
        assertEquals("1b2c3d4e 2026-12-07 15:12 + R$ 150,00 12345678000195", LogFormat.oneline(e, null))
        val nobody = e.copy(counterparty = null)
        assertEquals(
            "1b2c3d4e 2026-12-07 15:12 + R$ 150,00 - [99999999]",
            LogFormat.oneline(nobody, AccountRef("acc_x", "99999999", null, null, null, null)),
        )
        // No label, unknown bank, no branch or number: the ISPB alone.
        assertTrue(LogFormat.medium(nobody, AccountRef("acc_x", "99999999", null, null, null, null)).contains("\nAccount: 99999999\nFrom:    -\n"))
    }

    @Test
    fun refundLogMatchesContractExample() {
        val e = PixEntry(
            e2eId = "D60701190202612081530r9Xk2LmQ7pZ", shortId = "Xk2LmQ7pZ".takeLast(8), accountId = "acc_1",
            direction = Direction.IN, kind = Kind.REFUND, amountCents = 15000,
            occurredAt = Instant.parse("2026-12-08T15:30:10Z"),
            counterparty = Counterparty("MARIA DA SILVA", "***.123.456-**", "60701190", "ITAÚ UNIBANCO S.A.", null),
            refundOf = "E18236120202612071812s0a1b2c3d4e", source = Source.RECEIPT,
        )
        val account = AccountRef("acc_1", "18236120", "NU PAGAMENTOS - IP", "0001", "1234567-8", "Nubank pessoal")
        assertEquals(
            """
            refund D60701190202612081530r9Xk2LmQ7pZ (in)
            Account: Nubank pessoal · NU PAGAMENTOS - IP 0001/1234567-8
            Refund-of: E18236120202612071812s0a1b2c3d4e
            From:    MARIA DA SILVA <***.123.456-**> · ITAÚ UNIBANCO S.A.
            Date:    2026-12-08 12:30:10 -03:00

                R$ 150,00

            """.trimIndent(),
            LogFormat.medium(e, account),
        )
    }
}

package dev.drex.app.format

import dev.drex.app.model.Direction
import dev.drex.app.model.PixEntry
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.time.format.DateTimeParseException
import java.util.Locale

/** Amounts and dates are always rendered pt-BR in America/Sao_Paulo, whatever the UI language. */
val PT_BR: Locale = Locale.forLanguageTag("pt-BR")
val SAO_PAULO: ZoneId = ZoneId.of("America/Sao_Paulo")

object Money {
    /** `15000` → `R$ 150,00`; `123456789` → `R$ 1.234.567,89`. Plain space after the symbol, as in the log format. */
    fun brl(cents: Long): String {
        val negative = cents < 0
        val abs = if (negative) -cents else cents
        val reais = (abs / 100).toString()
        val grouped = buildString {
            reais.forEachIndexed { i, c ->
                if (i > 0 && (reais.length - i) % 3 == 0) append('.')
                append(c)
            }
        }
        val centavos = (abs % 100).toString().padStart(2, '0')
        return (if (negative) "-" else "") + "R$ $grouped,$centavos"
    }

    /** `+R$ 150,00` for money in, `−R$ 150,00` (minus sign, U+2212) for money out. */
    fun signed(cents: Long, direction: Direction): String =
        (if (direction == Direction.IN) "+" else "\u2212") + brl(cents)

    /** Net amount with its sign; zero has none. */
    fun net(cents: Long): String = when {
        cents > 0 -> "+" + brl(cents)
        cents < 0 -> "\u2212" + brl(-cents)
        else -> brl(0)
    }

    /** Decimal reais as typed by a person (`150`, `150,5`, `1.234,56`, `1234.56`) → centavos, or null. */
    fun parseReais(input: String): Long? {
        val s = input.trim().removePrefix("R$").trim().replace(" ", "")
        if (s.isEmpty()) return null
        val normalized = when {
            ',' in s -> s.replace(".", "").replace(',', '.')
            s.count { it == '.' } == 1 && s.substringAfter('.').length <= 2 -> s
            else -> s.replace(".", "")
        }
        val value = normalized.toBigDecimalOrNull() ?: return null
        if (value.signum() < 0 || value.scale() > 2) return null
        return runCatching { value.movePointRight(2).longValueExact() }.getOrNull()
    }

    /** Centavos → the editable form `150,00`. */
    fun toInput(cents: Long): String = "${cents / 100},${(cents % 100).toString().padStart(2, '0')}"
}

object Dates {
    private val dayHeader = DateTimeFormatter.ofPattern("EEE, dd MMM yyyy", PT_BR)
    private val dayShort = DateTimeFormatter.ofPattern("dd/MM/yyyy", PT_BR)
    private val time = DateTimeFormatter.ofPattern("HH:mm", PT_BR)
    private val dateTime = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm", PT_BR)
    private val dateTimeSeconds = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm:ss", PT_BR)
    private val logDate = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss xxx", PT_BR)
    private val onelineDate = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm", PT_BR)
    private val utc = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss 'UTC'", PT_BR)
    private val monthKey = DateTimeFormatter.ofPattern("MMMM 'de' yyyy", PT_BR)

    /** The civil day an instant belongs to in America/Sao_Paulo. */
    fun civilDay(instant: Instant): LocalDate = instant.atZone(SAO_PAULO).toLocalDate()

    fun today(clock: Instant = Instant.now()): LocalDate = civilDay(clock)

    /** `seg., 07 dez. 2026` */
    fun dayHeader(day: LocalDate): String = dayHeader.format(day).replaceFirstChar { it.titlecase(PT_BR) }
    fun day(day: LocalDate): String = dayShort.format(day)
    fun time(instant: Instant): String = time.format(instant.atZone(SAO_PAULO))
    fun dateTime(instant: Instant): String = dateTime.format(instant.atZone(SAO_PAULO))
    fun dateTimeSeconds(instant: Instant): String = dateTimeSeconds.format(instant.atZone(SAO_PAULO))
    fun utc(instant: Instant): String = utc.format(instant.atOffset(ZoneOffset.UTC))
    fun month(key: java.time.YearMonth): String = monthKey.format(key).replaceFirstChar { it.titlecase(PT_BR) }

    /** `2026-12-07 15:12:03 -03:00`, the `Date:` line of the medium log format. */
    fun log(instant: Instant): String = logDate.format(instant.atZone(SAO_PAULO))
    fun oneline(instant: Instant): String = onelineDate.format(instant.atZone(SAO_PAULO))

    /** `dd/MM/yyyy` → date, or null. */
    fun parseDay(input: String): LocalDate? = try {
        LocalDate.parse(input.trim(), dayShort)
    } catch (_: DateTimeParseException) {
        null
    }
}

/** A civil day of entries with the day's in/out totals. */
data class DayGroup(
    val day: LocalDate,
    val entries: List<PixEntry>,
    val inCents: Long,
    val outCents: Long,
)

/** Groups entries (already newest first) by their America/Sao_Paulo civil day, keeping order. */
fun groupByCivilDay(entries: List<PixEntry>): List<DayGroup> {
    val groups = ArrayList<DayGroup>()
    var day: LocalDate? = null
    var bucket = ArrayList<PixEntry>()
    fun flush() {
        val d = day ?: return
        groups += DayGroup(
            day = d,
            entries = bucket,
            inCents = bucket.filter { it.direction == Direction.IN }.sumOf { it.amountCents },
            outCents = bucket.filter { it.direction == Direction.OUT }.sumOf { it.amountCents },
        )
    }
    for (entry in entries) {
        val d = Dates.civilDay(entry.occurredAt)
        if (d != day) {
            flush()
            day = d
            bucket = ArrayList()
        }
        bucket += entry
    }
    flush()
    return groups
}

/**
 * The parts of a Pix id: `E` (pix) or `D` (refund) prefix, the 8-character agent that generated it,
 * `yyyyMMddHHmm` in UTC, and 11 free characters.
 *
 * The agent is the payer PSP's ISPB (8 digits) or, for a Pix initiated through Open Finance, the first
 * 8 characters of the payment initiator's CNPJ, which may contain uppercase letters.
 */
data class E2eParts(
    val prefix: Char,
    val agent: String,
    val stamp: String,
    val timestamp: Instant?,
    val sequence: String,
) {
    val isReturn: Boolean get() = prefix == 'D'

    /** Only an all-digit agent can be an ISPB worth resolving through `/v1/banks`. */
    val agentIsIspb: Boolean get() = agent.all { it in '0'..'9' }

    companion object {
        val PATTERN = Regex("^([ED])([0-9A-Z]{8})([0-9]{12})([A-Za-z0-9]{11})$")
        private val stampFormat = DateTimeFormatter.ofPattern("uuuuMMddHHmm")
            .withResolverStyle(java.time.format.ResolverStyle.STRICT)

        fun decode(id: String): E2eParts? {
            val m = PATTERN.matchEntire(id) ?: return null
            val (prefix, agent, stamp, sequence) = m.destructured
            val timestamp = try {
                LocalDateTime.parse(stamp, stampFormat).toInstant(ZoneOffset.UTC)
            } catch (_: DateTimeParseException) {
                null
            }
            return E2eParts(prefix[0], agent, stamp, timestamp, sequence)
        }
    }
}

object Documents {
    /** Digits and uppercase letters only, as stored by the server. */
    fun normalize(input: String): String = input.uppercase(Locale.ROOT).filter { it in '0'..'9' || it in 'A'..'Z' }

    fun isValidCpf(doc: String): Boolean {
        if (doc.length != 11 || !doc.all(Char::isDigit) || doc.all { it == doc[0] }) return false
        val d = doc.map { it - '0' }
        val dv1 = (11 - (0 until 9).sumOf { d[it] * (10 - it) } % 11).let { if (it >= 10) 0 else it }
        val dv2 = (11 - (0 until 10).sumOf { d[it] * (11 - it) } % 11).let { if (it >= 10) 0 else it }
        return d[9] == dv1 && d[10] == dv2
    }

    /** CNPJ: 12 alphanumeric chars (value = ASCII − 48) + 2 numeric check digits, modulo 11 with weights 2..9. */
    fun isValidCnpj(doc: String): Boolean {
        if (doc.length != 14 || !doc.take(12).all { it in '0'..'9' || it in 'A'..'Z' }) return false
        if (!doc.takeLast(2).all(Char::isDigit) || doc.all { it == doc[0] }) return false
        fun dv(body: String): Int {
            var weight = 2
            var sum = 0
            for (i in body.indices.reversed()) {
                sum += (body[i].code - 48) * weight
                weight = if (weight == 9) 2 else weight + 1
            }
            val r = sum % 11
            return if (r < 2) 0 else 11 - r
        }
        val dv1 = dv(doc.take(12))
        val dv2 = dv(doc.take(12) + dv1)
        return doc[12] - '0' == dv1 && doc[13] - '0' == dv2
    }

    fun isValid(doc: String): Boolean = isValidCpf(doc) || isValidCnpj(doc)

    /** `12345678909` → `123.456.789-09`; `12ABC34501DE35` → `12.ABC.345/01DE-35`; anything else as is. */
    fun format(doc: String): String = when {
        doc.length == 11 && doc.all(Char::isDigit) ->
            "${doc.substring(0, 3)}.${doc.substring(3, 6)}.${doc.substring(6, 9)}-${doc.substring(9)}"
        doc.length == 14 && doc.none { it == '*' || it == '.' } ->
            "${doc.substring(0, 2)}.${doc.substring(2, 5)}.${doc.substring(5, 8)}/${doc.substring(8, 12)}-${doc.substring(12)}"
        else -> doc
    }
}

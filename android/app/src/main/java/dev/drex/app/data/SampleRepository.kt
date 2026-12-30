package dev.drex.app.data

import android.database.sqlite.SQLiteDatabase
import dev.drex.app.format.Dates
import dev.drex.app.format.E2eParts
import dev.drex.app.format.SAO_PAULO
import dev.drex.app.model.Account
import dev.drex.app.model.AccountRef
import dev.drex.app.model.Bank
import dev.drex.app.model.Connector
import dev.drex.app.model.Counterparty
import dev.drex.app.model.CreateAccountRequest
import dev.drex.app.model.CreatedAccount
import dev.drex.app.model.CreatedToken
import dev.drex.app.model.Direction
import dev.drex.app.model.ExportFormat
import dev.drex.app.model.GroupBy
import dev.drex.app.model.IngestCredentials
import dev.drex.app.model.IngestItemResult
import dev.drex.app.model.IngestResponse
import dev.drex.app.model.IngestStatus
import dev.drex.app.model.Kind
import dev.drex.app.model.Owner
import dev.drex.app.model.PixDetail
import dev.drex.app.model.PixEntry
import dev.drex.app.model.PixFilter
import dev.drex.app.model.PixPage
import dev.drex.app.model.DrexJson
import dev.drex.app.model.Summary
import dev.drex.app.model.Source
import dev.drex.app.model.SummaryGroup
import dev.drex.app.model.SummaryTotal
import dev.drex.app.model.TokenInfo
import dev.drex.app.model.UnconfirmedEntry
import dev.drex.app.model.UnconfirmedPage
import dev.drex.app.model.UnconfirmedState
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.encodeToJsonElement
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import java.io.File
import java.text.Normalizer
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import kotlin.random.Random

/**
 * An in-memory DREX with three months of plausible history, so the app can be explored without a
 * server. It follows the contract's semantics (filters, cursors, suffix lookup, dedupe on
 * `(e2e_id, account_id)`) but nothing leaves the device, and the UI badges it as sample data.
 */
class SampleRepository(private val clock: () -> Instant = Instant::now) : PixRepository {
    override val isSample = true
    override val baseUrl = "https://drex.example"

    private val lock = Any()
    private var state = SampleState.generate(clock())

    /** A short pause so loading states are visible and the sample feels like the real thing. */
    private suspend fun <T> io(block: () -> T): T {
        delay(120)
        return withContext(Dispatchers.Default) { synchronized(lock, block) }
    }

    override suspend fun owner(): Owner = io { state.owner }

    override suspend fun deleteOwner() = io { state = SampleState.generate(clock()) }

    override suspend fun accounts(): List<Account> = io { state.accounts.map(::withStats) }

    override suspend fun createAccount(request: CreateAccountRequest): CreatedAccount = io {
        val holder = request.holderDocument
        if (holder != state.owner.document) {
            throw ApiException(422, "holder_mismatch", "holder_document must be the owner's own CPF")
        }
        val existing = state.accounts.firstOrNull { it.ispb == request.ispb && it.branch == request.branch && it.number == request.number }
        if (existing != null) {
            if (existing.disconnectedAt == null) {
                throw ApiException(409, "conflict", "An account with this bank, branch and number already exists")
            }
            val updated = existing.copy(
                label = request.label ?: existing.label,
                holderDocument = holder,
                connector = request.connector ?: Connector.API,
                disconnectedAt = null,
            )
            state.accounts[state.accounts.indexOf(existing)] = updated
            val token = "drx_ingest_" + randomId(32)
            return@io CreatedAccount(withStats(updated), token, "$baseUrl/v1/hooks/$token")
        }
        val account = Account(
            id = "acc_" + randomId(16),
            ispb = request.ispb,
            bankName = SAMPLE_BANKS.firstOrNull { it.ispb == request.ispb }?.name,
            branch = request.branch,
            number = request.number,
            label = request.label,
            holderDocument = holder,
            connector = request.connector ?: Connector.API,
            createdAt = clock(),
        )
        state.accounts += account
        val token = "drx_ingest_" + randomId(32)
        CreatedAccount(account, token, "$baseUrl/v1/hooks/$token")
    }

    override suspend fun rotateToken(accountId: String): IngestCredentials = io {
        requireAccount(accountId)
        val token = "drx_ingest_" + randomId(32)
        IngestCredentials(token, "$baseUrl/v1/hooks/$token")
    }

    override suspend fun disconnectAccount(accountId: String, purge: Boolean): Unit = io {
        val account = requireAccount(accountId)
        if (purge) {
            state.accounts.remove(account)
            state.entries.filter { it.accountId == accountId }.forEach { state.raw.remove(key(it)) }
            state.entries.removeAll { it.accountId == accountId }
            state.unconfirmed.removeAll { it.accountId == accountId }
            state.ingestedAt.remove(accountId)
        } else {
            state.accounts[state.accounts.indexOf(account)] = account.copy(disconnectedAt = clock())
        }
    }

    override suspend fun banks(q: String): List<Bank> = io {
        val needle = fold(q.trim())
        SAMPLE_BANKS.filter {
            needle.isEmpty() || fold(it.name).contains(needle) || fold(it.shortName ?: "").contains(needle) || it.ispb.contains(needle)
        }
    }

    override suspend fun pix(filter: PixFilter, cursor: String?, limit: Int): PixPage = io {
        val all = state.entries.filter { matches(it, filter) }
        val start = cursor?.toIntOrNull() ?: 0
        val end = minOf(all.size, start + limit.coerceIn(1, 500))
        PixPage(all.subList(start, end), if (end < all.size) end.toString() else null)
    }

    override suspend fun pixDetail(id: String): List<PixDetail> = io {
        val matching = if (id.length == 32) {
            state.entries.filter { it.e2eId == id }
        } else if (id.length >= 6) {
            state.entries.filter { it.e2eId.endsWith(id) }
        } else {
            throw ApiException(400, "invalid_request", "An id needs at least 6 characters")
        }
        val ids = matching.map { it.e2eId }.distinct()
        if (ids.size > 1) {
            throw ApiException(
                409, "ambiguous_id", "More than one Pix id ends with $id",
                buildJsonObject { put("candidates", JsonArray(ids.map(::JsonPrimitive))) },
            )
        }
        if (matching.isEmpty()) throw ApiException(404, "not_found", "No Pix entry with id $id")
        matching.map { e ->
            PixDetail(
                e, state.raw[key(e)], accountRef(e.accountId),
                linkedUnconfirmed = state.unconfirmed.firstOrNull { it.confirmedBy == e.e2eId && it.accountId == e.accountId },
            )
        }
    }

    override suspend fun summary(filter: PixFilter, groupBy: GroupBy): Summary = io {
        val entries = state.entries.filter { matches(it, filter) }
        val groups = entries.groupBy { e ->
            when (groupBy) {
                GroupBy.DAY -> Dates.civilDay(e.occurredAt).toString()
                GroupBy.MONTH -> Dates.civilDay(e.occurredAt).toString().take(7)
                GroupBy.ACCOUNT -> e.accountId
                GroupBy.COUNTERPARTY -> e.counterparty?.name ?: ""
                GroupBy.DIRECTION -> e.direction.wire
            }
        }.map { (key, list) -> SummaryGroup(key, sumIn(list), sumOut(list), list.size.toLong()) }
        Summary(groups, SummaryTotal(sumIn(entries), sumOut(entries), entries.size.toLong()))
    }

    override suspend fun export(filter: PixFilter, format: ExportFormat, includeRaw: Boolean, target: File) {
        val snapshot = io {
            SampleExport.Snapshot(
                owner = state.owner,
                accounts = state.accounts.map(::withStats),
                entries = state.entries.filter { matches(it, filter) },
                // json: the open movements matching the account, direction and date filters.
                unconfirmed = state.unconfirmed.filter { u ->
                    val day = Dates.civilDay(u.occurredAt)
                    u.isOpen && (filter.accountId == null || u.accountId == filter.accountId) &&
                        (filter.direction == null || u.direction == filter.direction) &&
                        (filter.from == null || day >= filter.from) && (filter.to == null || day <= filter.to)
                },
                // sqlite: every row of the exported accounts, open and confirmed, with its link.
                allUnconfirmed = state.unconfirmed.filter { filter.accountId == null || it.accountId == filter.accountId },
                raw = if (includeRaw) state.raw.toMap() else null,
            )
        }
        withContext(Dispatchers.IO) {
            target.parentFile?.mkdirs()
            target.delete()
            SampleExport.write(target, format, snapshot, clock())
        }
    }

    override suspend fun tokens(): List<TokenInfo> = io { state.tokens.toList() }

    override suspend fun createReadToken(label: String): CreatedToken = io {
        val info = TokenInfo("tok_" + randomId(12), "read", label, clock(), null)
        state.tokens += info
        CreatedToken(info.id, info.scope, info.label, "drx_read_" + randomId(32), info.createdAt)
    }

    override suspend fun revokeToken(id: String) = io {
        if (!state.tokens.removeAll { it.id == id }) throw ApiException(404, "not_found", "No token $id")
    }

    override suspend fun unconfirmed(state: UnconfirmedState, accountId: String?, cursor: String?, limit: Int): UnconfirmedPage = io {
        val all = this.state.unconfirmed.filter {
            (accountId == null || it.accountId == accountId) && when (state) {
                UnconfirmedState.OPEN -> it.isOpen
                UnconfirmedState.CONFIRMED -> !it.isOpen
                UnconfirmedState.ALL -> true
            }
        }
        val start = cursor?.toIntOrNull() ?: 0
        val end = minOf(all.size, start + limit.coerceIn(1, 500))
        UnconfirmedPage(all.subList(start, end), if (end < all.size) end.toString() else null)
    }

    override suspend fun confirmUnconfirmed(id: String, e2eId: String): UnconfirmedEntry = io {
        val index = state.unconfirmed.indexOfFirst { it.id == id }
        if (index < 0) throw ApiException(404, "not_found", "No unconfirmed entry $id")
        val unc = state.unconfirmed[index]
        if (!unc.isOpen) throw ApiException(409, "conflict", "This movement is already confirmed by ${unc.confirmedBy}")
        val entry = state.entries.firstOrNull { it.e2eId == e2eId && it.accountId == unc.accountId }
            ?: throw ApiException(409, "conflict", "No history entry $e2eId on this account")
        if (entry.direction != unc.direction || entry.amountCents != unc.amountCents) {
            throw ApiException(409, "conflict", "The entry's direction or amount differs from this movement")
        }
        if (state.unconfirmed.any { it.confirmedBy == e2eId && it.accountId == unc.accountId }) {
            throw ApiException(409, "conflict", "Entry $e2eId already confirms another movement")
        }
        link(index, entry)
    }

    override suspend fun unlinkUnconfirmed(id: String): UnconfirmedEntry = io {
        val index = state.unconfirmed.indexOfFirst { it.id == id }
        if (index < 0) throw ApiException(404, "not_found", "No unconfirmed entry $id")
        val unc = state.unconfirmed[index]
        if (unc.isOpen) throw ApiException(409, "conflict", "This movement is not linked to an entry")
        unc.copy(confirmedBy = null, confirmedAt = null).also { state.unconfirmed[index] = it }
    }

    override suspend fun removeEntry(e2eId: String, accountId: String): Unit = io {
        val entry = state.entries.firstOrNull { it.e2eId == e2eId && it.accountId == accountId }
            ?: throw ApiException(404, "not_found", "No entry $e2eId on account $accountId")
        state.entries.remove(entry)
        state.raw.remove(key(entry))
        // A movement this entry had confirmed is open again.
        state.unconfirmed.replaceAll { if (it.confirmedBy == e2eId && it.accountId == accountId) it.copy(confirmedBy = null, confirmedAt = null) else it }
    }

    /** Links an open unconfirmed movement to [entry]. Only a link: the history entry is not touched. */
    private fun link(index: Int, entry: PixEntry): UnconfirmedEntry {
        val linked = state.unconfirmed[index].copy(confirmedBy = entry.e2eId, confirmedAt = clock())
        state.unconfirmed[index] = linked
        return linked
    }

    /** The contract's automatic match: same account, direction, amount and civil day; closest in time; a tie matches nothing. */
    private fun autoMatch(entry: PixEntry): Int? {
        val day = Dates.civilDay(entry.occurredAt)
        val candidates = state.unconfirmed.withIndex().filter { (_, u) ->
            u.isOpen && u.accountId == entry.accountId && u.direction == entry.direction &&
                u.amountCents == entry.amountCents && Dates.civilDay(u.occurredAt) == day &&
                documentsAgree(u.counterparty?.document, entry.counterparty?.document)
        }
        if (candidates.isEmpty()) return null
        val byDistance = candidates.groupBy { kotlin.math.abs(it.value.occurredAt.epochSecond - entry.occurredAt.epochSecond) }
        val best = byDistance.getValue(byDistance.keys.min())
        return best.singleOrNull()?.index
    }

    override suspend fun ingestReceipt(accountId: String, receipt: Receipt, direction: Direction?, dryRun: Boolean): IngestResponse = io {
        val account = requireAccount(accountId)
        if (receipt.text.toByteArray(Charsets.UTF_8).size > MAX_RECEIPT_TEXT) {
            throw ApiException(413, "payload_too_large", "Receipt text over 64 KB")
        }
        val (text, ocr) = receipt.text to receipt.ocr
        val parsed = ReceiptText.parse(text, direction)
            ?: throw ApiException(422, "unparseable_receipt", "No Pix id, amount and date could be found in this receipt")
        val existing = state.entries.firstOrNull { it.e2eId == parsed.e2eId && it.accountId == account.id }
        val status = when {
            existing == null -> IngestStatus.CREATED
            existing.amountCents != parsed.amountCents || existing.direction != parsed.direction -> IngestStatus.REJECTED
            existing.description == null && parsed.description != null -> IngestStatus.MERGED
            else -> IngestStatus.DUPLICATE
        }
        val now = clock()
        val candidate = PixEntry(
            e2eId = parsed.e2eId, shortId = parsed.e2eId.takeLast(8), accountId = account.id,
            direction = parsed.direction, kind = if (parsed.e2eId.startsWith("D")) Kind.REFUND else Kind.PIX,
            amountCents = parsed.amountCents, occurredAt = parsed.occurredAt,
            counterparty = parsed.counterparty,
            description = parsed.description, source = if (ocr) Source.RECEIPT_OCR else Source.RECEIPT,
        )
        val written = when (status) {
            IngestStatus.CREATED -> candidate
            IngestStatus.MERGED -> existing!!.copy(description = parsed.description)
            else -> existing
        }
        val match = if (status == IngestStatus.CREATED) autoMatch(candidate) else null
        val confirms = match?.let { state.unconfirmed[it].id }
        if (!dryRun) {
            when (status) {
                IngestStatus.CREATED -> {
                    val entry = candidate.copy(ingestedAt = now)
                    state.entries += entry
                    state.entries.sortWith(NEWEST_FIRST)
                    state.raw[key(entry)] = buildJsonObject {
                        put("text", text)
                        if (ocr) put("ocr", true)
                    }
                    match?.let { link(it, entry) }
                }
                IngestStatus.MERGED -> state.entries[state.entries.indexOf(existing!!)] = written!!
                else -> Unit
            }
            if (status != IngestStatus.REJECTED) state.ingestedAt[account.id] = now
        }
        val shown = if (status == IngestStatus.REJECTED) candidate else written
        val item = IngestItemResult(
            parsed.e2eId, status, if (status == IngestStatus.REJECTED) "conflict" else null,
            entry = if (dryRun) shown?.copy(ingestedAt = null) else state.entries.firstOrNull { it.e2eId == parsed.e2eId && it.accountId == account.id } ?: shown,
            repaired = parsed.repaired,
            confirms = confirms,
        )
        IngestResponse(
            results = listOf(item),
            created = if (status == IngestStatus.CREATED) 1 else 0,
            duplicate = if (status == IngestStatus.DUPLICATE) 1 else 0,
            merged = if (status == IngestStatus.MERGED) 1 else 0,
            rejected = if (status == IngestStatus.REJECTED) 1 else 0,
        )
    }

    private fun requireAccount(id: String): Account =
        state.accounts.firstOrNull { it.id == id } ?: throw ApiException(404, "not_found", "No account $id")

    private fun accountRef(id: String): AccountRef? = state.accounts.firstOrNull { it.id == id }?.ref()

    private fun withStats(account: Account): Account = account.copy(
        pixCount = state.entries.count { it.accountId == account.id }.toLong(),
        unconfirmedCount = state.unconfirmed.count { it.accountId == account.id && it.isOpen }.toLong(),
        lastIngestAt = state.ingestedAt[account.id],
    )

    private fun matches(e: PixEntry, f: PixFilter): Boolean {
        if (f.direction != null && e.direction != f.direction) return false
        if (f.kind != null && e.kind != f.kind) return false
        if (f.accountId != null && e.accountId != f.accountId) return false
        val day = Dates.civilDay(e.occurredAt)
        if (f.from != null && day < f.from) return false
        if (f.to != null && day > f.to) return false
        if (f.minCents != null && e.amountCents < f.minCents) return false
        if (f.maxCents != null && e.amountCents > f.maxCents) return false
        if (f.counterpartyDocument != null && e.counterparty?.document != f.counterpartyDocument) return false
        val q = f.q?.trim()?.takeIf { it.isNotEmpty() }?.let(::fold) ?: return true
        val cp = e.counterparty
        return listOfNotNull(cp?.name, cp?.document, cp?.key, e.description, e.txid, e.e2eId).any { fold(it).contains(q) }
    }


    companion object {
        /** The server's limit on receipt text, extracted or recognized. */
        const val MAX_RECEIPT_TEXT = 64 * 1024

        val NEWEST_FIRST: Comparator<PixEntry> =
            compareByDescending<PixEntry> { it.occurredAt }.thenBy { it.e2eId }.thenBy { it.accountId }

        fun key(e: PixEntry) = e.e2eId + "|" + e.accountId

        fun fold(s: String): String =
            Normalizer.normalize(s, Normalizer.Form.NFD).replace(Regex("\\p{M}+"), "").lowercase()

        /**
         * Counterparty documents agree unless their visible characters contradict. Formatting (`.`, `/`, `-`,
         * spaces) is dropped first; different lengths are not comparable and never contradict; letters compare case-insensitively; any other non-alphanumeric character (`*`, `•`) is a wildcard, and so is
         * `X`/`x` in an 11-position document, since a CPF holds no letters. A missing document never blocks.
         */
        fun documentsAgree(a: String?, b: String?): Boolean {
            fun clean(d: String) = d.filterNot { it == '.' || it == '/' || it == '-' || it.isWhitespace() }
            val x = a?.let(::clean) ?: return true
            val y = b?.let(::clean) ?: return true
            if (x.length != y.length) return true
            fun wild(c: Char, len: Int) = !(c in '0'..'9' || c in 'A'..'Z' || c in 'a'..'z') || (len == 11 && (c == 'X' || c == 'x'))
            return x.indices.all { wild(x[it], x.length) || wild(y[it], y.length) || x[it].equals(y[it], ignoreCase = true) }
        }

        private fun sumIn(list: List<PixEntry>) = list.filter { it.direction == Direction.IN }.sumOf { it.amountCents }
        private fun sumOut(list: List<PixEntry>) = list.filter { it.direction == Direction.OUT }.sumOf { it.amountCents }

        private const val ALNUM = "abcdefghijklmnopqrstuvwxyz0123456789"
        fun randomId(n: Int, random: Random = Random.Default) = buildString { repeat(n) { append(ALNUM[random.nextInt(ALNUM.length)]) } }

        /** An illustrative slice of the BCB participant list. */
        val SAMPLE_BANKS = listOf(
            Bank("00000000", "BCO DO BRASIL S.A.", "Banco do Brasil"),
            Bank("00360305", "CAIXA ECONOMICA FEDERAL", "Caixa"),
            Bank("00416968", "BANCO INTER", "Inter"),
            Bank("01181521", "BCO COOPERATIVO SICREDI S.A.", "Sicredi"),
            Bank("02038232", "BANCO SICOOB S.A.", "Sicoob"),
            Bank("08561701", "PAGSEGURO INTERNET IP S.A.", "PagBank"),
            Bank("10573521", "MERCADO PAGO IP LTDA.", "Mercado Pago"),
            Bank("18236120", "NU PAGAMENTOS - IP", "Nubank"),
            Bank("22896431", "PICPAY", "PicPay"),
            Bank("30306294", "BCO BTG PACTUAL S.A.", "BTG Pactual"),
            Bank("31872495", "BCO C6 S.A.", "C6 Bank"),
            Bank("60701190", "ITAÚ UNIBANCO S.A.", "Itaú"),
            Bank("60746948", "BCO BRADESCO S.A.", "Bradesco"),
            Bank("90400888", "BCO SANTANDER (BRASIL) S.A.", "Santander"),
        )
    }
}

/** The mutable sample dataset. */
private class SampleState(
    val owner: Owner,
    val accounts: MutableList<Account>,
    val entries: MutableList<PixEntry>,
    val raw: MutableMap<String, JsonElement>,
    val ingestedAt: MutableMap<String, Instant>,
    val tokens: MutableList<TokenInfo>,
    val unconfirmed: MutableList<UnconfirmedEntry>,
) {
    companion object {
        private val utcStamp = DateTimeFormatter.ofPattern("yyyyMMddHHmm").withZone(ZoneOffset.UTC)

        fun generate(now: Instant): SampleState {
            val random = Random(20261207)
            val today = Dates.civilDay(now)
            val created = today.minusDays(120).atStartOfDay(SAO_PAULO).toInstant()
            val owner = Owner("own_sample", "12345678909", "cpf", "Fulano de Tal", created)
            val nubank = Account("acc_sample_nubank", "18236120", "NU PAGAMENTOS - IP", "0001", "1234567-8", "Nubank pessoal", owner.document, Connector.RECEIPT, created)
            val itau = Account("acc_sample_itau", "60701190", "ITAÚ UNIBANCO S.A.", "0745", "12345-6", "Itaú salário", owner.document, Connector.OPEN_FINANCE, created)
            val inter = Account("acc_sample_inter", "00416968", "BANCO INTER", "0001", "9876543-2", "Inter reserva", owner.document, Connector.API, created)
            val mp = Account("acc_sample_mp", "10573521", "MERCADO PAGO IP LTDA.", null, "88990011-2", "Loja (vendas)", owner.document, Connector.BCB_PIX_WEBHOOK, created)
            val accounts = mutableListOf(nubank, itau, inter, mp)
            val entries = ArrayList<PixEntry>()
            val raw = HashMap<String, JsonElement>()

            fun at(day: LocalDate, hour: Int, minute: Int): Instant? {
                val t = day.atTime(LocalTime.of(hour, minute, random.nextInt(60))).atZone(SAO_PAULO).toInstant()
                return if (t.isAfter(now)) null else t
            }

            fun e2e(prefix: Char, ispb: String, t: Instant) =
                prefix + ispb + utcStamp.format(t) + SampleRepository.randomId(11, random)

            fun add(
                account: Account, direction: Direction, cents: Long, t: Instant, cp: Counterparty?,
                description: String? = null, id: String? = null, kind: Kind = Kind.PIX, refundOf: String? = null,
                txid: String? = null, source: Source? = null,
            ): PixEntry {
                val payerIspb = if (direction == Direction.OUT) account.ispb else cp?.ispb ?: "00000000"
                val e2e = id ?: e2e(if (kind == Kind.REFUND) 'D' else 'E', payerIspb, t)
                val entry = PixEntry(
                    e2eId = e2e, shortId = e2e.takeLast(8), accountId = account.id, direction = direction, kind = kind,
                    amountCents = cents, occurredAt = t, counterparty = cp, txid = txid, description = description,
                    refundOf = refundOf, source = source ?: Source.valueOf(account.connector.name),
                    ingestedAt = minOf(now, t.plus(random.nextLong(1, 240), ChronoUnit.MINUTES)),
                )
                entries += entry
                raw[SampleRepository.key(entry)] = SampleRaw.of(entry, account)
                return entry
            }

            val people = listOf(
                Counterparty("MARIA DA SILVA", "***.123.456-**", "60701190", "ITAÚ UNIBANCO S.A.", null),
                Counterparty("JOÃO PEREIRA SANTOS", "***.987.654-**", "18236120", "NU PAGAMENTOS - IP", "joao.pereira@email.com"),
                Counterparty("ANA CAROLINA SOUZA", "***.456.789-**", "00000000", "BCO DO BRASIL S.A.", null),
                Counterparty("RAFAEL OLIVEIRA", "***.321.654-**", "31872495", "BCO C6 S.A.", "+5511987654321"),
            )
            val shops = listOf(
                Triple(Counterparty("PADARIA PÃO DOURADO LTDA", "12.345.678/0001-95", "08561701", "PAGSEGURO INTERNET IP S.A.", null), 900L..4800L, null),
                Triple(Counterparty("IFOOD.COM AGENCIA DE RESTAURANTES ONLINE S.A.", "14.380.200/0001-21", "60746948", "BCO BRADESCO S.A.", null), 2800L..13500L, "pedido iFood"),
                Triple(Counterparty("UBER DO BRASIL TECNOLOGIA LTDA.", "17.895.646/0001-87", "60701190", "ITAÚ UNIBANCO S.A.", null), 1200L..6400L, null),
                Triple(Counterparty("SUPERMERCADO BOA COMPRA LTDA", "45.678.901/0001-23", "00360305", "CAIXA ECONOMICA FEDERAL", null), 6500L..48000L, null),
                Triple(Counterparty("DROGARIA SÃO PAULO S.A.", "61.412.110/0001-55", "60746948", "BCO BRADESCO S.A.", null), 1500L..18000L, null),
                Triple(Counterparty(null, null, "10573521", "MERCADO PAGO IP LTDA.", "a3c1f2e4-5b6d-4e7f-8a9b-0c1d2e3f4a5b"), 2000L..9000L, null),
            )
            val employer = Counterparty("EMPRESA EXEMPLO TECNOLOGIA LTDA", "11.222.333/0001-81", "60746948", "BCO BRADESCO S.A.", null)
            val condo = Counterparty("CONDOMÍNIO EDIFÍCIO AURORA", "98.765.432/0001-10", "00000000", "BCO DO BRASIL S.A.", "98765432000110")
            val energy = Counterparty("ENEL DISTRIBUIÇÃO SÃO PAULO", "61.695.227/0001-93", "90400888", "BCO SANTANDER (BRASIL) S.A.", null)
            val buyers = listOf(
                Counterparty("LUCAS MARTINS", "***.234.567-**", "18236120", "NU PAGAMENTOS - IP", null),
                Counterparty("BEATRIZ COSTA", "***.876.543-**", "22896431", "PICPAY", null),
                Counterparty("CARLOS EDUARDO LIMA", "***.345.678-**", "00416968", "BANCO INTER", null),
                Counterparty("FERNANDA ALVES", null, "31872495", "BCO C6 S.A.", null),
            )
            val ownerElsewhere = { bank: Account -> Counterparty("FULANO DE TAL", "***.456.789-**", bank.ispb, bank.bankName, null) }

            for (back in 0L..92L) {
                val day = today.minusDays(back)
                // Salary on the 5th, condo on the 8th, energy on the 12th: the regular rhythm of a month.
                if (day.dayOfMonth == 5) at(day, 8, 3)?.let { add(itau, Direction.IN, 780000, it, employer, "SALARIO", txid = "FOLHA" + day.toString().replace("-", "")) }
                if (day.dayOfMonth == 8) at(day, 9, 41)?.let { add(itau, Direction.OUT, 92000, it, condo, "condomínio") }
                if (day.dayOfMonth == 12) at(day, 19, 7)?.let { add(nubank, Direction.OUT, 18000L + random.nextLong(0, 9000), it, energy, "conta de luz") }
                if (day.dayOfMonth == 6 || day.dayOfMonth == 20) {
                    at(day, 10, 15)?.let { t ->
                        val cents = 150000L + random.nextLong(0, 4) * 25000
                        val id = e2e('E', itau.ispb, t)
                        add(itau, Direction.OUT, cents, t, ownerElsewhere(nubank), "reserva", id = id)
                        add(nubank, Direction.IN, cents, t, ownerElsewhere(itau), "reserva", id = id)
                    }
                }
                val purchases = random.nextInt(0, 4)
                repeat(purchases) {
                    val (cp, range, desc) = shops[random.nextInt(shops.size)]
                    val account = if (random.nextInt(4) == 0) inter else nubank
                    at(day, random.nextInt(7, 23), random.nextInt(60))?.let {
                        add(account, Direction.OUT, random.nextLong(range.first, range.last), it, cp, desc)
                    }
                }
                if (random.nextInt(5) == 0) {
                    val p = people[random.nextInt(people.size)]
                    val out = random.nextBoolean()
                    at(day, random.nextInt(9, 22), random.nextInt(60))?.let {
                        add(nubank, if (out) Direction.OUT else Direction.IN, random.nextLong(2, 30) * 500, it, p,
                            listOf("almoço", "racha da conta", "presente", null, "aluguel do salão", null)[random.nextInt(6)])
                    }
                }
                if (random.nextInt(3) == 0) {
                    val b = buyers[random.nextInt(buyers.size)]
                    at(day, random.nextInt(8, 21), random.nextInt(60))?.let {
                        add(mp, Direction.IN, random.nextLong(39, 260) * 100 + 90, it, b, null, txid = "VENDA" + SampleRepository.randomId(10, random).uppercase())
                    }
                }
                if (back == 3L) {
                    at(day, 12, 20)?.let { t ->
                        val original = add(nubank, Direction.OUT, 6890, t, shops[1].first, "pedido iFood (cancelado)")
                        add(nubank, Direction.IN, 6890, t.plus(47, ChronoUnit.MINUTES), shops[1].first, "devolução: pedido cancelado",
                            kind = Kind.REFUND, refundOf = original.e2eId)
                    }
                }
                if (back == 15L) {
                    at(day, 16, 2)?.let { t ->
                        val sale = add(mp, Direction.IN, 15990, t, buyers[0], null, txid = "VENDA9KX2P0QZ7B")
                        add(mp, Direction.OUT, 15990, t.plus(2, ChronoUnit.HOURS), buyers[0], "produto devolvido",
                            kind = Kind.REFUND, refundOf = sale.e2eId, id = e2e('D', mp.ispb, t.plus(2, ChronoUnit.HOURS)))
                    }
                }
                if (back == 1L) {
                    // A receipt shared as a screenshot: its text came from on-device recognition.
                    at(day, 13, 34)?.let { add(nubank, Direction.OUT, 4250, it, people[3], "almoço", source = Source.RECEIPT_OCR) }
                }
                if (back == 9L) {
                    // A Pix started through an Open Finance payment initiator: the id's agent segment is the
                    // initiator's CNPJ root (alphanumeric), not a bank ISPB.
                    at(day, 18, 47)?.let { t ->
                        add(itau, Direction.OUT, 31480, t, shops[3].first, "compra online", id = e2e('E', "12ABC345", t))
                    }
                }
            }
            entries.sortWith(SampleRepository.NEWEST_FIRST)
            val ingested = HashMap<String, Instant>()
            for (a in accounts) entries.filter { it.accountId == a.id }.mapNotNull { it.ingestedAt }.maxOrNull()?.let { ingested[a.id] = it }
            val tokens = mutableListOf(
                TokenInfo("tok_sample_agent", "read", "Claude (finanças)", created.plus(30, ChronoUnit.DAYS), now.minus(3, ChronoUnit.HOURS)),
            )

            // Open Finance rows for the Itaú account: the Accounts API reports these without their Pix id.
            val unconfirmed = ArrayList<UnconfirmedEntry>()
            fun unc(direction: Direction, cents: Long, t: Instant, cp: Counterparty, description: String, confirmedBy: String? = null) {
                if (t.isAfter(now)) return
                unconfirmed += UnconfirmedEntry(
                    id = "unc_" + SampleRepository.randomId(12, random), accountId = itau.id,
                    externalId = SampleRepository.randomId(24, random).uppercase(), direction = direction, amountCents = cents,
                    occurredAt = t, counterparty = cp, description = description, source = Source.OPEN_FINANCE,
                    ingestedAt = minOf(now, t.plus(6, ChronoUnit.HOURS)),
                    confirmedBy = confirmedBy, confirmedAt = confirmedBy?.let { minOf(now, t.plus(1, ChronoUnit.DAYS)) },
                )
            }
            fun ofParty(doc: String, ispb: String, bank: String) = Counterparty(null, doc, ispb, bank, null)
            unc(Direction.OUT, 21490, today.minusDays(2).atTime(19, 20, 11).atZone(SAO_PAULO).toInstant(),
                ofParty("45678901000123", "00360305", "CAIXA ECONOMICA FEDERAL"), "Pix enviado")
            unc(Direction.IN, 35000, today.minusDays(5).atTime(11, 4, 52).atZone(SAO_PAULO).toInstant(),
                ofParty("98765432100", "18236120", "NU PAGAMENTOS - IP"), "Pix recebido")
            // The bank booked the condo payment just after midnight, a civil day later than the receipt says,
            // so automatic confirmation could not match it: a case for "Link to an entry".
            entries.firstOrNull { it.accountId == itau.id && it.amountCents == 92000L && it.direction == Direction.OUT }?.let { condoPaid ->
                val booked = Dates.civilDay(condoPaid.occurredAt).plusDays(1).atTime(0, 12, 40).atZone(SAO_PAULO).toInstant()
                unc(Direction.OUT, 92000, booked, ofParty("98765432000110", "00000000", "BCO DO BRASIL S.A."), "Pix enviado")
            }
            entries.filter { it.accountId == itau.id && it.direction == Direction.OUT && it.amountCents != 92000L }
                .firstOrNull { it.occurredAt.isBefore(now.minus(10, ChronoUnit.DAYS)) }?.let { e ->
                    unc(Direction.OUT, e.amountCents, e.occurredAt.plusSeconds(40), ofParty("12345678909", itau.ispb, "ITAÚ UNIBANCO S.A."),
                        "Pix enviado", confirmedBy = e.e2eId)
                }
            unconfirmed.sortByDescending { it.occurredAt }
            return SampleState(owner, accounts, entries, raw, ingested, tokens, unconfirmed)
        }
    }
}

/** What each connector would have stored as `raw` for an entry. */
private object SampleRaw {
    private fun reais(cents: Long) = "%d.%02d".format(cents / 100, cents % 100)

    fun of(e: PixEntry, account: Account): JsonElement = when (e.source) {
        Source.RECEIPT, Source.RECEIPT_OCR -> buildJsonObject {
            put("text", ReceiptText.render(e, account))
            if (e.source == Source.RECEIPT_OCR) put("ocr", true)
        }
        Source.OPEN_FINANCE -> buildJsonObject {
            put("transactionId", e.e2eId.takeLast(20).uppercase())
            put("completedAuthorisedPaymentType", "TRANSACAO_EFETIVADA")
            put("creditDebitType", if (e.direction == Direction.IN) "CREDITO" else "DEBITO")
            put("transactionName", if (e.direction == Direction.IN) "Pix recebido" else "Pix enviado")
            put("type", "PIX")
            put("transactionAmount", buildJsonObject { put("amount", reais(e.amountCents)); put("currency", "BRL") })
            put("transactionDateTime", DateTimeFormatter.ISO_INSTANT.format(e.occurredAt))
            e.counterparty?.document?.let { put("partieCnpjCpf", it.filter(Char::isDigit)) }
            put("partiePersonType", if ((e.counterparty?.document?.length ?: 0) > 14) "PESSOA_JURIDICA" else "PESSOA_NATURAL")
        }
        Source.BCB_PIX_WEBHOOK -> buildJsonObject {
            put("endToEndId", e.refundOf ?: e.e2eId)
            e.txid?.let { put("txid", it) }
            put("valor", reais(e.amountCents))
            put("horario", DateTimeFormatter.ISO_INSTANT.format(e.occurredAt))
            put("chave", "loja@drex.example")
            if (e.kind == Kind.REFUND) {
                put("devolucoes", JsonArray(listOf(buildJsonObject {
                    put("id", "DEV" + e.shortId.uppercase())
                    put("rtrId", e.e2eId)
                    put("valor", reais(e.amountCents))
                    put("status", "DEVOLVIDO")
                })))
            }
        }
        Source.API -> DrexJson.encodeToJsonElement(e).jsonObject.let { obj ->
            JsonObject(obj.filterKeys { it !in setOf("short_id", "account_id", "source", "ingested_at") })
        }
    }
}

/** Receipt text as a bank app shares it, and the small parser sample mode uses to read one back. */
object ReceiptText {
    data class Parsed(
        val e2eId: String,
        val amountCents: Long,
        val occurredAt: Instant,
        val direction: Direction,
        val counterparty: Counterparty?,
        val description: String?,
        /** A character misread by OCR was corrected in the id's timestamp digits. */
        val repaired: Boolean,
    )

    private val idRegex = Regex("[ED][0-9A-Z]{8}[0-9]{12}[A-Za-z0-9]{11}")

    /** The same shape, tolerating letters OCR commonly reads in place of digits within the timestamp. */
    private val looseIdRegex = Regex("[ED][0-9A-Z]{8}[0-9OoIlSB]{12}[A-Za-z0-9]{11}")
    private val digitFor = mapOf('O' to '0', 'o' to '0', 'I' to '1', 'l' to '1', 'S' to '5', 'B' to '8')
    private val amountRegex = Regex("R\\$\\s*([0-9.]+,[0-9]{2})")
    private val dateRegex = Regex("(\\d{2})/(\\d{2})/(\\d{4})(?:\\D{1,6}(\\d{2}):(\\d{2})(?::(\\d{2}))?)?")
    private val fieldRegex = Regex("^\\s*([\\p{L}/ ]+?)\\s*:\\s*(.+)$")
    private val outHeaders = setOf("destino", "para", "recebedor", "quem recebeu")
    private val inHeaders = setOf("origem", "de", "pagador", "quem pagou")

    fun parse(text: String, override: Direction?): Parsed? {
        // Recognized text may break the id across lines or insert spaces; look again without whitespace.
        val compact = text.filterNot(Char::isWhitespace)
        var id = (idRegex.find(text) ?: idRegex.find(compact))?.value
        var repaired = false
        if (id == null) {
            val loose = (looseIdRegex.find(text) ?: looseIdRegex.find(compact))?.value ?: return null
            id = loose.substring(0, 9) + loose.substring(9, 21).map { digitFor[it] ?: it }.joinToString("") + loose.substring(21)
            repaired = true
        }
        if (E2eParts.decode(id) == null) return null
        val amount = amountRegex.find(text)?.groupValues?.get(1)?.replace(".", "")?.replace(",", "")?.toLongOrNull() ?: return null
        val d = dateRegex.find(text)?.groupValues ?: return null
        val time = if (d[4].isNotEmpty()) LocalTime.of(d[4].toInt(), d[5].toInt(), d[6].toIntOrNull() ?: 0) else LocalTime.NOON
        val occurred = runCatching { LocalDate.of(d[3].toInt(), d[2].toInt(), d[1].toInt()).atTime(time).atZone(SAO_PAULO).toInstant() }
            .getOrNull() ?: return null
        val folded = SampleRepository.fold(text)
        val direction = override ?: if ("recebid" in folded) Direction.IN else Direction.OUT
        return Parsed(id, amount, occurred, direction, counterparty(text, direction), field(text.lines(), "descricao", "mensagem"), repaired)
    }

    /** The name/document/bank printed in the other party's section (Destino for money out, Origem for money in). */
    private fun counterparty(text: String, direction: Direction): Counterparty? {
        val lines = text.lines()
        val headers = if (direction == Direction.OUT) outHeaders else inHeaders
        val start = lines.indexOfFirst { SampleRepository.fold(it.trim().trimEnd(':')) in headers }
        if (start < 0) return null
        val section = lines.drop(start + 1).takeWhile {
            val h = SampleRepository.fold(it.trim().trimEnd(':'))
            h !in outHeaders && h !in inHeaders
        }
        val cp = Counterparty(
            name = field(section, "nome"),
            document = field(section, "cpf/cnpj", "cpf", "cnpj"),
            bankName = field(section, "instituicao", "banco"),
        )
        return cp.takeIf { it.name != null || it.document != null }
    }

    private fun field(lines: List<String>, vararg names: String): String? = lines.firstNotNullOfOrNull { line ->
        fieldRegex.find(line)?.let { m ->
            m.groupValues[2].trim().takeIf { SampleRepository.fold(m.groupValues[1].trim()) in names }
        }
    }

    fun render(e: PixEntry, account: Account): String = buildString {
        appendLine("Comprovante de transferência")
        appendLine(if (e.direction == Direction.IN) "Pix recebido" else "Pix enviado")
        appendLine("Valor: ${dev.drex.app.format.Money.brl(e.amountCents)}")
        appendLine("Data: ${Dates.dateTimeSeconds(e.occurredAt)}")
        appendLine(if (e.direction == Direction.IN) "Origem" else "Destino")
        e.counterparty?.name?.let { appendLine("Nome: $it") }
        e.counterparty?.document?.let { appendLine("CPF/CNPJ: $it") }
        e.counterparty?.bankName?.let { appendLine("Instituição: $it") }
        appendLine(if (e.direction == Direction.IN) "Destino" else "Origem")
        appendLine("Nome: FULANO DE TAL")
        appendLine("Instituição: ${account.bankName}")
        e.description?.let { appendLine("Descrição: $it") }
        appendLine("ID da transação: ${e.e2eId}")
    }
}

/** The four export formats for sample data, in the shapes the contract gives for `GET /v1/export`. */
private object SampleExport {
    class Snapshot(
        val owner: Owner,
        val accounts: List<Account>,
        val entries: List<PixEntry>,
        val unconfirmed: List<UnconfirmedEntry>,
        val allUnconfirmed: List<UnconfirmedEntry>,
        val raw: Map<String, JsonElement>?,
    )

    fun write(target: File, format: ExportFormat, snapshot: Snapshot, now: Instant) {
        val owner = snapshot.owner
        val accounts = snapshot.accounts
        val entries = snapshot.entries
        val raw = snapshot.raw
        val byId = accounts.associateBy { it.id }
        fun entryJson(e: PixEntry, withAccount: Boolean): JsonObject {
            val base = DrexJson.encodeToJsonElement(e).jsonObject.toMutableMap()
            if (withAccount) byId[e.accountId]?.let { base["account"] = DrexJson.encodeToJsonElement(it.ref()) }
            raw?.get(SampleRepository.key(e))?.let { base["raw"] = it }
            return JsonObject(base)
        }
        when (format) {
            ExportFormat.JSONL -> target.bufferedWriter().use { w ->
                entries.forEach { w.write(entryJson(it, true).toString()); w.write("\n") }
            }
            ExportFormat.JSON -> target.writeText(
                buildJsonObject {
                    put("owner", DrexJson.encodeToJsonElement(owner))
                    put("accounts", JsonArray(accounts.map { DrexJson.encodeToJsonElement(it) }))
                    put("pix", JsonArray(entries.map { entryJson(it, false) }))
                    put("unconfirmed", JsonArray(snapshot.unconfirmed.map { DrexJson.encodeToJsonElement(it) }))
                    put("exported_at", DateTimeFormatter.ISO_INSTANT.format(now))
                }.toString(),
            )
            ExportFormat.CSV -> target.bufferedWriter().use { w ->
                w.write(CSV_COLUMNS.joinToString(","))
                w.write("\n")
                for (e in entries) {
                    val a = byId[e.accountId]
                    val cp = e.counterparty
                    val row = listOf(
                        e.e2eId, e.shortId, DateTimeFormatter.ISO_INSTANT.format(e.occurredAt), e.direction.wire, e.kind.wire,
                        e.amountCents.toString(), "%d.%02d".format(e.amountCents / 100, e.amountCents % 100),
                        e.accountId, a?.label, a?.ispb, a?.bankName, cp?.name, cp?.document, cp?.ispb, cp?.bankName, cp?.key,
                        e.txid, e.description, e.refundOf, e.source.wire,
                    )
                    w.write(row.joinToString(",") { csv(it) })
                    w.write("\n")
                }
            }
            ExportFormat.SQLITE -> {
                val db = SQLiteDatabase.openOrCreateDatabase(target, null)
                try {
                    db.beginTransaction()
                    db.execSQL("CREATE TABLE owners (id TEXT PRIMARY KEY, document TEXT, document_type TEXT, name TEXT, created_at TEXT)")
                    db.execSQL(
                        "CREATE TABLE accounts (id TEXT PRIMARY KEY, owner_id TEXT, ispb TEXT, bank_name TEXT, branch TEXT, number TEXT, " +
                            "label TEXT, holder_document TEXT, connector TEXT, created_at TEXT, disconnected_at TEXT)",
                    )
                    db.execSQL(
                        "CREATE TABLE pix (e2e_id TEXT, account_id TEXT, short_id TEXT, direction TEXT, kind TEXT, amount_cents INTEGER, " +
                            "occurred_at TEXT, counterparty_name TEXT, counterparty_document TEXT, counterparty_ispb TEXT, " +
                            "counterparty_bank_name TEXT, counterparty_key TEXT, txid TEXT, description TEXT, refund_of TEXT, " +
                            "source TEXT, ingested_at TEXT, raw TEXT, PRIMARY KEY (e2e_id, account_id))",
                    )
                    db.execSQL(
                        "CREATE TABLE unconfirmed (id TEXT PRIMARY KEY, account_id TEXT, external_id TEXT, direction TEXT, " +
                            "amount_cents INTEGER, occurred_at TEXT, counterparty_name TEXT, counterparty_document TEXT, " +
                            "counterparty_ispb TEXT, counterparty_bank_name TEXT, counterparty_key TEXT, description TEXT, source TEXT, " +
                            "ingested_at TEXT, confirmed_by TEXT, confirmed_at TEXT, UNIQUE (account_id, external_id))",
                    )
                    db.execSQL(
                        "INSERT INTO owners VALUES (?,?,?,?,?)",
                        arrayOf(owner.id, owner.document, owner.documentType, owner.name, iso(owner.createdAt)),
                    )
                    for (a in accounts) {
                        db.execSQL(
                            "INSERT INTO accounts VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                            arrayOf(a.id, owner.id, a.ispb, a.bankName, a.branch, a.number, a.label, a.holderDocument, a.connector.wire,
                                iso(a.createdAt), a.disconnectedAt?.let(::iso)),
                        )
                    }
                    for (e in entries) {
                        val cp = e.counterparty
                        db.execSQL(
                            "INSERT INTO pix VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                            arrayOf<Any?>(e.e2eId, e.accountId, e.shortId, e.direction.wire, e.kind.wire, e.amountCents, iso(e.occurredAt),
                                cp?.name, cp?.document, cp?.ispb, cp?.bankName, cp?.key, e.txid, e.description, e.refundOf,
                                e.source.wire, e.ingestedAt?.let(::iso), raw?.get(SampleRepository.key(e))?.toString()),
                        )
                    }
                    for (u in snapshot.allUnconfirmed) {
                        val cp = u.counterparty
                        db.execSQL(
                            "INSERT INTO unconfirmed VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                            arrayOf<Any?>(u.id, u.accountId, u.externalId, u.direction.wire, u.amountCents, iso(u.occurredAt),
                                cp?.name, cp?.document, cp?.ispb, cp?.bankName, cp?.key, u.description, u.source.wire,
                                u.ingestedAt?.let(::iso), u.confirmedBy, u.confirmedAt?.let(::iso)),
                        )
                    }
                    db.setTransactionSuccessful()
                } finally {
                    db.endTransaction()
                    db.close()
                }
                File(target.path + "-journal").delete()
            }
        }
    }

    private fun iso(i: Instant) = DateTimeFormatter.ISO_INSTANT.format(i)

    private fun csv(value: String?): String {
        var v = value ?: return ""
        // A cell a spreadsheet would run as a formula (a payer's message can be anything) is defused with a quote.
        if (v.isNotEmpty() && v[0] in "=+-@\t\r") v = "'$v"
        return if (v.any { it == ',' || it == '"' || it == '\n' || it == '\r' }) "\"" + v.replace("\"", "\"\"") + "\"" else v
    }

    val CSV_COLUMNS = listOf(
        "e2e_id", "short_id", "occurred_at", "direction", "kind", "amount_cents", "amount", "account_id", "account_label",
        "account_ispb", "account_bank_name", "counterparty_name", "counterparty_document", "counterparty_ispb",
        "counterparty_bank_name", "counterparty_key", "txid", "description", "refund_of", "source",
    )
}

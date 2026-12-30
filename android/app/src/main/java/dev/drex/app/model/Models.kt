package dev.drex.app.model

import kotlinx.serialization.KSerializer
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.SerializationException
import kotlinx.serialization.descriptors.PrimitiveKind
import kotlinx.serialization.descriptors.PrimitiveSerialDescriptor
import kotlinx.serialization.descriptors.SerialDescriptor
import kotlinx.serialization.encoding.Decoder
import kotlinx.serialization.encoding.Encoder
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.decodeFromJsonElement
import java.time.DateTimeException
import java.time.Instant
import java.time.OffsetDateTime
import java.time.format.DateTimeFormatter

/** One JSON configuration for the whole app: decoding tolerates fields added later, requests omit nulls. */
val DrexJson = Json {
    ignoreUnknownKeys = true
    explicitNulls = false
    encodeDefaults = false
}

/** RFC 3339 timestamps. Accepts `Z` or a numeric offset; always written back in UTC with `Z`. */
object InstantSerializer : KSerializer<Instant> {
    override val descriptor: SerialDescriptor = PrimitiveSerialDescriptor("Rfc3339Instant", PrimitiveKind.STRING)
    override fun deserialize(decoder: Decoder): Instant = parseRfc3339(decoder.decodeString())
    override fun serialize(encoder: Encoder, value: Instant) = encoder.encodeString(DateTimeFormatter.ISO_INSTANT.format(value))
}

fun parseRfc3339(value: String): Instant = try {
    OffsetDateTime.parse(value, DateTimeFormatter.ISO_OFFSET_DATE_TIME).toInstant()
} catch (e: DateTimeException) {
    // Serializers report bad input as SerializationException so callers map it to invalid_response.
    throw SerializationException("Invalid RFC 3339 timestamp", e)
}

@Serializable
enum class Direction {
    @SerialName("in") IN,
    @SerialName("out") OUT;

    val wire: String get() = if (this == IN) "in" else "out"
}

@Serializable
enum class Kind {
    @SerialName("pix") PIX,
    @SerialName("refund") REFUND;

    val wire: String get() = if (this == PIX) "pix" else "refund"
}

/** How the owner intends to feed an account. Informational: every ingest endpoint works for every account. */
@Serializable
enum class Connector(val wire: String) {
    @SerialName("api") API("api"),
    @SerialName("bcb_pix_webhook") BCB_PIX_WEBHOOK("bcb_pix_webhook"),
    @SerialName("open_finance") OPEN_FINANCE("open_finance"),
    @SerialName("receipt") RECEIPT("receipt"),
}

/** The endpoint that created an entry; `receipt_ocr` when the receipt text was read from an image. */
@Serializable
enum class Source(val wire: String) {
    @SerialName("api") API("api"),
    @SerialName("bcb_pix_webhook") BCB_PIX_WEBHOOK("bcb_pix_webhook"),
    @SerialName("open_finance") OPEN_FINANCE("open_finance"),
    @SerialName("receipt") RECEIPT("receipt"),
    @SerialName("receipt_ocr") RECEIPT_OCR("receipt_ocr"),
}

@Serializable
data class Owner(
    val id: String,
    val document: String,
    @SerialName("document_type") val documentType: String,
    val name: String,
    @SerialName("created_at") @Serializable(InstantSerializer::class) val createdAt: Instant,
)

@Serializable
data class Account(
    val id: String,
    val ispb: String,
    @SerialName("bank_name") val bankName: String? = null,
    val branch: String? = null,
    val number: String? = null,
    val label: String? = null,
    @SerialName("holder_document") val holderDocument: String,
    val connector: Connector,
    @SerialName("created_at") @Serializable(InstantSerializer::class) val createdAt: Instant,
    @SerialName("disconnected_at") @Serializable(InstantSerializer::class) val disconnectedAt: Instant? = null,
    @SerialName("last_ingest_at") @Serializable(InstantSerializer::class) val lastIngestAt: Instant? = null,
    @SerialName("pix_count") val pixCount: Long = 0,
    @SerialName("unconfirmed_count") val unconfirmedCount: Long = 0,
) {
    val isConnected: Boolean get() = disconnectedAt == null
    fun ref() = AccountRef(id, ispb, bankName, branch, number, label)
}

/**
 * The account as nested in `GET /v1/pix/{id}` entries and export lines. The contract lists
 * `id,ispb,bank_name,branch,number,label` for exports and just "account" for the detail view,
 * so everything but `id` is optional and any extra Account fields are ignored.
 */
@Serializable
data class AccountRef(
    val id: String,
    val ispb: String? = null,
    @SerialName("bank_name") val bankName: String? = null,
    val branch: String? = null,
    val number: String? = null,
    val label: String? = null,
)

@Serializable
data class Counterparty(
    val name: String? = null,
    val document: String? = null,
    val ispb: String? = null,
    @SerialName("bank_name") val bankName: String? = null,
    val key: String? = null,
)

@Serializable
data class PixEntry(
    @SerialName("e2e_id") val e2eId: String,
    @SerialName("short_id") val shortId: String,
    @SerialName("account_id") val accountId: String,
    val direction: Direction,
    val kind: Kind,
    @SerialName("amount_cents") val amountCents: Long,
    @SerialName("occurred_at") @Serializable(InstantSerializer::class) val occurredAt: Instant,
    val counterparty: Counterparty? = null,
    val txid: String? = null,
    val description: String? = null,
    @SerialName("refund_of") val refundOf: String? = null,
    val source: Source,
    /** Absent on the `entry` of an ingest dry run: nothing was written yet. */
    @SerialName("ingested_at") @Serializable(InstantSerializer::class) val ingestedAt: Instant? = null,
)

/** One element of `GET /v1/pix/{id}`: a PixEntry plus `raw` and `account`, flattened in one object. */
data class PixDetail(
    val entry: PixEntry,
    val raw: JsonElement?,
    val account: AccountRef?,
    /** The unconfirmed record this entry confirmed: what Open Finance knew about the same Pix, read through the link. */
    val linkedUnconfirmed: UnconfirmedEntry? = null,
) {
    companion object {
        fun fromJson(obj: JsonObject): PixDetail = PixDetail(
            entry = DrexJson.decodeFromJsonElement(PixEntry.serializer(), obj),
            raw = obj["raw"]?.takeUnless { it is JsonNull },
            account = obj["account"]?.takeUnless { it is JsonNull }?.let { DrexJson.decodeFromJsonElement<AccountRef>(it) },
            linkedUnconfirmed = obj["linked_unconfirmed"]?.takeUnless { it is JsonNull }
                ?.let { DrexJson.decodeFromJsonElement(UnconfirmedEntry.serializer(), it) },
        )
    }
}

@Serializable
data class PixPage(
    val items: List<PixEntry>,
    @SerialName("next_cursor") val nextCursor: String? = null,
)

@Serializable
data class PixDetailEnvelope(val entries: List<JsonObject>) {
    fun details(): List<PixDetail> = entries.map(PixDetail::fromJson)
}

@Serializable
data class Bank(
    val ispb: String,
    val name: String,
    @SerialName("short_name") val shortName: String? = null,
) {
    val displayName: String get() = shortName ?: name
}

@Serializable
data class BankList(val items: List<Bank>)

@Serializable
data class AccountList(val items: List<Account>)

@Serializable
data class SummaryGroup(
    val key: String,
    @SerialName("in_cents") val inCents: Long,
    @SerialName("out_cents") val outCents: Long,
    val count: Long,
)

@Serializable
data class SummaryTotal(
    @SerialName("in_cents") val inCents: Long,
    @SerialName("out_cents") val outCents: Long,
    val count: Long,
) {
    val netCents: Long get() = inCents - outCents
}

@Serializable
data class Summary(val groups: List<SummaryGroup>, val total: SummaryTotal)

@Serializable
enum class IngestStatus {
    @SerialName("created") CREATED,
    @SerialName("duplicate") DUPLICATE,
    @SerialName("merged") MERGED,
    @SerialName("unconfirmed") UNCONFIRMED,
    @SerialName("rejected") REJECTED,
}

@Serializable
data class IngestItemResult(
    @SerialName("e2e_id") val e2eId: String? = null,
    val status: IngestStatus,
    val reason: String? = null,
    /** For `invalid_item`: which field was missing, mistyped or unknown. */
    val message: String? = null,
    /** The Unconfirmed entry id when `status` is `unconfirmed`. */
    val id: String? = null,
    /** Present when automatic confirmation linked an unconfirmed item at once. */
    @SerialName("confirmed_by") val confirmedBy: String? = null,
    /** The entry written, or that would be written on a dry run. */
    val entry: PixEntry? = null,
    /** The server corrected an obvious misread character in the id; the id deserves a second look. */
    val repaired: Boolean = false,
    /** The Unconfirmed entry this new history entry confirmed (or would confirm, on a dry run). */
    val confirms: String? = null,
)

@Serializable
data class IngestResponse(
    val results: List<IngestItemResult>,
    val created: Int,
    val duplicate: Int,
    val merged: Int,
    val unconfirmed: Int = 0,
    val rejected: Int,
)

/**
 * A Pix movement reported by a source that cannot supply its `endToEndId` (Open Finance Accounts API).
 * Not part of the history: a to-do until a receipt or webhook for the same movement confirms it.
 */
@Serializable
data class UnconfirmedEntry(
    val id: String,
    @SerialName("account_id") val accountId: String,
    @SerialName("external_id") val externalId: String,
    val direction: Direction,
    @SerialName("amount_cents") val amountCents: Long,
    @SerialName("occurred_at") @Serializable(InstantSerializer::class) val occurredAt: Instant,
    val counterparty: Counterparty? = null,
    val description: String? = null,
    val source: Source,
    @SerialName("ingested_at") @Serializable(InstantSerializer::class) val ingestedAt: Instant? = null,
    @SerialName("confirmed_by") val confirmedBy: String? = null,
    @SerialName("confirmed_at") @Serializable(InstantSerializer::class) val confirmedAt: Instant? = null,
) {
    val isOpen: Boolean get() = confirmedBy == null
}

@Serializable
data class UnconfirmedPage(
    val items: List<UnconfirmedEntry>,
    @SerialName("next_cursor") val nextCursor: String? = null,
)

enum class UnconfirmedState(val wire: String) { OPEN("open"), CONFIRMED("confirmed"), ALL("all") }

@Serializable
data class ConfirmRequest(@SerialName("e2e_id") val e2eId: String)

@Serializable
data class TokenInfo(
    val id: String,
    val scope: String,
    val label: String? = null,
    @SerialName("created_at") @Serializable(InstantSerializer::class) val createdAt: Instant,
    @SerialName("last_used_at") @Serializable(InstantSerializer::class) val lastUsedAt: Instant? = null,
)

@Serializable
data class TokenList(val items: List<TokenInfo>)

@Serializable
data class CreatedToken(
    val id: String,
    val scope: String,
    val label: String? = null,
    val token: String,
    @SerialName("created_at") @Serializable(InstantSerializer::class) val createdAt: Instant,
)

@Serializable
data class CreatedOwner(val owner: Owner, val token: String)

@Serializable
data class CreatedAccount(
    val account: Account,
    @SerialName("ingest_token") val ingestToken: String,
    @SerialName("webhook_url") val webhookUrl: String,
)

@Serializable
data class IngestCredentials(
    @SerialName("ingest_token") val ingestToken: String,
    @SerialName("webhook_url") val webhookUrl: String,
)

@Serializable
data class Health(val ok: Boolean, val version: String? = null)

@Serializable
data class ErrorBody(
    val code: String,
    val message: String,
    val details: JsonObject? = null,
)

@Serializable
data class ErrorEnvelope(val error: ErrorBody)

// Request bodies. Nulls are omitted on the wire (explicitNulls = false) because the server rejects unknown
// fields and the optional ones are simply absent.

@Serializable
data class CreateOwnerRequest(val document: String, val name: String)

@Serializable
data class CreateTokenRequest(val scope: String, val label: String)

@Serializable
data class CreateAccountRequest(
    val ispb: String,
    val branch: String? = null,
    val number: String? = null,
    val label: String? = null,
    @SerialName("holder_document") val holderDocument: String,
    val connector: Connector? = null,
)

@Serializable
data class ReceiptTextRequest(val text: String, val direction: Direction? = null, val ocr: Boolean? = null)

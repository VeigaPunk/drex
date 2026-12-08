package dev.drex.app.data

import dev.drex.app.model.Account
import dev.drex.app.model.Bank
import dev.drex.app.model.CreateAccountRequest
import dev.drex.app.model.CreatedAccount
import dev.drex.app.model.CreatedToken
import dev.drex.app.model.Direction
import dev.drex.app.model.ExportFormat
import dev.drex.app.model.GroupBy
import dev.drex.app.model.IngestCredentials
import dev.drex.app.model.IngestResponse
import dev.drex.app.model.Owner
import dev.drex.app.model.PixDetail
import dev.drex.app.model.PixFilter
import dev.drex.app.model.PixPage
import dev.drex.app.model.Summary
import dev.drex.app.model.TokenInfo
import dev.drex.app.model.UnconfirmedEntry
import dev.drex.app.model.UnconfirmedPage
import dev.drex.app.model.UnconfirmedState
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import java.io.File

/** Everything the app reads and writes, in contract terms. Implemented by the network client and the sample data. */
interface PixRepository {
    /** True for the in-app sample repository; the UI badges every screen. */
    val isSample: Boolean

    /** The server base URL agents and webhooks should use (no trailing slash). */
    val baseUrl: String

    suspend fun owner(): Owner
    suspend fun deleteOwner()

    suspend fun accounts(): List<Account>
    suspend fun createAccount(request: CreateAccountRequest): CreatedAccount
    suspend fun rotateToken(accountId: String): IngestCredentials
    /** Revokes the ingest token; history stays. With [purge] the account and all its entries are erased. */
    suspend fun disconnectAccount(accountId: String, purge: Boolean)

    suspend fun banks(q: String): List<Bank>

    suspend fun pix(filter: PixFilter, cursor: String?, limit: Int = 50): PixPage

    /**
     * Removes one entry a faulty source wrote, so the right one can be added again. Not an edit: the entry is
     * gone, and an unconfirmed movement it had confirmed becomes open again.
     */
    suspend fun removeEntry(e2eId: String, accountId: String)

    /** One `e2e_id` (full or a suffix of 6+ chars) → one entry, or two for an own-account transfer. */
    suspend fun pixDetail(id: String): List<PixDetail>
    suspend fun summary(filter: PixFilter, groupBy: GroupBy): Summary

    /** Writes the whole filtered history to [target]. */
    suspend fun export(filter: PixFilter, format: ExportFormat, includeRaw: Boolean, target: File)

    suspend fun tokens(): List<TokenInfo>
    suspend fun createReadToken(label: String): CreatedToken
    suspend fun revokeToken(id: String)

    /** Movements known without their Pix id (`GET /v1/unconfirmed`), newest first. */
    suspend fun unconfirmed(state: UnconfirmedState, accountId: String?, cursor: String?, limit: Int = 50): UnconfirmedPage

    /** Links an unconfirmed movement to the history entry [e2eId]; `409 conflict` when they do not match. */
    suspend fun confirmUnconfirmed(id: String, e2eId: String): UnconfirmedEntry

    /** Undoes a link, automatic or manual; the movement is open again. `409 conflict` when it is not linked. */
    suspend fun unlinkUnconfirmed(id: String): UnconfirmedEntry

    /** `POST /v1/ingest/receipt`; with [dryRun] the server parses and validates without storing. */
    suspend fun ingestReceipt(accountId: String, receipt: Receipt, direction: Direction?, dryRun: Boolean): IngestResponse
}

/**
 * A shared receipt as sent to the server, always as text: shared text, a PDF's text layer read on the device,
 * or text recognized on the device from an image or a rendered PDF page. The server never receives a file.
 * [ocr] marks recognized text, so the entry is stored with `source = receipt_ocr`.
 */
data class Receipt(val text: String, val ocr: Boolean)

/** A contract error envelope, or a transport failure mapped to one (`network_error`, `http_<status>`). */
class ApiException(
    val status: Int,
    val code: String,
    override val message: String,
    val details: JsonObject? = null,
) : Exception(message) {
    /** `details.reason`, when the server names one (e.g. `direction_unknown` on `unparseable_receipt`). */
    val reason: String? get() = (details?.get("reason") as? JsonPrimitive)?.takeIf { it.isString }?.content

    /** The receipt was read, but it does not show which side is the owner: ask for the direction and send it again. */
    val needsDirection: Boolean get() = code == UNPARSEABLE_RECEIPT && reason == DIRECTION_UNKNOWN

    companion object {
        const val NETWORK = "network_error"
        /** Owner creation refused (401/403): the server wants its admin token as the bearer. Local code. */
        const val ADMIN_TOKEN_REQUIRED = "admin_token_required"
        const val UNPARSEABLE_RECEIPT = "unparseable_receipt"
        const val DIRECTION_UNKNOWN = "direction_unknown"
    }
}

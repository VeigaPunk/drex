package dev.drex.app.data

import dev.drex.app.model.Account
import dev.drex.app.model.AccountList
import dev.drex.app.model.Bank
import dev.drex.app.model.BankList
import dev.drex.app.model.CreateAccountRequest
import dev.drex.app.model.CreateOwnerRequest
import dev.drex.app.model.CreateTokenRequest
import dev.drex.app.model.CreatedAccount
import dev.drex.app.model.CreatedOwner
import dev.drex.app.model.CreatedToken
import dev.drex.app.model.Direction
import dev.drex.app.model.ErrorEnvelope
import dev.drex.app.model.ExportFormat
import dev.drex.app.model.GroupBy
import dev.drex.app.model.IngestCredentials
import dev.drex.app.model.IngestResponse
import dev.drex.app.model.Owner
import dev.drex.app.model.PixDetail
import dev.drex.app.model.PixDetailEnvelope
import dev.drex.app.model.PixFilter
import dev.drex.app.model.PixPage
import dev.drex.app.model.DrexJson
import dev.drex.app.model.ReceiptTextRequest
import dev.drex.app.model.Summary
import dev.drex.app.model.TokenInfo
import dev.drex.app.model.TokenList
import dev.drex.app.model.ConfirmRequest
import dev.drex.app.model.UnconfirmedEntry
import dev.drex.app.model.UnconfirmedPage
import dev.drex.app.model.UnconfirmedState
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.serialization.KSerializer
import kotlinx.serialization.SerializationException
import okhttp3.Call
import okhttp3.Callback
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import java.io.File
import java.io.IOException
import java.time.DateTimeException
import java.util.concurrent.TimeUnit
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

/** The DREX HTTP API, authenticated with the owner token. Tokens never reach a log. */
class NetworkRepository(
    override val baseUrl: String,
    private val token: String,
    private val client: OkHttpClient = sharedClient,
) : PixRepository {
    override val isSample = false

    override suspend fun owner(): Owner = get(url("v1/owner"), Owner.serializer())

    override suspend fun deleteOwner() {
        send(request(url("v1/owner")).delete().build())
    }

    override suspend fun accounts(): List<Account> = get(url("v1/accounts"), AccountList.serializer()).items

    override suspend fun createAccount(request: CreateAccountRequest): CreatedAccount =
        post(url("v1/accounts"), json(CreateAccountRequest.serializer(), request), CreatedAccount.serializer())

    override suspend fun rotateToken(accountId: String): IngestCredentials =
        post(url("v1/accounts/$accountId/rotate-token"), EMPTY_JSON, IngestCredentials.serializer())

    override suspend fun disconnectAccount(accountId: String, purge: Boolean) {
        send(request(url("v1/accounts/$accountId", if (purge) listOf("purge" to "1") else emptyList())).delete().build())
    }

    override suspend fun banks(q: String): List<Bank> =
        get(url("v1/banks", listOf("q" to q.trim()).filter { it.second.isNotEmpty() }), BankList.serializer()).items

    override suspend fun pix(filter: PixFilter, cursor: String?, limit: Int): PixPage {
        val params = filter.toQuery() + listOfNotNull("limit" to limit.toString(), cursor?.let { "cursor" to it })
        return get(url("v1/pix", params), PixPage.serializer())
    }

    override suspend fun pixDetail(id: String): List<PixDetail> {
        // `.details()` runs after `get()` decoded the envelope, so it needs its own invalid_response mapping.
        val details = try {
            get(url("v1/pix/$id"), PixDetailEnvelope.serializer()).details()
        } catch (e: SerializationException) {
            throw invalidResponse(200)
        } catch (e: IllegalArgumentException) {
            throw invalidResponse(200)
        } catch (e: IllegalStateException) {
            throw invalidResponse(200)
        } catch (e: DateTimeException) {
            throw invalidResponse(200)
        }
        if (details.isEmpty()) throw invalidResponse(200)
        return details
    }

    override suspend fun summary(filter: PixFilter, groupBy: GroupBy): Summary =
        get(url("v1/summary", filter.toQuery() + ("group_by" to groupBy.wire)), Summary.serializer())

    override suspend fun export(filter: PixFilter, format: ExportFormat, includeRaw: Boolean, target: File) {
        val params = filter.toQuery() + ("format" to format.wire) + ("include_raw" to if (includeRaw) "1" else "0")
        execute(request(url("v1/export", params)).get().build()).use { response ->
            withContext(Dispatchers.IO) {
                target.parentFile?.mkdirs()
                val partial = File(target.path + ".part")
                partial.outputStream().use { out -> response.body.byteStream().copyTo(out) }
                if (!partial.renameTo(target)) throw IOException("could not write ${target.name}")
            }
        }
    }

    override suspend fun tokens(): List<TokenInfo> = get(url("v1/tokens"), TokenList.serializer()).items

    override suspend fun createReadToken(label: String): CreatedToken =
        post(url("v1/tokens"), json(CreateTokenRequest.serializer(), CreateTokenRequest("read", label)), CreatedToken.serializer())

    override suspend fun revokeToken(id: String) {
        send(request(url("v1/tokens/$id")).delete().build())
    }

    override suspend fun unconfirmed(state: UnconfirmedState, accountId: String?, cursor: String?, limit: Int): UnconfirmedPage {
        val params = listOfNotNull(
            "state" to state.wire, accountId?.let { "account_id" to it }, "limit" to limit.toString(), cursor?.let { "cursor" to it },
        )
        return get(url("v1/unconfirmed", params), UnconfirmedPage.serializer())
    }

    override suspend fun confirmUnconfirmed(id: String, e2eId: String): UnconfirmedEntry =
        post(url("v1/unconfirmed/$id/confirm"), json(ConfirmRequest.serializer(), ConfirmRequest(e2eId)), UnconfirmedEntry.serializer())

    override suspend fun unlinkUnconfirmed(id: String): UnconfirmedEntry =
        decode(request(url("v1/unconfirmed/$id/confirm")).delete().build(), UnconfirmedEntry.serializer(), client)

    override suspend fun removeEntry(e2eId: String, accountId: String) {
        send(request(url("v1/pix/$e2eId", listOf("account_id" to accountId))).delete().build())
    }

    override suspend fun ingestReceipt(accountId: String, receipt: Receipt, direction: Direction?, dryRun: Boolean): IngestResponse {
        val params = listOfNotNull("account_id" to accountId, if (dryRun) "dry_run" to "1" else null)
        val body = json(ReceiptTextRequest.serializer(), ReceiptTextRequest(receipt.text, direction, receipt.ocr.takeIf { it }))
        return post(url("v1/ingest/receipt", params), body, IngestResponse.serializer())
    }

    private fun url(path: String, params: List<Pair<String, String>> = emptyList()): HttpUrl =
        Companion.url(baseUrl, path, params)

    private fun request(url: HttpUrl): Request.Builder =
        Request.Builder().url(url).header("Authorization", "Bearer $token").header("Accept", "application/json")

    private suspend fun <T> get(url: HttpUrl, serializer: KSerializer<T>): T =
        decode(request(url).get().build(), serializer, client)

    private suspend fun <T> post(url: HttpUrl, body: RequestBody, serializer: KSerializer<T>): T =
        decode(request(url).post(body).build(), serializer, client)

    private suspend fun send(request: Request) {
        execute(request).close()
    }

    private suspend fun execute(request: Request): Response = Companion.execute(client, request)

    companion object {
        private val JSON = "application/json; charset=utf-8".toMediaType()
        private val EMPTY_JSON = "{}".toRequestBody(JSON)

        val sharedClient: OkHttpClient by lazy {
            OkHttpClient.Builder()
                .connectTimeout(15, TimeUnit.SECONDS)
                .readTimeout(60, TimeUnit.SECONDS)
                .build()
        }

        /**
         * Trims and validates a server address typed by a person. Release builds accept only `https`;
         * debug builds also take `http` (emulator `10.0.2.2`, LAN testing). Returns null when unusable.
         */
        fun normalizeBaseUrl(input: String, allowCleartext: Boolean): String? {
            var s = input.trim().trimEnd('/')
            if (s.isEmpty()) return null
            if ("://" !in s) s = (if (allowCleartext && looksLocal(s)) "http://" else "https://") + s
            val parsed = s.toHttpUrlOrNull() ?: return null
            if (parsed.scheme == "http" && !allowCleartext) return null
            if (parsed.query != null || parsed.fragment != null) return null
            return parsed.toString().trimEnd('/')
        }

        private fun looksLocal(host: String): Boolean {
            val h = host.substringBefore('/').substringBefore(':')
            return h == "localhost" || h == "10.0.2.2" || h.startsWith("192.168.") || h.startsWith("10.") || h.endsWith(".local")
        }

        /**
         * `POST /v1/owners`: creates the owner and returns its owner token. A refused request (401/403) means the
         * server wants its admin token, which this call never stores.
         */
        suspend fun createOwner(baseUrl: String, document: String, name: String, adminToken: String?): CreatedOwner =
            try {
                decode(createOwnerRequest(baseUrl, document, name, adminToken), CreatedOwner.serializer(), sharedClient)
            } catch (e: ApiException) {
                throw ownerCreationError(e)
            }

        /** The admin token, when given, is the bearer of this one request; without it no Authorization header is sent. */
        fun createOwnerRequest(baseUrl: String, document: String, name: String, adminToken: String?): Request {
            val builder = Request.Builder()
                .url(url(baseUrl, "v1/owners", emptyList()))
                .header("Accept", "application/json")
                .post(DrexJson.encodeToString(CreateOwnerRequest.serializer(), CreateOwnerRequest(document, name)).toRequestBody(JSON))
            adminToken?.trim()?.takeIf { it.isNotEmpty() }?.let { builder.header("Authorization", "Bearer $it") }
            return builder.build()
        }

        fun ownerCreationError(e: ApiException): ApiException =
            if (e.status == 401 || e.status == 403) ApiException(e.status, ApiException.ADMIN_TOKEN_REQUIRED, e.message, e.details) else e

        private fun url(baseUrl: String, path: String, params: List<Pair<String, String>>): HttpUrl {
            val b = "$baseUrl/$path".toHttpUrlOrNull()?.newBuilder()
                ?: throw ApiException(0, "invalid_request", "Invalid server address")
            params.forEach { (k, v) -> b.addQueryParameter(k, v) }
            return b.build()
        }

        private fun <T> json(serializer: KSerializer<T>, value: T): RequestBody =
            DrexJson.encodeToString(serializer, value).toRequestBody(JSON)

        private fun invalidResponse(status: Int): ApiException =
            ApiException(status, "invalid_response", "Unexpected response from the server", null)

        private suspend fun <T> decode(request: Request, serializer: KSerializer<T>, client: OkHttpClient): T =
            execute(client, request).use { response ->
                val text = withContext(Dispatchers.IO) { response.body.string() }
                try {
                    DrexJson.decodeFromString(serializer, text)
                } catch (e: SerializationException) {
                    throw invalidResponse(response.code)
                } catch (e: IllegalArgumentException) {
                    throw invalidResponse(response.code)
                } catch (e: DateTimeException) {
                    throw invalidResponse(response.code)
                }
            }

        /** Runs the call; a non-2xx response becomes an [ApiException] from the error envelope. */
        private suspend fun execute(client: OkHttpClient, request: Request): Response {
            val response = try {
                client.newCall(request).await()
            } catch (e: IOException) {
                throw ApiException(0, ApiException.NETWORK, e.message ?: e.javaClass.simpleName)
            }
            if (response.isSuccessful) return response
            val body = response.use { withContext(Dispatchers.IO) { runCatching { it.body.string() }.getOrDefault("") } }
            throw errorFrom(response.code, body)
        }

        fun errorFrom(status: Int, body: String): ApiException {
            val envelope = runCatching { DrexJson.decodeFromString(ErrorEnvelope.serializer(), body) }.getOrNull()
            return if (envelope != null) {
                ApiException(status, envelope.error.code, envelope.error.message, envelope.error.details)
            } else {
                ApiException(status, "http_$status", "HTTP $status")
            }
        }

        private suspend fun Call.await(): Response = suspendCancellableCoroutine { cont ->
            cont.invokeOnCancellation { cancel() }
            enqueue(object : Callback {
                override fun onResponse(call: Call, response: Response) = cont.resume(response) { _, r, _ -> r.close() }
                override fun onFailure(call: Call, e: IOException) {
                    if (!cont.isCancelled) cont.resumeWithException(e)
                }
            })
        }
    }
}

/** `GET /v1/owner` with a candidate token, to check it before it is stored. */
suspend fun verifyOwnerToken(baseUrl: String, token: String): Owner = NetworkRepository(baseUrl, token).owner()

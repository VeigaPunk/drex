package dev.drex.app

import dev.drex.app.data.ApiException
import dev.drex.app.data.NetworkRepository
import dev.drex.app.model.Account
import dev.drex.app.model.BankList
import dev.drex.app.model.Connector
import dev.drex.app.model.CreateAccountRequest
import dev.drex.app.model.CreatedAccount
import dev.drex.app.model.CreatedOwner
import dev.drex.app.model.CreatedToken
import dev.drex.app.model.Direction
import dev.drex.app.model.ErrorEnvelope
import dev.drex.app.model.Health
import dev.drex.app.model.IngestCredentials
import dev.drex.app.model.IngestResponse
import dev.drex.app.model.IngestStatus
import dev.drex.app.model.Kind
import dev.drex.app.model.Owner
import dev.drex.app.model.PixDetailEnvelope
import dev.drex.app.model.PixEntry
import dev.drex.app.model.PixPage
import dev.drex.app.model.DrexJson
import dev.drex.app.model.ReceiptTextRequest
import dev.drex.app.model.Source
import dev.drex.app.model.Summary
import dev.drex.app.model.TokenList
import dev.drex.app.model.UnconfirmedEntry
import dev.drex.app.model.UnconfirmedPage
import com.sun.net.httpserver.HttpServer
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.net.InetSocketAddress
import java.time.Instant

/**
 * Every object decoded from the examples in docs/CONTRACT.md. The contract elides timestamps as `"…"`;
 * those are filled with real RFC 3339 values here, everything else is copied verbatim.
 */
class ContractDecodingTest {
    private val ts = "2026-12-07T18:20:00Z"

    private val pixEntryJson = """
        {
          "e2e_id":"E18236120202612071812s0a1b2c3d4e",
          "short_id":"1b2c3d4e",
          "account_id":"acc_…",
          "direction":"out",
          "kind":"pix",
          "amount_cents":15000,
          "occurred_at":"2026-12-07T18:12:03Z",
          "counterparty":{"name":"MARIA DA SILVA","document":"***.123.456-**","ispb":"60701190","bank_name":"ITAÚ UNIBANCO S.A.","key":null},
          "txid":null,
          "description":"almoço",
          "refund_of":null,
          "source":"receipt",
          "ingested_at":"$ts"
        }
    """.trimIndent()

    @Test
    fun owner() {
        val o = DrexJson.decodeFromString(
            Owner.serializer(),
            """{"id":"own_…","document":"12345678909","document_type":"cpf","name":"Fulano de Tal","created_at":"$ts"}""",
        )
        assertEquals("12345678909", o.document)
        assertEquals("cpf", o.documentType)
        assertEquals(Instant.parse(ts), o.createdAt)
    }

    @Test
    fun accountWithNullables() {
        val a = DrexJson.decodeFromString(
            Account.serializer(),
            """
            {
              "id":"acc_…","ispb":"18236120","bank_name":"NU PAGAMENTOS - IP",
              "branch":"0001","number":"1234567-8","label":"Nubank pessoal",
              "holder_document":"12345678909","connector":"receipt",
              "created_at":"$ts","disconnected_at":null,"last_ingest_at":null,"pix_count":0,"unconfirmed_count":0
            }
            """.trimIndent(),
        )
        assertEquals(Connector.RECEIPT, a.connector)
        assertNull(a.disconnectedAt)
        assertNull(a.lastIngestAt)
        assertTrue(a.isConnected)
        assertEquals(0L, a.unconfirmedCount)
        // Unknown ISPB: bank_name null, optional fields absent.
        val bare = DrexJson.decodeFromString(
            Account.serializer(),
            """{"id":"acc_2","ispb":"99999999","bank_name":null,"holder_document":"12345678909","connector":"open_finance","created_at":"$ts","disconnected_at":"$ts","last_ingest_at":"$ts","pix_count":3,"unconfirmed_count":2}""",
        )
        assertNull(bare.bankName)
        assertNull(bare.branch)
        assertFalse(bare.isConnected)
        assertEquals(2L, bare.unconfirmedCount)
    }

    @Test
    fun pixEntry() {
        val e = DrexJson.decodeFromString(PixEntry.serializer(), pixEntryJson)
        assertEquals("E18236120202612071812s0a1b2c3d4e", e.e2eId)
        assertEquals("1b2c3d4e", e.shortId)
        assertEquals(Direction.OUT, e.direction)
        assertEquals(Kind.PIX, e.kind)
        assertEquals(15000L, e.amountCents)
        assertEquals(Instant.parse("2026-12-07T18:12:03Z"), e.occurredAt)
        assertEquals("ITAÚ UNIBANCO S.A.", e.counterparty?.bankName)
        assertNull(e.counterparty?.key)
        assertNull(e.txid)
        assertNull(e.refundOf)
        assertEquals("almoço", e.description)
        assertEquals(Source.RECEIPT, e.source)
    }

    @Test
    fun pixEntryAllNullablesAndOcrSource() {
        val e = DrexJson.decodeFromString(
            PixEntry.serializer(),
            """{"e2e_id":"D60701190202612071900abcdefghijk","short_id":"defghijk","account_id":"acc_1","direction":"in","kind":"refund",
               "amount_cents":1,"occurred_at":"2026-12-07T19:00:00Z","counterparty":{"name":null,"document":null,"ispb":null,"bank_name":null,"key":null},
               "txid":null,"description":null,"refund_of":"E18236120202612071812s0a1b2c3d4e","source":"receipt_ocr","ingested_at":"$ts"}""",
        )
        assertEquals(Kind.REFUND, e.kind)
        assertEquals("E18236120202612071812s0a1b2c3d4e", e.refundOf)
        assertNull(e.counterparty?.name)
        assertEquals(Source.RECEIPT_OCR, e.source)
    }

    @Test
    fun pixPageAndEndOfList() {
        val page = DrexJson.decodeFromString(PixPage.serializer(), """{"items":[$pixEntryJson],"next_cursor":"abc"}""")
        assertEquals(1, page.items.size)
        assertEquals("abc", page.nextCursor)
        assertNull(DrexJson.decodeFromString(PixPage.serializer(), """{"items":[],"next_cursor":null}""").nextCursor)
    }

    @Test
    fun detailWithTwoEntriesForOneE2eId() {
        val out = pixEntryJson.trimEnd('}') + ""","raw":{"text":"Comprovante"},"account":{"id":"acc_a","ispb":"60701190","bank_name":"ITAÚ UNIBANCO S.A.","branch":"0745","number":"12345-6","label":"Itaú salário"}}"""
        val inn = pixEntryJson
            .replace("\"account_id\":\"acc_…\"", "\"account_id\":\"acc_b\"")
            .replace("\"direction\":\"out\"", "\"direction\":\"in\"")
            .trimEnd('}') + ""","raw":null,"account":{"id":"acc_b","ispb":"18236120","bank_name":"NU PAGAMENTOS - IP","branch":"0001","number":"1234567-8","label":"Nubank pessoal","holder_document":"12345678909","connector":"receipt","created_at":"$ts","disconnected_at":null,"last_ingest_at":null,"pix_count":0,"unconfirmed_count":0}}"""
        val details = DrexJson.decodeFromString(PixDetailEnvelope.serializer(), """{"entries":[$out,$inn]}""").details()
        assertEquals(2, details.size)
        assertEquals(details[0].entry.e2eId, details[1].entry.e2eId)
        assertEquals(setOf(Direction.OUT, Direction.IN), details.map { it.entry.direction }.toSet())
        assertEquals("Itaú salário", details[0].account?.label)
        assertEquals("Nubank pessoal", details[1].account?.label)
        assertEquals("Comprovante", (details[0].raw as kotlinx.serialization.json.JsonObject)["text"]?.jsonPrimitive?.content)
        assertNull(details[1].raw)
    }

    @Test
    fun ingestResponse() {
        val r = DrexJson.decodeFromString(
            IngestResponse.serializer(),
            """{"results":[{"e2e_id":"E…","status":"created"}],"created":1,"duplicate":0,"merged":0,"unconfirmed":0,"rejected":0}""",
        )
        assertEquals(IngestStatus.CREATED, r.results.single().status)
        assertEquals(1, r.created)
        assertFalse(r.results.single().repaired)
        assertNull(r.results.single().confirms)
        val rejected = DrexJson.decodeFromString(
            IngestResponse.serializer(),
            """{"results":[{"status":"rejected","reason":"holder_mismatch"}],"created":0,"duplicate":0,"merged":0,"rejected":1}""",
        )
        assertNull(rejected.results.single().e2eId)
        assertEquals("holder_mismatch", rejected.results.single().reason)
        assertEquals(0, rejected.unconfirmed)
    }

    @Test
    fun ingestResponseWithUnconfirmedAndReceiptFields() {
        val r = DrexJson.decodeFromString(
            IngestResponse.serializer(),
            """{"results":[
                 {"status":"unconfirmed","id":"unc_1"},
                 {"status":"unconfirmed","id":"unc_2","e2e_id":"E18236120202612071812s0a1b2c3d4e","confirmed_by":"E18236120202612071812s0a1b2c3d4e"},
                 {"e2e_id":"E18236120202612071812s0a1b2c3d4e","status":"created","repaired":true,"confirms":"unc_3","entry":${pixEntryJson.replace(",\n  \"ingested_at\":\"$ts\"", "")}}
               ],"created":1,"duplicate":0,"merged":0,"unconfirmed":2,"rejected":0}""",
        )
        assertEquals(2, r.unconfirmed)
        assertEquals(IngestStatus.UNCONFIRMED, r.results[0].status)
        assertEquals("unc_1", r.results[0].id)
        assertNull(r.results[0].e2eId)
        assertEquals("E18236120202612071812s0a1b2c3d4e", r.results[1].confirmedBy)
        val created = r.results[2]
        assertTrue(created.repaired)
        assertEquals("unc_3", created.confirms)
        assertNull("a dry-run entry has no ingested_at", created.entry?.ingestedAt)
        assertEquals(15000L, created.entry?.amountCents)
    }

    @Test
    fun unconfirmedEntry() {
        val u = DrexJson.decodeFromString(
            UnconfirmedEntry.serializer(),
            """
            {
              "id":"unc_…","account_id":"acc_…","external_id":"<the source's transaction id>",
              "direction":"out","amount_cents":15000,"occurred_at":"2026-12-07T18:12:03Z",
              "counterparty":{"name":null,"document":"12345678000195","ispb":"60701190","bank_name":"ITAÚ UNIBANCO S.A.","key":null},
              "description":"PIX ENVIADO","source":"open_finance","ingested_at":"$ts",
              "confirmed_by":null,"confirmed_at":null
            }
            """.trimIndent(),
        )
        assertEquals("<the source's transaction id>", u.externalId)
        assertEquals(Direction.OUT, u.direction)
        assertEquals(Source.OPEN_FINANCE, u.source)
        assertNull(u.counterparty?.name)
        assertEquals("12345678000195", u.counterparty?.document)
        assertTrue(u.isOpen)
        val page = DrexJson.decodeFromString(
            UnconfirmedPage.serializer(),
            """{"items":[{"id":"unc_2","account_id":"acc_1","external_id":"TX1","direction":"in","amount_cents":500,"occurred_at":"$ts",
               "counterparty":null,"description":null,"source":"open_finance","ingested_at":"$ts",
               "confirmed_by":"E18236120202612071812s0a1b2c3d4e","confirmed_at":"$ts"}],"next_cursor":null}""",
        )
        assertFalse(page.items.single().isOpen)
        assertNull(page.items.single().counterparty)
    }

    @Test
    fun banksSummaryTokensHealth() {
        val banks = DrexJson.decodeFromString(
            BankList.serializer(),
            """{"items":[{"ispb":"18236120","name":"NU PAGAMENTOS - IP","short_name":"Nubank"},{"ispb":"99999999","name":"X","short_name":null}]}""",
        )
        assertEquals("Nubank", banks.items[0].displayName)
        assertEquals("X", banks.items[1].displayName)

        val s = DrexJson.decodeFromString(
            Summary.serializer(),
            """{"groups":[{"key":"2026-12","in_cents":0,"out_cents":15000,"count":1}],"total":{"in_cents":0,"out_cents":15000,"count":1}}""",
        )
        assertEquals("2026-12", s.groups.single().key)
        assertEquals(-15000L, s.total.netCents)

        val tokens = DrexJson.decodeFromString(
            TokenList.serializer(),
            """{"items":[{"id":"tok_1","scope":"read","label":"my agent","created_at":"$ts","last_used_at":null}]}""",
        )
        assertNull(tokens.items.single().lastUsedAt)

        val created = DrexJson.decodeFromString(
            CreatedToken.serializer(),
            """{"id":"tok_…","scope":"read","label":"my agent","token":"drx_read_abc","created_at":"$ts"}""",
        )
        assertEquals("drx_read_abc", created.token)

        assertTrue(DrexJson.decodeFromString(Health.serializer(), """{"ok":true,"version":"0.1.0"}""").ok)
    }

    @Test
    fun ownerAccountAndTokenCreation() {
        val owner = DrexJson.decodeFromString(
            CreatedOwner.serializer(),
            """{"owner":{"id":"own_…","document":"12345678909","document_type":"cpf","name":"Fulano de Tal","created_at":"$ts"},"token":"drx_owner_x"}""",
        )
        assertEquals("drx_owner_x", owner.token)

        val acc = DrexJson.decodeFromString(
            CreatedAccount.serializer(),
            """{"account":{"id":"acc_…","ispb":"18236120","bank_name":"NU PAGAMENTOS - IP","branch":"0001","number":"1234567-8","label":"Nubank pessoal","holder_document":"12345678909","connector":"receipt","created_at":"$ts","disconnected_at":null,"last_ingest_at":null,"pix_count":0,"unconfirmed_count":0},
               "ingest_token":"drx_ingest_y","webhook_url":"https://pix.example/v1/hooks/drx_ingest_y"}""",
        )
        assertEquals("https://pix.example/v1/hooks/drx_ingest_y", acc.webhookUrl)

        val rotated = DrexJson.decodeFromString(
            IngestCredentials.serializer(),
            """{"ingest_token":"drx_ingest_z","webhook_url":"https://pix.example/v1/hooks/drx_ingest_z"}""",
        )
        assertEquals("drx_ingest_z", rotated.ingestToken)
    }

    @Test
    fun requestsOmitNullOptionalFields() {
        // The server rejects unknown fields; absent optionals must simply not be sent.
        assertEquals(
            """{"ispb":"18236120","holder_document":"12345678909"}""",
            DrexJson.encodeToString(CreateAccountRequest.serializer(), CreateAccountRequest(ispb = "18236120", holderDocument = "12345678909")),
        )
        assertEquals(
            """{"text":"t","direction":"in","ocr":true}""",
            DrexJson.encodeToString(ReceiptTextRequest.serializer(), ReceiptTextRequest("t", Direction.IN, true)),
        )
        assertEquals("""{"text":"t"}""", DrexJson.encodeToString(ReceiptTextRequest.serializer(), ReceiptTextRequest("t")))
    }

    @Test
    fun errorEnvelope() {
        val e = DrexJson.decodeFromString(
            ErrorEnvelope.serializer(),
            """{"error":{"code":"ambiguous_id","message":"more than one id ends with 1b2c3d","details":{"candidates":["E1","E2"]}}}""",
        )
        assertEquals("ambiguous_id", e.error.code)
        assertEquals(2, e.error.details?.get("candidates")?.jsonArray?.size)

        val api = NetworkRepository.errorFrom(422, """{"error":{"code":"unparseable_receipt","message":"no e2e id found","details":{}}}""")
        assertEquals(422, api.status)
        assertEquals("unparseable_receipt", api.code)
        assertEquals("no e2e id found", api.message)

        val bare = NetworkRepository.errorFrom(502, "<html>Bad Gateway</html>")
        assertEquals("http_502", bare.code)
    }

    @Test
    fun unparseableReceiptReasonAsksForDirection() {
        // Verbatim shape of the server's answer when neither side of the receipt is the owner.
        val unknown = NetworkRepository.errorFrom(
            422,
            """{"error":{"code":"unparseable_receipt","message":"The receipt does not show which side is the owner; send direction in or out","details":{"reason":"direction_unknown"}}}""",
        )
        assertEquals(ApiException.DIRECTION_UNKNOWN, unknown.reason)
        assertTrue(unknown.needsDirection)
        // The answer to the question is sent back in the body, next to the same text.
        assertEquals(
            """{"text":"t","direction":"out"}""",
            DrexJson.encodeToString(ReceiptTextRequest.serializer(), ReceiptTextRequest("t", Direction.OUT)),
        )

        // Without a reason the receipt was not readable at all: no direction question.
        val unreadable = NetworkRepository.errorFrom(422, """{"error":{"code":"unparseable_receipt","message":"no e2e id","details":{}}}""")
        assertNull(unreadable.reason)
        assertFalse(unreadable.needsDirection)
        val bareDetails = NetworkRepository.errorFrom(422, """{"error":{"code":"unparseable_receipt","message":"no e2e id"}}""")
        assertFalse(bareDetails.needsDirection)
        // The same reason on another code is not this question, and a non-string reason is not a reason.
        assertFalse(NetworkRepository.errorFrom(422, """{"error":{"code":"holder_mismatch","message":"x","details":{"reason":"direction_unknown"}}}""").needsDirection)
        assertNull(NetworkRepository.errorFrom(422, """{"error":{"code":"unparseable_receipt","message":"x","details":{"reason":7}}}""").reason)
    }

    @Test
    fun detailWithLinkedUnconfirmed() {
        val linked = pixEntryJson.trimEnd('}') + ""","raw":null,"account":{"id":"acc_1"},"linked_unconfirmed":{"id":"unc_9","account_id":"acc_1","external_id":"TX9","direction":"out","amount_cents":15000,"occurred_at":"$ts","counterparty":{"name":null,"document":"12345678000195","ispb":"60701190","bank_name":"ITAÚ UNIBANCO S.A.","key":null},"description":"Pix enviado","source":"open_finance","ingested_at":"$ts","confirmed_by":"E18236120202612071812s0a1b2c3d4e","confirmed_at":"$ts"}}"""
        val plain = pixEntryJson.trimEnd('}') + ""","raw":null,"account":{"id":"acc_1"},"linked_unconfirmed":null}"""
        val details = DrexJson.decodeFromString(PixDetailEnvelope.serializer(), """{"entries":[$linked,$plain]}""").details()
        val u = details[0].linkedUnconfirmed!!
        assertEquals("unc_9", u.id)
        assertEquals("12345678000195", u.counterparty?.document)
        assertEquals("E18236120202612071812s0a1b2c3d4e", u.confirmedBy)
        assertNull(details[1].linkedUnconfirmed)
    }

    @Test
    fun invalidItemCarriesMessage() {
        val r = DrexJson.decodeFromString(
            IngestResponse.serializer(),
            """{"results":[{"status":"rejected","reason":"invalid_item","message":"amount_cents: expected an integer"}],"created":0,"duplicate":0,"merged":0,"unconfirmed":0,"rejected":1}""",
        )
        assertEquals("invalid_item", r.results.single().reason)
        assertEquals("amount_cents: expected an integer", r.results.single().message)
    }

    @Test
    fun internalAndTooLargeErrors() {
        val internal = NetworkRepository.errorFrom(500, """{"error":{"code":"internal","message":"internal error","details":{}}}""")
        assertEquals(500, internal.status)
        assertEquals("internal", internal.code)
        val large = NetworkRepository.errorFrom(413, """{"error":{"code":"payload_too_large","message":"receipt text over 64 KB","details":{}}}""")
        assertEquals("payload_too_large", large.code)
    }

    @Test
    fun createOwnerSendsAdminTokenOnlyWhenGiven() {
        val withAdmin = NetworkRepository.createOwnerRequest("http://10.0.2.2:18431", "12345678909", "Fulano", " drx_admin_s3cret ")
        assertEquals("POST", withAdmin.method)
        assertEquals("http://10.0.2.2:18431/v1/owners", withAdmin.url.toString())
        assertEquals("Bearer drx_admin_s3cret", withAdmin.header("Authorization"))
        val body = okio.Buffer().also { withAdmin.body!!.writeTo(it) }.readUtf8()
        assertEquals("""{"document":"12345678909","name":"Fulano"}""", body)

        assertNull(NetworkRepository.createOwnerRequest("https://pix.example", "12345678909", "Fulano", null).header("Authorization"))
        assertNull(NetworkRepository.createOwnerRequest("https://pix.example", "12345678909", "Fulano", "  ").header("Authorization"))
    }

    @Test
    fun refusedOwnerCreationAsksForAdminToken() {
        for (status in listOf(401, 403)) {
            val code = if (status == 401) "unauthorized" else "forbidden"
            val refused = NetworkRepository.errorFrom(status, """{"error":{"code":"$code","message":"admin token required","details":{}}}""")
            val mapped = NetworkRepository.ownerCreationError(refused)
            assertEquals(ApiException.ADMIN_TOKEN_REQUIRED, mapped.code)
            assertEquals(status, mapped.status)
        }
        val taken = NetworkRepository.errorFrom(409, """{"error":{"code":"conflict","message":"document exists","details":{}}}""")
        assertEquals("conflict", NetworkRepository.ownerCreationError(taken).code)
    }

    @Test
    fun malformedTimestampsThrowSerializationException() {
        val badEntry = pixEntryJson.replace("\"2026-12-07T18:12:03Z\"", "\"not-a-date\"")
        try {
            DrexJson.decodeFromString(PixPage.serializer(), """{"items":[$badEntry],"next_cursor":null}""")
            fail("expected SerializationException for bad page timestamp")
        } catch (e: SerializationException) {
            // mapped to invalid_response by NetworkRepository
        }
        try {
            DrexJson.decodeFromString(PixDetailEnvelope.serializer(), """{"entries":[$badEntry]}""").details()
            fail("expected SerializationException for bad detail timestamp")
        } catch (e: SerializationException) {
            // mapped to invalid_response by NetworkRepository.pixDetail
        }
    }

    @Test
    fun detailEmptyOrMalformedEntriesAreInvalidResponses() {
        assertInvalidResponse("""{"entries":[]}""") { it.pixDetail("1b2c3d") }
        val missingId = pixEntryJson.replace("\"e2e_id\":\"E18236120202612071812s0a1b2c3d4e\",", "")
        assertInvalidResponse("""{"entries":[$missingId]}""") { it.pixDetail("1b2c3d") }
        val badTime = pixEntryJson.replace("\"2026-12-07T18:12:03Z\"", "\"not-a-date\"")
        assertInvalidResponse("""{"entries":[$badTime]}""") { it.pixDetail("1b2c3d") }
        assertInvalidResponse("""{"entries":[{"e2e_id":123}]}""") { it.pixDetail("1b2c3d") }

        // Top-level INSTANT fields go through decode() and must map to invalid_response too.
        assertInvalidResponse("""{"id":"own_1","document":"12345678909","document_type":"cpf","name":"A","created_at":"not-a-date"}""") { it.owner() }

        val one = withNetwork("""{"entries":[${pixEntryJson.trimEnd('}')},"account":{"id":"acc_1"}}]}""") { it.pixDetail("1b2c3d") }
        assertEquals(1, one.size)
        assertEquals("acc_1", one[0].account?.id)
    }

    private fun assertInvalidResponse(body: String, block: suspend (NetworkRepository) -> Unit) {
        try {
            withNetwork(body, block)
            fail("expected invalid_response ApiException")
        } catch (e: ApiException) {
            assertEquals("invalid_response", e.code)
            assertEquals(200, e.status)
        }
    }

    private fun <T> withNetwork(body: String, block: suspend (NetworkRepository) -> T): T {
        val server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
        server.createContext("/") { exchange ->
            val bytes = body.toByteArray(Charsets.UTF_8)
            exchange.responseHeaders.add("Content-Type", "application/json")
            exchange.responseHeaders.add("Connection", "close")
            exchange.sendResponseHeaders(200, bytes.size.toLong())
            exchange.responseBody.use { it.write(bytes) }
        }
        server.start()
        try {
            return runBlocking { block(NetworkRepository("http://127.0.0.1:${server.address.port}", "token")) }
        } finally {
            server.stop(0)
        }
    }
}

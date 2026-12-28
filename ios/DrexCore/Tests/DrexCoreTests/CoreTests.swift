import XCTest
@testable import DrexCore

/// The Android app's own tests of formats, contract objects and receipts, and the sample and a real server.
final class CoreTests: XCTestCase {
    private let id = "E18236120202612071812s0a1b2c3d4e"
    private let maria = Counterparty("MARIA DA SILVA", "***.123.456-**", "60701190", "ITAÚ UNIBANCO S.A.")
    private let nubank = AccountRef(id: "acc_1", ispb: "18236120", bankName: "NU PAGAMENTOS - IP", branch: "0001", number: "1234567-8", label: "Nubank pessoal")

    private func entry(_ id: String, _ at: String, _ d: Direction = .out, _ cents: Int = 15000) -> PixEntry {
        PixEntry(e2eId: id, shortId: String(id.suffix(8)), accountId: "acc_1", direction: d, kind: .pix, amountCents: cents, occurredAt: Dates.parse(at)!, source: .receipt)
    }

    func testPixIds() throws {
        let p = try XCTUnwrap(PixId(id))
        XCTAssertEqual([p.prefix, p.agent, p.stamp, p.sequence], ["E", "18236120", "202612071812", "s0a1b2c3d4e"])
        XCTAssertEqual(p.timestamp, Dates.parse("2026-12-07T18:12:00Z"))
        XCTAssertTrue(p.agentIsIspb && !p.isReturn)
        XCTAssertEqual(PixId("E12ABC345202612071812s0a1b2c3d4e")?.agentIsIspb, false)
        XCTAssertEqual(PixId("D60701190202601310005ABCDEFGHIJK")?.isReturn, true)
        XCTAssertNil(try XCTUnwrap(PixId("E18236120202602301812s0a1b2c3d4e")).timestamp, "30 February")
        for bad in ["X18236120202612071812s0a1b2c3d4e", "E18236120202612071812s0a1b2c3d4", "E12abc345202612071812s0a1b2c3d4e"] { XCTAssertNil(PixId(bad)) }
    }

    func testMoney() {
        XCTAssertEqual([15000, 5, 0, 123_456_789, 10_000_000].map(Money.brl), ["R$ 150,00", "R$ 0,05", "R$ 0,00", "R$ 1.234.567,89", "R$ 100.000,00"])
        XCTAssertEqual(Money.signed(15000, .in), "+R$ 150,00")
        XCTAssertEqual(Money.signed(15000, .out), "\u{2212}R$ 150,00")
        XCTAssertEqual(Money.net(-1230), "\u{2212}R$ 12,30")
        for (typed, cents) in [("150", 15000), ("150,5", 15050), ("1.234,56", 123_456), ("R$ 1234.56", 123_456), ("1.234", 123_400), (Money.input(12345), 12345)] {
            XCTAssertEqual(Money.parse(typed), cents, typed)
        }
        for bad in ["abc", "1,234", "", ",", "-5", "1,2,3"] { XCTAssertNil(Money.parse(bad), bad) }
    }

    func testDaysAreCountedInSaoPaulo() {
        XCTAssertEqual(Day(Dates.parse("2026-12-08T02:30:00Z")!), Day(2026, 12, 7))
        XCTAssertEqual(Day(Dates.parse("2026-12-08T03:00:00Z")!), Day(2026, 12, 8))
        let g = DayGroup.make([entry(id, "2026-12-08T12:00:00Z", .in, 1000), entry(id, "2026-12-08T02:30:00Z", .out, 2000), entry(id, "2026-12-07T15:00:00Z", .in, 500)])
        XCTAssertEqual(g.map(\.day.iso), ["2026-12-08", "2026-12-07"])
        XCTAssertEqual([g[1].inCents, g[1].outCents], [500, 2000])
        XCTAssertEqual(Dates.time(Dates.parse("2026-12-08T02:30:00Z")!), "23:30")
        XCTAssertEqual(Dates.day(Day(2026, 12, 7)), "07/12/2026")
        XCTAssertTrue(Dates.header(Day(2026, 12, 7)).hasPrefix("Seg"), Dates.header(Day(2026, 12, 7)))
        XCTAssertEqual(Day(2026, 3, 31).plus(months: -1), Day(2026, 2, 28))
        XCTAssertEqual(Dates.parse("2026-12-07T15:12:03-03:00"), Dates.parse("2026-12-07T18:12:03Z"))
        XCTAssertEqual(Dates.iso(Dates.parse("2026-12-07T18:12:03.250Z")!), "2026-12-07T18:12:03.250Z")
        XCTAssertNil(Dates.parse("yesterday"))
    }

    func testLogText() {
        var e = entry(id, "2026-12-07T18:12:03Z")
        e.counterparty = maria; e.description = "almoço"
        XCTAssertEqual(LogFormat.medium(e, nubank), """
        pix \(id) (out)
        Account: Nubank pessoal · NU PAGAMENTOS - IP 0001/1234567-8
        To:      MARIA DA SILVA <***.123.456-**> · ITAÚ UNIBANCO S.A.
        Date:    2026-12-07 15:12:03 -03:00

            R$ 150,00  almoço

        """)
        XCTAssertEqual(LogFormat.oneline(e, nubank), "1b2c3d4e 2026-12-07 15:12 - R$ 150,00 MARIA DA SILVA [Nubank pessoal]")
        e.direction = .in; e.description = "a\u{7}b"; e.counterparty = Counterparty(nil, "12345678000195"); e.refundOf = "E2"; e.kind = .refund
        let text = LogFormat.medium(e, AccountRef(id: "x", ispb: "99999999"))
        XCTAssertTrue(text.contains("refund \(id) (in)\nAccount: 99999999\nRefund-of: E2\nFrom:    - <12345678000195>\n"), text)
        XCTAssertTrue(text.contains("R$ 150,00  a?b"))
        e.counterparty = nil
        XCTAssertEqual(LogFormat.oneline(e, nil), "1b2c3d4e 2026-12-07 15:12 + R$ 150,00 -")
    }

    func testDocuments() {
        XCTAssertTrue(Documents.isCpf("12345678909"))
        for bad in ["12345678900", "11111111111"] { XCTAssertFalse(Documents.isCpf(bad)) }
        XCTAssertTrue(Documents.isCnpj("11222333000181") && Documents.isCnpj("12ABC34501DE35"))
        XCTAssertFalse(Documents.isCnpj("12ABC34501DE36"))
        XCTAssertEqual(Documents.normalize("12.abc.345/01de-35"), "12ABC34501DE35")
        XCTAssertEqual(["12345678909", "12ABC34501DE35", "***.123.456-**"].map(Documents.format), ["123.456.789-09", "12.ABC.345/01DE-35", "***.123.456-**"])
        XCTAssertTrue(SampleRepository.documentsAgree("***.321.654-**", "12332165400") && SampleRepository.documentsAgree("•••.321.654-XX", "12332165400"))
        XCTAssertTrue(SampleRepository.documentsAgree("***.321.654-**", "11222333000181") && SampleRepository.documentsAgree("12abc34501de35", "12.ABC.345/01DE-35"))
        XCTAssertFalse(SampleRepository.documentsAgree("***.321.654-**", "12399965400"))
    }

    func testReceiptText() throws {
        let p = try XCTUnwrap(ReceiptText.parse("""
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
        """, nil))
        XCTAssertEqual(p.e2eId, "E18236120202612061634abcdefghijk")
        XCTAssertTrue(p.repaired)
        XCTAssertEqual([p.amountCents, p.direction == .out ? 1 : 0], [4250, 1])
        XCTAssertEqual(p.counterparty, Counterparty("RAFAEL OLIVEIRA", "***.321.654-**"))
        XCTAssertNil(ReceiptText.parse("Valor: R$ 42,50", nil))
    }

    func testPdfPlan() throws {
        let page = "Comprovante de transferência Pix\nValor R$ 45,60"
        XCTAssertEqual(try PdfReceipt.plan(pages: 2) { [page, "Página 2"][$0] }, .text(page + "\nPágina 2"))
        XCTAssertEqual(try PdfReceipt.plan(pages: 2) { _ in " \n" }, .recognize(pages: 2))
        XCTAssertEqual(try PdfReceipt.plan(pages: 1) { _ in "— . 1 ·" }, .recognize(pages: 1))
        func code(_ f: () throws -> Any) -> String? { do { _ = try f(); return nil } catch { return (error as? ApiError)?.code } }
        XCTAssertEqual(code { try PdfReceipt.plan(pages: 6) { _ in page } }, "not_one_receipt")
        XCTAssertEqual(code { try PdfReceipt.plan(pages: 0) { _ in page } }, "pdf_unreadable")
        XCTAssertEqual(code { try PdfReceipt.recognized(String(repeating: "ç", count: 40_000)) }, "not_one_receipt")
        XCTAssertEqual(code { try PdfReceipt.recognized(" \n") }, "no_text")
        XCTAssertEqual(PdfReceipt.cap("aççç", 4), "aç")
    }

    func testContractObjects() throws {
        let ts = "2026-12-07T18:20:00Z"
        let pix = #"{"e2e_id":"\#(id)","short_id":"1b2c3d4e","account_id":"acc_a","direction":"out","kind":"pix","amount_cents":15000,"occurred_at":"2026-12-07T18:12:03Z","counterparty":{"name":"MARIA DA SILVA","document":"***.123.456-**","ispb":"60701190","bank_name":"ITAÚ UNIBANCO S.A.","key":null},"txid":null,"description":"almoço","refund_of":null,"source":"receipt_ocr","ingested_at":"\#(ts)""#
        let page = try Wire.decoder.decode(PixPage.self, from: Data(#"{"items":[\#(pix)}],"next_cursor":"abc"}"#.utf8))
        XCTAssertEqual(page.items[0].e2eId, id)
        XCTAssertEqual(page.items[0].source, .receiptOcr)
        XCTAssertEqual(page.items[0].counterparty, maria)
        XCTAssertEqual(page.nextCursor, "abc")
        let d = try Wire.details(Data(#"{"entries":[\#(pix),"raw":{"z":150.00,"a":[1,"\u00e7\n"]},"account":{"id":"acc_a","label":"Itaú","holder_document":"1"},"linked_unconfirmed":{"id":"unc_9","account_id":"acc_a","external_id":"TX9","direction":"out","amount_cents":15000,"occurred_at":"\#(ts)","counterparty":null,"description":null,"source":"open_finance","ingested_at":"\#(ts)","confirmed_by":"\#(id)","confirmed_at":"\#(ts)"}},\#(pix),"raw":null,"account":null}]}"#.utf8))
        XCTAssertEqual(d[0].raw?.compact, #"{"z":150.00,"a":[1,"ç\n"]}"#, "order and digits as received")
        XCTAssertEqual(d[0].raw?.pretty, "{\n  \"z\": 150.00,\n  \"a\": [\n    1,\n    \"ç\\n\"\n  ]\n}")
        XCTAssertEqual(d[0].linked?.isOpen, false)
        XCTAssertNil(d[1].raw)
        let r = try Wire.decoder.decode(IngestResponse.self, from: Data(#"{"results":[{"status":"unconfirmed","id":"unc_2","confirmed_by":"E1"},{"e2e_id":"E1","status":"created","repaired":true,"confirms":"unc_3"}],"created":1,"duplicate":0,"merged":0,"rejected":0}"#.utf8))
        XCTAssertEqual(r.results[0].confirmedBy, "E1")
        XCTAssertEqual(r.results[1].repaired, true)
        // The server refuses unknown fields; what is absent is not sent.
        func sent(_ v: some Encodable) throws -> String { String(decoding: try Wire.encoder.encode(v), as: UTF8.self) }
        XCTAssertEqual(try sent(NewAccount(ispb: "18236120", holderDocument: "12345678909")), #"{"holder_document":"12345678909","ispb":"18236120"}"#)
        XCTAssertEqual(try sent(ReceiptBody(text: "t", direction: .in, ocr: true)), #"{"direction":"in","ocr":true,"text":"t"}"#)
        XCTAssertTrue(try sent(page.items[0]).contains(#""e2e_id":"\#(id)""#))
    }

    func testErrors() {
        let a = ApiError.from(status: 409, body: #"{"error":{"code":"ambiguous_id","message":"m","details":{"candidates":["E1","E2"]}}}"#)
        XCTAssertEqual(a, ApiError(409, "ambiguous_id", "m", candidates: ["E1", "E2"]))
        XCTAssertEqual(ApiError.from(status: 502, body: "<html>").code, "http_502")
        func asks(_ code: String, _ details: String) -> Bool { ApiError.from(status: 422, body: #"{"error":{"code":"\#(code)","message":"x","details":\#(details)}}"#).needsDirection }
        XCTAssertTrue(asks("unparseable_receipt", #"{"reason":"direction_unknown"}"#))
        XCTAssertFalse(asks("unparseable_receipt", #"{"reason":7}"#) || asks("holder_mismatch", #"{"reason":"direction_unknown"}"#))
    }

    func testAddresses() {
        XCTAssertEqual(NetworkRepository.normalize(" pix.example.com/ "), "https://pix.example.com")
        XCTAssertEqual(NetworkRepository.normalize("https://pix.example.com:8443/drex/"), "https://pix.example.com:8443/drex")
        XCTAssertEqual(NetworkRepository.normalize("localhost:8080"), "http://localhost:8080")
        for bad in ["", "http://pix.example.com", "http://192.168.0.5:8080", "https://a.b?x=1", "https://u:p@a.b", "ftp://a.b", "http://127.0.0.1.evil.com"] { XCTAssertNil(NetworkRepository.normalize(bad), bad) }
    }

    func testJSONText() {
        for bad in ["", "{", "[1,]", "{\"a\" 1}", "tru", "[1] x", String(repeating: "[", count: 5000)] { XCTAssertNil(JSONText(parsing: bad), bad) }
        let s = #"{"a":{},"b":[],"c":"\"\\ é 😀","d":-1.50e3,"e":null,"f":true}"#
        XCTAssertEqual(JSONText(parsing: s)?.compact, s)
    }

    func testCsvIsSafeForSpreadsheets() {
        XCTAssertEqual(["=1+1", "a,b", "x\"y", nil, "+55"].map(SampleExport.cell), ["'=1+1", "\"a,b\"", "\"x\"\"y\"", "", "'+55"])
    }

    /// The whole app's path through the sample: filters, paging, detail, receipts, links and exports.
    func testSample() async throws {
        let now = Dates.parse("2026-12-28T20:00:00Z")!
        let repo = SampleRepository(clock: { now })
        let all = try await repo.pix(PixFilter(), cursor: nil, limit: 500).items
        XCTAssertGreaterThan(all.count, 120)
        XCTAssertEqual(all.map(\.occurredAt), all.map(\.occurredAt).sorted(by: >))
        XCTAssertTrue(all.allSatisfy { PixId($0.e2eId)?.timestamp != nil })
        var walked: [PixEntry] = [], cursor: String?
        repeat { let p = try await repo.pix(PixFilter(), cursor: cursor, limit: 20); walked += p.items; cursor = p.nextCursor } while cursor != nil
        XCTAssertEqual(walked, all)
        let total = try await repo.summary(PixFilter(), by: .day)
        XCTAssertEqual(total.total.count, all.count)
        XCTAssertEqual(total.groups.reduce(0) { $0 + $1.inCents }, total.total.inCents)
        let found = try await repo.pix(PixFilter(direction: .out, q: "condominio"), cursor: nil, limit: 50).items
        XCTAssertTrue(!found.isEmpty && found.allSatisfy { $0.amountCents == 92_000 })
        let own = try await repo.pixDetail(try XCTUnwrap(all.first { $0.description == "reserva" }).e2eId)
        XCTAssertEqual(Set(own.map(\.entry.direction)), [.in, .out])

        // A receipt that is read back, saved once, and confirms the movement Open Finance had reported.
        let waiting = try await repo.unconfirmed(.open, accountId: nil, cursor: nil, limit: 50).items
        XCTAssertEqual(waiting.count, 3)
        let u = try XCTUnwrap(waiting.first { $0.amountCents == 21_490 })
        let receipt = Receipt(text: "Pix enviado\nValor: R$ 214,90\nData: \(Dates.seconds(u.occurredAt))\nID: E60701190\(Dates.stamp(u.occurredAt))abcdefghijk", ocr: false)
        let dry = try await repo.ingestReceipt(u.accountId, receipt, direction: nil, dryRun: true).results[0]
        XCTAssertEqual(dry.status, .created); XCTAssertEqual(dry.confirms, u.id)
        let saved = try await repo.ingestReceipt(u.accountId, receipt, direction: nil, dryRun: false)
        XCTAssertEqual(saved.created, 1)
        let again = try await repo.ingestReceipt(u.accountId, receipt, direction: nil, dryRun: true).results[0].status
        XCTAssertEqual(again, .duplicate)
        let detail = try await repo.pixDetail("abcdefghijk")
        XCTAssertEqual(detail[0].linked?.id, u.id)
        try await repo.removeEntry(detail[0].entry.e2eId, accountId: u.accountId)
        // The condo needs a hand: its bank booked it a day later.
        let condo = try XCTUnwrap(waiting.first { $0.amountCents == 92_000 })
        let e = try await repo.pix(PixFilter(direction: .out, accountId: condo.accountId, minCents: 92_000, maxCents: 92_000), cursor: nil, limit: 5).items[0]
        let linked = try await repo.confirm(condo.id, with: e.e2eId)
        XCTAssertEqual(linked.confirmedBy, e.e2eId)
        let open = try await repo.unconfirmed(.open, accountId: nil, cursor: nil, limit: 50).items.count
        XCTAssertEqual(open, 2)

        let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: dir) }
        for f in ExportFormat.allCases {
            #if !canImport(SQLite3)
            if f == .sqlite { continue }
            #endif
            let file = dir.appendingPathComponent("x." + f.rawValue)
            try await repo.export(PixFilter(), format: f, includeRaw: true, to: file)
            let data = try Data(contentsOf: file), lines = data.split(separator: 10).count
            switch f {
            case .jsonl: XCTAssertEqual(lines, all.count)
            case .csv: XCTAssertEqual(lines, all.count + 1)
            case .json: XCTAssertNotNil(JSONText(parsing: String(decoding: data, as: UTF8.self))?["pix"])
            case .sqlite: XCTAssertTrue(data.starts(with: Data("SQLite format 3".utf8)))
            }
        }
    }

    /// Every call against the server of this repository: `DREX_TEST_URL=http://127.0.0.1:8080 swift test`.
    func testRealServer() async throws {
        guard let base = ProcessInfo.processInfo.environment["DREX_TEST_URL"] else { throw XCTSkip("no DREX_TEST_URL") }
        func code(_ f: () async throws -> Any) async -> String? { do { _ = try await f(); return nil } catch { return (error as? ApiError)?.code ?? "\(error)" } }
        let made = try await NetworkRepository.createOwner(baseUrl: base, document: "11222333000181", name: "Empresa de Teste", adminToken: nil)
        let repo = NetworkRepository(baseUrl: base, token: made.token)
        let refused = await code { try await NetworkRepository(baseUrl: base, token: "drx_owner_wrong").owner() }
        XCTAssertEqual(refused, "unauthorized")
        let owner = try await repo.owner()
        XCTAssertEqual(owner, made.owner)
        let bank = try await repo.banks("itaú unibanco").first { $0.ispb == "60701190" }
        XCTAssertNotNil(bank)
        let a = try await repo.createAccount(NewAccount(ispb: "60701190", branch: "0001", number: "1-2", label: "Conta + teste", holderDocument: "11222333000181", connector: .receipt)).account
        let text = """
        Comprovante Pix
        Pix enviado
        Valor: R$ 42,50
        Data: 06/12/2026 13:34:10
        Destino
        Nome: RAFAEL OLIVEIRA
        CPF/CNPJ: ***.321.654-**
        Instituição: BCO C6 S.A.
        Origem
        Nome: EMPRESA DE TESTE
        CPF/CNPJ: 11.222.333/0001-81
        Instituição: ITAÚ UNIBANCO S.A.
        ID da transação: E60701190202612061634abcdefghijk
        """
        let dry = try await repo.ingestReceipt(a.id, Receipt(text: text, ocr: true), direction: nil, dryRun: true)
        XCTAssertEqual(dry.results[0].entry?.amountCents, 4250)
        _ = try await repo.ingestReceipt(a.id, Receipt(text: text, ocr: true), direction: .out, dryRun: false)
        let page = try await repo.pix(PixFilter(direction: .out, from: Day(2026, 12, 6), to: Day(2026, 12, 6), minCents: 4250, q: "rafael"), cursor: nil, limit: 20)
        XCTAssertEqual(page.items.map(\.source), [.receiptOcr])
        let detail = try await repo.pixDetail("fghijk")
        XCTAssertEqual(detail[0].account?.label, "Conta + teste"); XCTAssertNotNil(detail[0].raw)
        let out = try await repo.summary(PixFilter(), by: .day).total.outCents
        XCTAssertEqual(out, 4250)
        let token = try await repo.createReadToken("agente")
        let tokens = try await repo.tokens()
        XCTAssertTrue(tokens.contains { $0.id == token.id })
        let forbidden = await code { try await NetworkRepository(baseUrl: base, token: token.token).createReadToken("x") }
        XCTAssertEqual(forbidden, "forbidden")
        try await repo.revokeToken(token.id)
        _ = try await repo.rotateToken(a.id)
        let waiting = try await repo.unconfirmed(.all, accountId: a.id, cursor: nil, limit: 50).items
        XCTAssertEqual(waiting, [])
        let file = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try await repo.export(PixFilter(), format: .sqlite, includeRaw: true, to: file)
        XCTAssertTrue(try Data(contentsOf: file).starts(with: Data("SQLite format 3".utf8)))
        try await repo.removeEntry(detail[0].entry.e2eId, accountId: a.id)
        try await repo.disconnectAccount(a.id, purge: true)
        let missing = await code { try await repo.pixDetail("fghijk") }
        XCTAssertEqual(missing, "not_found")
        try await repo.deleteOwner()
        let unreachable = await code { try await NetworkRepository(baseUrl: "http://127.0.0.1:9", token: "x").owner() }
        XCTAssertEqual(unreachable, "network_error")
    }
}

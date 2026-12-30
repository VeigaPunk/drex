import Foundation

/// Repeatable random numbers (SplitMix64), so the sample looks the same at every start of a day.
struct Dice: RandomNumberGenerator {
    var state: UInt64
    mutating func next() -> UInt64 {
        state &+= 0x9E37_79B9_7F4A_7C15
        var z = state
        z = (z ^ (z >> 30)) &* 0xBF58_476D_1CE4_E5B9
        z = (z ^ (z >> 27)) &* 0x94D0_49BB_1331_11EB
        return z ^ (z >> 31)
    }
    mutating func id(_ n: Int) -> String { randomId(n, &self) }
}

func randomId(_ n: Int, _ g: inout some RandomNumberGenerator) -> String {
    String((0..<n).map { _ in "abcdefghijklmnopqrstuvwxyz0123456789".randomElement(using: &g)! })
}
private func freshId(_ n: Int) -> String { var g = SystemRandomNumberGenerator(); return randomId(n, &g) }

/// DREX in memory with three months of plausible history, to explore the app without a server. It follows the contract
/// (filters, cursors, lookup by the end of an id, one entry per id and account), and nothing leaves the phone.
public actor SampleRepository: PixRepository {
    public nonisolated let isSample = true
    public nonisolated let baseUrl = "https://drex.example"
    private let clock: @Sendable () -> Date
    private var state: SampleState

    public init(clock: @escaping @Sendable () -> Date = { Date() }) {
        self.clock = clock
        state = SampleState(now: clock())
    }

    /// A short pause, so loading looks as it does with a server.
    private func pause() async throws { try await Task.sleep(nanoseconds: 120_000_000) }

    public func owner() async throws -> Owner { try await pause(); return state.owner }
    public func deleteOwner() async throws { try await pause(); state = SampleState(now: clock()) }
    public func accounts() async throws -> [Account] { try await pause(); return state.accounts.map(withStats) }

    public func createAccount(_ new: NewAccount) async throws -> CreatedAccount {
        try await pause()
        guard new.holderDocument == state.owner.document else { throw ApiError(422, "holder_mismatch", "holder_document must be the owner's own CPF") }
        if let i = state.accounts.firstIndex(where: { $0.ispb == new.ispb && $0.branch == new.branch && $0.number == new.number }) {
            guard state.accounts[i].disconnectedAt != nil else {
                throw ApiError(409, "conflict", "An account with this bank, branch and number already exists")
            }
            state.accounts[i].disconnectedAt = nil
            state.accounts[i].label = new.label ?? state.accounts[i].label
            state.accounts[i].holderDocument = new.holderDocument
            state.accounts[i].connector = new.connector ?? .api
            let c = credentials()
            return CreatedAccount(account: withStats(state.accounts[i]), ingestToken: c.ingestToken, webhookUrl: c.webhookUrl)
        }
        let a = Account(id: "acc_" + freshId(16), ispb: new.ispb, bankName: Self.banks.first { $0.ispb == new.ispb }?.name, branch: new.branch,
                        number: new.number, label: new.label, holderDocument: new.holderDocument, connector: new.connector ?? .api, createdAt: clock())
        state.accounts.append(a)
        let c = credentials()
        return CreatedAccount(account: withStats(a), ingestToken: c.ingestToken, webhookUrl: c.webhookUrl)
    }
    private func credentials() -> IngestCredentials {
        let token = "drx_ingest_" + freshId(32)
        return IngestCredentials(token: token, webhook: "\(baseUrl)/v1/hooks/\(token)")
    }
    public func rotateToken(_ accountId: String) async throws -> IngestCredentials { try await pause(); _ = try index(accountId); return credentials() }

    public func disconnectAccount(_ accountId: String, purge: Bool) async throws {
        try await pause()
        let i = try index(accountId)
        guard purge else { state.accounts[i].disconnectedAt = clock(); return }
        state.accounts.remove(at: i)
        for e in state.entries where e.accountId == accountId { state.raw[e.id] = nil }
        state.entries.removeAll { $0.accountId == accountId }
        state.unconfirmed.removeAll { $0.accountId == accountId }
        state.ingestedAt[accountId] = nil
    }

    public func banks(_ q: String) async throws -> [Bank] {
        try await pause()
        let q = ReceiptText.fold(q.trimmed)
        return Self.banks.filter { b in q.isEmpty || [b.name, b.shortName ?? "", b.ispb].contains { ReceiptText.fold($0).contains(q) } }
    }

    private func page<T>(_ all: [T], _ cursor: String?, _ limit: Int) -> ([T], String?) {
        let start = min(all.count, cursor.flatMap(Int.init) ?? 0), end = min(all.count, start + min(max(limit, 1), 500))
        return (Array(all[start..<end]), end < all.count ? String(end) : nil)
    }
    public func pix(_ filter: PixFilter, cursor: String?, limit: Int) async throws -> PixPage {
        try await pause()
        let (items, next) = page(state.entries.filter { Self.matches($0, filter) }, cursor, limit)
        return PixPage(items: items, nextCursor: next)
    }

    public func pixDetail(_ id: String) async throws -> [PixDetail] {
        try await pause()
        guard id.count >= 6 else { throw ApiError(400, "invalid_request", "An id needs at least 6 characters") }
        let found = state.entries.filter { id.count == 32 ? $0.e2eId == id : $0.e2eId.hasSuffix(id) }
        var ids: [String] = []
        for e in found where !ids.contains(e.e2eId) { ids.append(e.e2eId) }
        guard ids.count < 2 else { throw ApiError(409, "ambiguous_id", "More than one Pix id ends with \(id)", candidates: ids) }
        guard !found.isEmpty else { throw ApiError(404, "not_found", "No Pix entry with id \(id)") }
        return found.map { e in
            PixDetail(entry: e, raw: state.raw[e.id], account: state.accounts.first { $0.id == e.accountId }?.ref,
                      linked: state.unconfirmed.first { $0.confirmedBy == e.e2eId && $0.accountId == e.accountId })
        }
    }

    public func summary(_ filter: PixFilter, by: GroupBy) async throws -> Summary {
        try await pause()
        let all = state.entries.filter { Self.matches($0, filter) }
        var order: [String] = []
        let groups = Dictionary(grouping: all) { e -> String in
            let key: String
            switch by {
            case .day: key = Day(e.occurredAt).iso
            case .month: key = String(Day(e.occurredAt).iso.prefix(7))
            case .account: key = e.accountId
            case .counterparty: key = e.counterparty?.name ?? ""
            case .direction: key = e.direction.rawValue
            }
            if order.last != key, !order.contains(key) { order.append(key) }
            return key
        }
        return Summary(groups: order.map { k in SummaryGroup(key: k, inCents: groups[k]!.sum(.in), outCents: groups[k]!.sum(.out), count: groups[k]!.count) },
                       total: SummaryTotal(inCents: all.sum(.in), outCents: all.sum(.out), count: all.count))
    }

    public func export(_ filter: PixFilter, format: ExportFormat, includeRaw: Bool, to file: URL) async throws {
        try await pause()
        let mine = state.unconfirmed.filter { filter.accountId == nil || $0.accountId == filter.accountId }
        let snapshot = SampleExport(
            owner: state.owner, accounts: state.accounts.map(withStats), entries: state.entries.filter { Self.matches($0, filter) },
            // json: the open movements that match the account, direction and dates. sqlite: every movement, with its link.
            unconfirmed: mine.filter { u in
                let d = Day(u.occurredAt)
                return u.isOpen && (filter.direction == nil || u.direction == filter.direction) && filter.from.map { d >= $0 } ?? true && filter.to.map { d <= $0 } ?? true
            },
            allUnconfirmed: mine, raw: includeRaw ? state.raw : nil)
        try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
        try? FileManager.default.removeItem(at: file)
        try snapshot.write(to: file, format, now: clock())
    }

    public func tokens() async throws -> [TokenInfo] { try await pause(); return state.tokens }
    public func createReadToken(_ label: String) async throws -> CreatedToken {
        try await pause()
        let t = TokenInfo(id: "tok_" + freshId(12), scope: "read", label: label, createdAt: clock())
        state.tokens.append(t)
        return CreatedToken(id: t.id, scope: t.scope, label: label, token: "drx_read_" + freshId(32), createdAt: t.createdAt)
    }
    public func revokeToken(_ id: String) async throws {
        try await pause()
        guard let i = state.tokens.firstIndex(where: { $0.id == id }) else { throw ApiError(404, "not_found", "No token \(id)") }
        state.tokens.remove(at: i)
    }

    public func unconfirmed(_ which: UnconfirmedState, accountId: String?, cursor: String?, limit: Int) async throws -> UnconfirmedPage {
        try await pause()
        let all = state.unconfirmed.filter { (accountId == nil || $0.accountId == accountId) && (which == .all || $0.isOpen == (which == .open)) }
        let (items, next) = page(all, cursor, limit)
        return UnconfirmedPage(items: items, nextCursor: next)
    }
    private func movement(_ id: String) throws -> Int {
        guard let i = state.unconfirmed.firstIndex(where: { $0.id == id }) else { throw ApiError(404, "not_found", "No unconfirmed entry \(id)") }
        return i
    }
    public func confirm(_ id: String, with e2eId: String) async throws -> UnconfirmedEntry {
        try await pause()
        let i = try movement(id), u = state.unconfirmed[i]
        if let by = u.confirmedBy { throw ApiError(409, "conflict", "This movement is already confirmed by \(by)") }
        guard let e = state.entries.first(where: { $0.e2eId == e2eId && $0.accountId == u.accountId }) else { throw ApiError(409, "conflict", "No history entry \(e2eId) on this account") }
        guard e.direction == u.direction, e.amountCents == u.amountCents else { throw ApiError(409, "conflict", "The entry's direction or amount differs from this movement") }
        guard !state.unconfirmed.contains(where: { $0.confirmedBy == e2eId && $0.accountId == u.accountId }) else { throw ApiError(409, "conflict", "Entry \(e2eId) already confirms another movement") }
        link(i, e)
        return state.unconfirmed[i]
    }
    public func unlink(_ id: String) async throws -> UnconfirmedEntry {
        try await pause()
        let i = try movement(id)
        guard !state.unconfirmed[i].isOpen else { throw ApiError(409, "conflict", "This movement is not linked to an entry") }
        reopen(i)
        return state.unconfirmed[i]
    }
    public func removeEntry(_ e2eId: String, accountId: String) async throws {
        try await pause()
        guard let i = state.entries.firstIndex(where: { $0.e2eId == e2eId && $0.accountId == accountId }) else { throw ApiError(404, "not_found", "No entry \(e2eId) on account \(accountId)") }
        state.raw[state.entries.remove(at: i).id] = nil
        // A movement this entry had confirmed is open again.
        for i in state.unconfirmed.indices where state.unconfirmed[i].confirmedBy == e2eId && state.unconfirmed[i].accountId == accountId { reopen(i) }
    }
    private func link(_ i: Int, _ e: PixEntry) { state.unconfirmed[i].confirmedBy = e.e2eId; state.unconfirmed[i].confirmedAt = clock() }
    private func reopen(_ i: Int) { state.unconfirmed[i].confirmedBy = nil; state.unconfirmed[i].confirmedAt = nil }

    /// The contract's automatic match: same account, direction, amount and day; the closest in time; a tie matches nothing.
    private func autoMatch(_ e: PixEntry) -> Int? {
        let near = state.unconfirmed.indices.filter { i in
            let u = state.unconfirmed[i]
            return u.isOpen && u.accountId == e.accountId && u.direction == e.direction && u.amountCents == e.amountCents
                && Day(u.occurredAt) == Day(e.occurredAt) && Self.documentsAgree(u.counterparty?.document, e.counterparty?.document)
        }.map { ($0, abs(state.unconfirmed[$0].occurredAt.timeIntervalSince(e.occurredAt))) }.sorted { $0.1 < $1.1 }
        guard let best = near.first, near.count == 1 || near[1].1 > best.1 else { return nil }
        return best.0
    }

    public func ingestReceipt(_ accountId: String, _ receipt: Receipt, direction: Direction?, dryRun: Bool) async throws -> IngestResponse {
        try await pause()
        let account = state.accounts[try index(accountId)]
        guard receipt.text.utf8.count <= PdfReceipt.maxTextBytes else { throw ApiError(413, "payload_too_large", "Receipt text over 64 KB") }
        guard let p = ReceiptText.parse(receipt.text, direction) else { throw ApiError(422, "unparseable_receipt", "No Pix id, amount and date could be found in this receipt") }
        let at = state.entries.firstIndex { $0.e2eId == p.e2eId && $0.accountId == accountId }
        var entry = PixEntry(e2eId: p.e2eId, shortId: String(p.e2eId.suffix(8)), accountId: account.id, direction: p.direction, kind: p.e2eId.hasPrefix("D") ? .refund : .pix,
                             amountCents: p.amountCents, occurredAt: p.occurredAt, counterparty: p.counterparty, description: p.description, source: receipt.ocr ? .receiptOcr : .receipt)
        var status = IngestStatus.created
        if let at {
            let old = state.entries[at]
            if old.amountCents != p.amountCents || old.direction != p.direction { status = .rejected } else {
                status = old.description == nil && p.description != nil ? .merged : .duplicate
                entry = old
                if status == .merged { entry.description = p.description }
            }
        }
        let match = status == .created ? autoMatch(entry) : nil
        let confirms = match.map { state.unconfirmed[$0].id }
        if !dryRun, status != .rejected {
            if let at { state.entries[at] = entry } else {
                entry.ingestedAt = clock()
                state.entries.append(entry)
                state.entries.sort(by: SampleState.newestFirst)
                state.raw[entry.id] = .object([.init(key: "text", value: .string(receipt.text))] + (receipt.ocr ? [.init(key: "ocr", value: .literal("true"))] : []))
                if let match { link(match, entry) }
            }
            state.ingestedAt[accountId] = clock()
        }
        if dryRun { entry.ingestedAt = nil }
        func one(_ s: IngestStatus) -> Int { status == s ? 1 : 0 }
        return IngestResponse(
            results: [IngestItemResult(e2eId: p.e2eId, status: status, reason: status == .rejected ? "conflict" : nil, entry: entry, repaired: p.repaired, confirms: confirms)],
            created: one(.created), duplicate: one(.duplicate), merged: one(.merged), unconfirmed: 0, rejected: one(.rejected))
    }

    private func index(_ id: String) throws -> Int {
        guard let i = state.accounts.firstIndex(where: { $0.id == id }) else { throw ApiError(404, "not_found", "No account \(id)") }
        return i
    }
    private func withStats(_ a: Account) -> Account {
        var a = a
        a.pixCount = state.entries.filter { $0.accountId == a.id }.count
        a.unconfirmedCount = state.unconfirmed.filter { $0.accountId == a.id && $0.isOpen }.count
        a.lastIngestAt = state.ingestedAt[a.id]
        return a
    }

    static func matches(_ e: PixEntry, _ f: PixFilter) -> Bool {
        if let d = f.direction, e.direction != d { return false }
        if let k = f.kind, e.kind != k { return false }
        if let a = f.accountId, e.accountId != a { return false }
        if let m = f.minCents, e.amountCents < m { return false }
        if let m = f.maxCents, e.amountCents > m { return false }
        if f.from != nil || f.to != nil {
            let d = Day(e.occurredAt)
            if let from = f.from, d < from { return false }
            if let to = f.to, d > to { return false }
        }
        guard let q = f.q?.trimmed.nonEmpty.map(ReceiptText.fold) else { return true }
        let cp = e.counterparty
        return [cp?.name, cp?.document, cp?.key, e.description, e.txid, e.e2eId].contains { $0.map { ReceiptText.fold($0).contains(q) } ?? false }
    }

    /// Documents agree unless their visible characters contradict: punctuation is dropped, masks (`*`, `•`, and `X` in a
    /// CPF) match anything, different lengths cannot be compared, and a missing document never blocks.
    public static func documentsAgree(_ a: String?, _ b: String?) -> Bool {
        func clean(_ d: String) -> [Character] { d.uppercased().filter { !"./-".contains($0) && !$0.isWhitespace } }
        guard let x = a.map(clean), let y = b.map(clean), x.count == y.count else { return true }
        func wild(_ c: Character) -> Bool { !(c.isDigit || ("A"..."Z").contains(c)) || (x.count == 11 && c == "X") }
        return zip(x, y).allSatisfy { wild($0) || wild($1) || $0 == $1 }
    }

    /// Some of the Banco Central's participants.
    static let banks = [
        Bank(ispb: "00000000", name: "BCO DO BRASIL S.A.", shortName: "Banco do Brasil"),
        Bank(ispb: "00360305", name: "CAIXA ECONOMICA FEDERAL", shortName: "Caixa"),
        Bank(ispb: "00416968", name: "BANCO INTER", shortName: "Inter"),
        Bank(ispb: "01181521", name: "BCO COOPERATIVO SICREDI S.A.", shortName: "Sicredi"),
        Bank(ispb: "02038232", name: "BANCO SICOOB S.A.", shortName: "Sicoob"),
        Bank(ispb: "08561701", name: "PAGSEGURO INTERNET IP S.A.", shortName: "PagBank"),
        Bank(ispb: "10573521", name: "MERCADO PAGO IP LTDA.", shortName: "Mercado Pago"),
        Bank(ispb: "18236120", name: "NU PAGAMENTOS - IP", shortName: "Nubank"),
        Bank(ispb: "22896431", name: "PICPAY", shortName: "PicPay"),
        Bank(ispb: "30306294", name: "BCO BTG PACTUAL S.A.", shortName: "BTG Pactual"),
        Bank(ispb: "31872495", name: "BCO C6 S.A.", shortName: "C6 Bank"),
        Bank(ispb: "60701190", name: "ITAÚ UNIBANCO S.A.", shortName: "Itaú"),
        Bank(ispb: "60746948", name: "BCO BRADESCO S.A.", shortName: "Bradesco"),
        Bank(ispb: "90400888", name: "BCO SANTANDER (BRASIL) S.A.", shortName: "Santander"),
    ]
}

struct SampleState {
    var owner: Owner
    var accounts: [Account] = []
    var entries: [PixEntry] = []
    var raw: [String: JSONText] = [:]
    var ingestedAt: [String: Date] = [:]
    var tokens: [TokenInfo] = []
    var unconfirmed: [UnconfirmedEntry] = []

    static func newestFirst(_ a: PixEntry, _ b: PixEntry) -> Bool {
        a.occurredAt != b.occurredAt ? a.occurredAt > b.occurredAt : a.id < b.id
    }

    init(now: Date) {
        var dice = Dice(state: 20_261_207)
        let today = Day(now), created = today.plus(days: -120).at(0), cpf = "12345678909"
        owner = Owner(id: "own_sample", document: cpf, documentType: "cpf", name: "Fulano de Tal", createdAt: created)
        func account(_ id: String, _ ispb: String, _ bank: String, _ branch: String?, _ number: String, _ label: String, _ c: Connector) -> Account {
            Account(id: "acc_sample_" + id, ispb: ispb, bankName: bank, branch: branch, number: number, label: label, holderDocument: cpf, connector: c, createdAt: created)
        }
        let nubank = account("nubank", "18236120", "NU PAGAMENTOS - IP", "0001", "1234567-8", "Nubank pessoal", .receipt)
        let itau = account("itau", "60701190", "ITAÚ UNIBANCO S.A.", "0745", "12345-6", "Itaú salário", .openFinance)
        let inter = account("inter", "00416968", "BANCO INTER", "0001", "9876543-2", "Inter reserva", .api)
        let mp = account("mp", "10573521", "MERCADO PAGO IP LTDA.", nil, "88990011-2", "Loja (vendas)", .bcbPixWebhook)
        accounts = [nubank, itau, inter, mp]

        let bradesco = ("60746948", "BCO BRADESCO S.A."), bb = ("00000000", "BCO DO BRASIL S.A."), caixa = ("00360305", "CAIXA ECONOMICA FEDERAL")
        let people = [
            Counterparty("MARIA DA SILVA", "***.123.456-**", "60701190", "ITAÚ UNIBANCO S.A."),
            Counterparty("JOÃO PEREIRA SANTOS", "***.987.654-**", "18236120", "NU PAGAMENTOS - IP", "joao.pereira@email.com"),
            Counterparty("ANA CAROLINA SOUZA", "***.456.789-**", bb.0, bb.1),
            Counterparty("RAFAEL OLIVEIRA", "***.321.654-**", "31872495", "BCO C6 S.A.", "+5511987654321"),
        ]
        let ifood = Counterparty("IFOOD.COM AGENCIA DE RESTAURANTES ONLINE S.A.", "14.380.200/0001-21", bradesco.0, bradesco.1)
        let market = Counterparty("SUPERMERCADO BOA COMPRA LTDA", "45.678.901/0001-23", caixa.0, caixa.1)
        let shops: [(Counterparty, Range<Int>, String?)] = [
            (Counterparty("PADARIA PÃO DOURADO LTDA", "12.345.678/0001-95", "08561701", "PAGSEGURO INTERNET IP S.A."), 900..<4800, nil),
            (ifood, 2800..<13500, "pedido iFood"),
            (Counterparty("UBER DO BRASIL TECNOLOGIA LTDA.", "17.895.646/0001-87", "60701190", "ITAÚ UNIBANCO S.A."), 1200..<6400, nil),
            (market, 6500..<48000, nil),
            (Counterparty("DROGARIA SÃO PAULO S.A.", "61.412.110/0001-55", bradesco.0, bradesco.1), 1500..<18000, nil),
            (Counterparty(nil, nil, "10573521", "MERCADO PAGO IP LTDA.", "a3c1f2e4-5b6d-4e7f-8a9b-0c1d2e3f4a5b"), 2000..<9000, nil),
        ]
        let employer = Counterparty("EMPRESA EXEMPLO TECNOLOGIA LTDA", "11.222.333/0001-81", bradesco.0, bradesco.1)
        let condo = Counterparty("CONDOMÍNIO EDIFÍCIO AURORA", "98.765.432/0001-10", bb.0, bb.1, "98765432000110")
        let energy = Counterparty("ENEL DISTRIBUIÇÃO SÃO PAULO", "61.695.227/0001-93", "90400888", "BCO SANTANDER (BRASIL) S.A.")
        let buyers = [
            Counterparty("LUCAS MARTINS", "***.234.567-**", "18236120", "NU PAGAMENTOS - IP"), Counterparty("BEATRIZ COSTA", "***.876.543-**", "22896431", "PICPAY"),
            Counterparty("CARLOS EDUARDO LIMA", "***.345.678-**", "00416968", "BANCO INTER"), Counterparty("FERNANDA ALVES", nil, "31872495", "BCO C6 S.A."),
        ]
        func me(_ bank: Account) -> Counterparty { Counterparty("FULANO DE TAL", "***.456.789-**", bank.ispb, bank.bankName) }

        var made: [PixEntry] = []
        func when(_ day: Day, _ h: Int, _ m: Int) -> Date? {
            let t = day.at(h, m, Int.random(in: 0..<60, using: &dice))
            return t > now ? nil : t
        }
        func e2e(_ prefix: String, _ agent: String, _ t: Date) -> String { prefix + agent + Dates.stamp(t) + dice.id(11) }
        @discardableResult
        func add(_ a: Account, _ d: Direction, _ cents: Int, _ t: Date, _ cp: Counterparty, _ note: String? = nil, id: String? = nil, kind: Kind = .pix,
                 refundOf: String? = nil, txid: String? = nil, source: Source? = nil) -> String {
            let id = id ?? e2e(kind == .refund ? "D" : "E", d == .out ? a.ispb : cp.ispb ?? "00000000", t)
            made.append(PixEntry(e2eId: id, shortId: String(id.suffix(8)), accountId: a.id, direction: d, kind: kind, amountCents: cents, occurredAt: t, counterparty: cp,
                                 txid: txid, description: note, refundOf: refundOf, source: source ?? Source(rawValue: a.connector.rawValue)!,
                                 ingestedAt: min(now, t.addingTimeInterval(Double(Int.random(in: 1..<240, using: &dice)) * 60))))
            return id
        }

        for back in 0...92 {
            let day = today.plus(days: -back)
            // Salary on the 5th, condo on the 8th, energy on the 12th: the regular rhythm of a month.
            if day.day == 5, let t = when(day, 8, 3) { add(itau, .in, 780_000, t, employer, "SALARIO", txid: "FOLHA" + day.iso.filter(\.isDigit)) }
            if day.day == 8, let t = when(day, 9, 41) { add(itau, .out, 92_000, t, condo, "condomínio") }
            if day.day == 12, let t = when(day, 19, 7) { add(nubank, .out, 18_000 + Int.random(in: 0..<9000, using: &dice), t, energy, "conta de luz") }
            if day.day == 6 || day.day == 20, let t = when(day, 10, 15) {
                let cents = 150_000 + Int.random(in: 0..<4, using: &dice) * 25_000
                let id = add(itau, .out, cents, t, me(nubank), "reserva")
                add(nubank, .in, cents, t, me(itau), "reserva", id: id)
            }
            for _ in 0..<Int.random(in: 0..<4, using: &dice) {
                let (cp, range, note) = shops.randomElement(using: &dice)!
                let a = Int.random(in: 0..<4, using: &dice) == 0 ? inter : nubank
                if let t = when(day, Int.random(in: 7..<23, using: &dice), Int.random(in: 0..<60, using: &dice)) { add(a, .out, Int.random(in: range, using: &dice), t, cp, note) }
            }
            if Int.random(in: 0..<5, using: &dice) == 0 {
                let p = people.randomElement(using: &dice)!, out = Bool.random(using: &dice)
                let note = ["almoço", "racha da conta", "presente", nil, "aluguel do salão", nil].randomElement(using: &dice)!
                if let t = when(day, Int.random(in: 9..<22, using: &dice), Int.random(in: 0..<60, using: &dice)) {
                    add(nubank, out ? .out : .in, Int.random(in: 2..<30, using: &dice) * 500, t, p, note)
                }
            }
            if Int.random(in: 0..<3, using: &dice) == 0 {
                let b = buyers.randomElement(using: &dice)!
                if let t = when(day, Int.random(in: 8..<21, using: &dice), Int.random(in: 0..<60, using: &dice)) {
                    add(mp, .in, Int.random(in: 39..<260, using: &dice) * 100 + 90, t, b, txid: "VENDA" + dice.id(10).uppercased())
                }
            }
            if back == 3, let t = when(day, 12, 20) {
                let original = add(nubank, .out, 6890, t, ifood, "pedido iFood (cancelado)")
                add(nubank, .in, 6890, t.addingTimeInterval(47 * 60), ifood, "devolução: pedido cancelado", kind: .refund, refundOf: original)
            }
            if back == 15, let t = when(day, 16, 2) {
                let sale = add(mp, .in, 15_990, t, buyers[0], txid: "VENDA9KX2P0QZ7B")
                add(mp, .out, 15_990, t.addingTimeInterval(7200), buyers[0], "produto devolvido", kind: .refund, refundOf: sale)
            }
            // A receipt shared as a screenshot: its text was recognized on the phone.
            if back == 1, let t = when(day, 13, 34) { add(nubank, .out, 4250, t, people[3], "almoço", source: .receiptOcr) }
            // Started through an Open Finance payment initiator: the id names the initiator's CNPJ root, not a bank.
            if back == 9, let t = when(day, 18, 47) { add(itau, .out, 31_480, t, market, "compra online", id: e2e("E", "12ABC345", t)) }
        }
        made.sort(by: Self.newestFirst)
        entries = made
        for e in made {
            raw[e.id] = Self.raw(e, accounts.first { $0.id == e.accountId }!)
            if let i = e.ingestedAt { ingestedAt[e.accountId] = max(i, ingestedAt[e.accountId] ?? i) }
        }
        tokens = [TokenInfo(id: "tok_sample_agent", scope: "read", label: "Claude (finanças)", createdAt: created.addingTimeInterval(30 * 86400), lastUsedAt: now.addingTimeInterval(-3 * 3600))]

        // Open Finance rows of the Itaú account: that API reports them without their Pix id.
        var waiting: [UnconfirmedEntry] = []
        func movement(_ d: Direction, _ cents: Int, _ t: Date, _ cp: Counterparty, by: String? = nil) {
            guard t <= now else { return }
            waiting.append(UnconfirmedEntry(
                id: "unc_" + dice.id(12), accountId: itau.id, externalId: dice.id(24).uppercased(), direction: d, amountCents: cents, occurredAt: t, counterparty: cp,
                description: d == .in ? "Pix recebido" : "Pix enviado", source: .openFinance, ingestedAt: min(now, t.addingTimeInterval(6 * 3600)),
                confirmedBy: by, confirmedAt: by == nil ? nil : min(now, t.addingTimeInterval(86400))))
        }
        movement(.out, 21_490, today.plus(days: -2).at(19, 20, 11), Counterparty(nil, "45678901000123", caixa.0, caixa.1))
        movement(.in, 35_000, today.plus(days: -5).at(11, 4, 52), Counterparty(nil, "98765432100", "18236120", "NU PAGAMENTOS - IP"))
        // The bank booked the condo just after midnight, a day later than the receipt says, so it could not be matched by
        // itself: a case for "Link to an entry".
        let sent = made.filter { $0.accountId == itau.id && $0.direction == .out }
        if let paid = sent.first(where: { $0.amountCents == 92_000 }) {
            movement(.out, 92_000, Day(paid.occurredAt).plus(days: 1).at(0, 12, 40), Counterparty(nil, "98765432000110", bb.0, bb.1))
        }
        if let e = sent.first(where: { $0.amountCents != 92_000 && $0.occurredAt < now.addingTimeInterval(-10 * 86400) }) {
            movement(.out, e.amountCents, e.occurredAt.addingTimeInterval(40), Counterparty(nil, cpf, itau.ispb, itau.bankName), by: e.e2eId)
        }
        unconfirmed = waiting.sorted { $0.occurredAt > $1.occurredAt }
    }

    /// What each connector would have stored for an entry.
    static func raw(_ e: PixEntry, _ a: Account) -> JSONText {
        func object(_ pairs: [(String, JSONText?)]) -> JSONText { .object(pairs.compactMap { k, v in v.map { .init(key: k, value: $0) } }) }
        let reais = JSONText.string("\(e.amountCents / 100).\(pad(e.amountCents % 100))")
        switch e.source {
        case .receipt, .receiptOcr:
            return object([("text", .string(ReceiptText.render(e, a))), ("ocr", e.source == .receiptOcr ? .literal("true") : nil)])
        case .openFinance:
            return object([
                ("transactionId", .string(e.e2eId.suffix(20).uppercased())), ("completedAuthorisedPaymentType", .string("TRANSACAO_EFETIVADA")),
                ("creditDebitType", .string(e.direction == .in ? "CREDITO" : "DEBITO")), ("transactionName", .string(e.direction == .in ? "Pix recebido" : "Pix enviado")),
                ("type", .string("PIX")), ("transactionAmount", object([("amount", reais), ("currency", .string("BRL"))])),
                ("transactionDateTime", .string(Dates.iso(e.occurredAt))), ("partieCnpjCpf", e.counterparty?.document.map { .string($0.filter(\.isDigit)) }),
                ("partiePersonType", .string((e.counterparty?.document?.count ?? 0) > 14 ? "PESSOA_JURIDICA" : "PESSOA_NATURAL")),
            ])
        case .bcbPixWebhook:
            return object([
                ("endToEndId", .string(e.refundOf ?? e.e2eId)), ("txid", e.txid.map { .string($0) }), ("valor", reais), ("horario", .string(Dates.iso(e.occurredAt))),
                ("chave", .string("loja@drex.example")),
                ("devolucoes", e.kind == .refund ? .array([object([("id", .string("DEV" + e.shortId.uppercased())), ("rtrId", .string(e.e2eId)), ("valor", reais), ("status", .string("DEVOLVIDO"))])]) : nil),
            ])
        case .api:
            guard case .object(let pairs) = SampleExport.json(e) else { return .object([]) }
            return .object(pairs.filter { !["short_id", "account_id", "source", "ingested_at"].contains($0.key) })
        }
    }
}

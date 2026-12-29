import Foundation

// The objects of docs/CONTRACT.md. Decoding tolerates fields added later; requests leave out what is nil.

public enum Direction: String, Codable, Hashable, Sendable { case `in`, out }
public enum Kind: String, Codable, Hashable, Sendable { case pix, refund }

/// How the owner intends to feed an account. Informational: every ingest endpoint works for every account.
public enum Connector: String, Codable, Hashable, CaseIterable, Sendable {
    case api, bcbPixWebhook = "bcb_pix_webhook", openFinance = "open_finance", receipt
}

/// The endpoint that created an entry; `receipt_ocr` when the receipt text was read from an image.
public enum Source: String, Codable, Hashable, Sendable {
    case api, bcbPixWebhook = "bcb_pix_webhook", openFinance = "open_finance", receipt, receiptOcr = "receipt_ocr"
}

public struct Owner: Codable, Hashable, Sendable {
    public var id: String, document: String, documentType: String, name: String, createdAt: Date
}

public struct Account: Codable, Hashable, Identifiable, Sendable {
    public var id: String, ispb: String
    public var bankName: String? = nil, branch: String? = nil, number: String? = nil, label: String? = nil
    public var holderDocument: String, connector: Connector, createdAt: Date
    public var disconnectedAt: Date? = nil, lastIngestAt: Date? = nil
    public var pixCount: Int? = nil, unconfirmedCount: Int? = nil

    public var isConnected: Bool { disconnectedAt == nil }
    public var name: String { label ?? bankName ?? ispb }
    public var ref: AccountRef { AccountRef(id: id, ispb: ispb, bankName: bankName, branch: branch, number: number, label: label) }
}

/// The account as nested in `GET /v1/pix/{id}` entries and export lines.
public struct AccountRef: Codable, Hashable, Sendable {
    public var id: String
    public var ispb: String? = nil, bankName: String? = nil, branch: String? = nil, number: String? = nil, label: String? = nil

    public init(id: String, ispb: String? = nil, bankName: String? = nil, branch: String? = nil, number: String? = nil, label: String? = nil) {
        self.id = id; self.ispb = ispb; self.bankName = bankName; self.branch = branch; self.number = number; self.label = label
    }
}

public struct Counterparty: Codable, Hashable, Sendable {
    public var name: String? = nil, document: String? = nil, ispb: String? = nil, bankName: String? = nil, key: String? = nil

    public init(_ name: String?, _ document: String? = nil, _ ispb: String? = nil, _ bankName: String? = nil, _ key: String? = nil) {
        self.name = name; self.document = document; self.ispb = ispb; self.bankName = bankName; self.key = key
    }
}

public struct PixEntry: Codable, Hashable, Identifiable, Sendable {
    public var e2eId: String, shortId: String, accountId: String
    public var direction: Direction, kind: Kind, amountCents: Int, occurredAt: Date
    public var counterparty: Counterparty? = nil, txid: String? = nil, description: String? = nil, refundOf: String? = nil
    public var source: Source
    /// Absent on the `entry` of an ingest dry run: nothing was written yet.
    public var ingestedAt: Date? = nil

    /// A transfer between the owner's own accounts is two entries with one Pix id.
    public var id: String { e2eId + "|" + accountId }
    public var who: String? { counterparty?.name ?? counterparty?.key ?? counterparty?.document }
}

public struct PixDetail: Hashable, Sendable {
    public var entry: PixEntry
    public var raw: JSONText? = nil
    public var account: AccountRef? = nil
    /// What Open Finance knew about the same Pix, read through the confirmation link.
    public var linked: UnconfirmedEntry? = nil
}

public struct PixPage: Codable, Sendable { public var items: [PixEntry]; public var nextCursor: String? = nil }

public struct Bank: Codable, Hashable, Identifiable, Sendable {
    public var ispb: String, name: String; public var shortName: String? = nil
    public init(ispb: String, name: String, shortName: String? = nil) { self.ispb = ispb; self.name = name; self.shortName = shortName }
    public var id: String { ispb }
    public var displayName: String { shortName ?? name }
}

public struct SummaryGroup: Codable, Hashable, Sendable { public var key: String, inCents: Int, outCents: Int, count: Int }
public struct SummaryTotal: Codable, Hashable, Sendable {
    public var inCents: Int, outCents: Int, count: Int
    public var netCents: Int { inCents - outCents }
}
public struct Summary: Codable, Hashable, Sendable { public var groups: [SummaryGroup], total: SummaryTotal }

public enum IngestStatus: String, Codable, Sendable { case created, duplicate, merged, unconfirmed, rejected }

public struct IngestItemResult: Codable, Sendable {
    public var e2eId: String? = nil; public var status: IngestStatus; public var reason: String? = nil, message: String? = nil, id: String? = nil, confirmedBy: String? = nil
    /// The entry written, or that would be written on a dry run.
    public var entry: PixEntry? = nil
    /// The server corrected an obvious misread character in the id; the id deserves a second look.
    public var repaired: Bool? = nil
    /// The unconfirmed movement this new entry confirmed (or would confirm, on a dry run).
    public var confirms: String? = nil
}

public struct IngestResponse: Codable, Sendable {
    public var results: [IngestItemResult], created: Int, duplicate: Int, merged: Int; public var unconfirmed: Int? = nil; public var rejected: Int
}

/// A movement reported by a source that cannot supply its Pix id: a to-do until a receipt or webhook confirms it.
public struct UnconfirmedEntry: Codable, Hashable, Identifiable, Sendable {
    public var id: String, accountId: String, externalId: String, direction: Direction, amountCents: Int, occurredAt: Date
    public var counterparty: Counterparty? = nil, description: String? = nil; public var source: Source; public var ingestedAt: Date? = nil
    public var confirmedBy: String? = nil, confirmedAt: Date? = nil
    public var isOpen: Bool { confirmedBy == nil }
}

public struct UnconfirmedPage: Codable, Sendable { public var items: [UnconfirmedEntry]; public var nextCursor: String? = nil }
public enum UnconfirmedState: String, Sendable { case open, confirmed, all }

public struct TokenInfo: Codable, Hashable, Identifiable, Sendable {
    public var id: String, scope: String; public var label: String? = nil; public var createdAt: Date; public var lastUsedAt: Date? = nil
}
public struct CreatedToken: Codable, Sendable { public var id: String, scope: String; public var label: String? = nil; public var token: String, createdAt: Date }
public struct CreatedOwner: Codable, Sendable { public var owner: Owner, token: String }
public struct CreatedAccount: Codable, Sendable { public var account: Account, ingestToken: String, webhookUrl: String }
public struct IngestCredentials: Codable, Sendable {
    public var ingestToken: String, webhookUrl: String
    public init(token: String, webhook: String) { ingestToken = token; webhookUrl = webhook }
}

public struct NewAccount: Codable, Sendable {
    public var ispb: String; public var branch: String? = nil, number: String? = nil, label: String? = nil; public var holderDocument: String; public var connector: Connector? = nil
    public init(ispb: String, branch: String? = nil, number: String? = nil, label: String? = nil, holderDocument: String, connector: Connector? = nil) {
        self.ispb = ispb; self.branch = branch; self.number = number; self.label = label; self.holderDocument = holderDocument; self.connector = connector
    }
}

/// A receipt as sent to the server, always as text: the server never receives a file.
/// `ocr` marks recognized text, so the entry is stored with `source = receipt_ocr`.
public struct Receipt: Hashable, Sendable {
    public var text: String, ocr: Bool
    public init(text: String, ocr: Bool) { self.text = text; self.ocr = ocr }
}

struct Items<T: Codable>: Codable { var items: [T] }
struct ReceiptBody: Codable { var text: String; var direction: Direction? = nil, ocr: Bool? = nil }

/// The contract's shared read filters. Dates are civil days in America/Sao_Paulo, both ends included.
public struct PixFilter: Hashable, Sendable {
    public var direction: Direction? = nil, kind: Kind? = nil, accountId: String? = nil, from: Day? = nil, to: Day? = nil, minCents: Int? = nil, maxCents: Int? = nil, q: String? = nil

    public init(direction: Direction? = nil, kind: Kind? = nil, accountId: String? = nil, from: Day? = nil, to: Day? = nil,
                minCents: Int? = nil, maxCents: Int? = nil, q: String? = nil) {
        self.direction = direction; self.kind = kind; self.accountId = accountId; self.from = from; self.to = to
        self.minCents = minCents; self.maxCents = maxCents; self.q = q
    }

    public var query: [(String, String)] {
        let all: [(String, String?)] = [
            ("direction", direction?.rawValue), ("kind", kind?.rawValue), ("account_id", accountId),
            ("from", from?.iso), ("to", to?.iso), ("min_cents", minCents.map(String.init)), ("max_cents", maxCents.map(String.init)),
            ("q", q?.trimmed.nonEmpty),
        ]
        return all.compactMap { k, v in v.map { (k, $0) } }
    }
    /// Filters set in the filter sheet; search is shown separately.
    public var sheetCount: Int {
        [direction != nil, kind != nil, accountId != nil, from != nil || to != nil, minCents != nil, maxCents != nil].filter { $0 }.count
    }
    public var isEmpty: Bool { query.isEmpty }
}

public enum ExportFormat: String, CaseIterable, Sendable { case jsonl, csv, json, sqlite }
public enum GroupBy: String, Sendable { case month, day, account, counterparty, direction }

/// A contract error, or a transport failure mapped to one (`network_error`, `http_<status>`).
public struct ApiError: Error, Equatable, Sendable {
    public var status: Int, code: String, message: String
    public var candidates: [String]? = nil
    /// `details.reason`, when the server names one.
    public var reason: String? = nil

    public init(_ status: Int, _ code: String, _ message: String = "", candidates: [String]? = nil, reason: String? = nil) {
        self.status = status; self.code = code; self.message = message; self.candidates = candidates; self.reason = reason
    }
    /// The receipt was read, but it does not show which side is the owner: ask, and send it again.
    public var needsDirection: Bool { code == "unparseable_receipt" && reason == "direction_unknown" }

    public static func from(status: Int, body: String) -> ApiError {
        guard case .object? = JSONText(parsing: body), let e = JSONText(parsing: body)?["error"],
              let code = e["code"]?.string, let message = e["message"]?.string
        else { return ApiError(status, "http_\(status)", "HTTP \(status)") }
        let details = e["details"]
        var ids: [String]?
        if case .array(let list)? = details?["candidates"] { ids = list.compactMap(\.string) }
        return ApiError(status, code, message, candidates: ids, reason: details?["reason"]?.string)
    }
}

/// Everything the app reads and writes, in contract terms: the network client or the sample data.
public protocol PixRepository: AnyObject, Sendable {
    /// The in-app sample; the UI badges every screen.
    var isSample: Bool { get }
    /// The address agents and webhooks should use, without a trailing slash.
    var baseUrl: String { get }

    func owner() async throws -> Owner
    func deleteOwner() async throws
    func accounts() async throws -> [Account]
    func createAccount(_ new: NewAccount) async throws -> CreatedAccount
    func rotateToken(_ accountId: String) async throws -> IngestCredentials
    /// Revokes the ingest token; history stays. With `purge` the account and all its entries are erased.
    func disconnectAccount(_ accountId: String, purge: Bool) async throws
    func banks(_ q: String) async throws -> [Bank]
    func pix(_ filter: PixFilter, cursor: String?, limit: Int) async throws -> PixPage
    /// Removes one entry a faulty source wrote. A movement it had confirmed becomes open again.
    func removeEntry(_ e2eId: String, accountId: String) async throws
    /// One Pix id, whole or its last 6 or more characters: one entry, or two for an own-account transfer.
    func pixDetail(_ id: String) async throws -> [PixDetail]
    func summary(_ filter: PixFilter, by: GroupBy) async throws -> Summary
    func export(_ filter: PixFilter, format: ExportFormat, includeRaw: Bool, to file: URL) async throws
    func tokens() async throws -> [TokenInfo]
    func createReadToken(_ label: String) async throws -> CreatedToken
    func revokeToken(_ id: String) async throws
    func unconfirmed(_ state: UnconfirmedState, accountId: String?, cursor: String?, limit: Int) async throws -> UnconfirmedPage
    func confirm(_ id: String, with e2eId: String) async throws -> UnconfirmedEntry
    func unlink(_ id: String) async throws -> UnconfirmedEntry
    /// With `dryRun` the receipt is parsed and validated without storing.
    func ingestReceipt(_ accountId: String, _ receipt: Receipt, direction: Direction?, dryRun: Bool) async throws -> IngestResponse
}

extension String {
    var trimmed: String { trimmingCharacters(in: .whitespacesAndNewlines) }
    public var nonEmpty: String? { isEmpty ? nil : self }
}

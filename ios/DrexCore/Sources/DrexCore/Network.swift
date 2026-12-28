import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

public enum Wire {
    public static let decoder: JSONDecoder = {
        let d = JSONDecoder()
        d.keyDecodingStrategy = .convertFromSnakeCase
        d.dateDecodingStrategy = .custom { decoder in
            let c = try decoder.singleValueContainer(), s = try c.decode(String.self)
            guard let date = Dates.parse(s) else { throw DecodingError.dataCorruptedError(in: c, debugDescription: "not RFC 3339") }
            return date
        }
        return d
    }()
    public static let encoder: JSONEncoder = {
        let e = JSONEncoder()
        e.keyEncodingStrategy = .convertToSnakeCase
        e.dateEncodingStrategy = .custom { date, encoder in var c = encoder.singleValueContainer(); try c.encode(Dates.iso(date)) }
        e.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
        return e
    }()

    public static func details(_ data: Data) throws -> [PixDetail] {
        struct Extra: Decodable { var account: AccountRef?, linkedUnconfirmed: UnconfirmedEntry? }
        struct Envelope<T: Decodable>: Decodable { var entries: [T] }
        let entries = try decoder.decode(Envelope<PixEntry>.self, from: data).entries
        let extras = try decoder.decode(Envelope<Extra>.self, from: data).entries
        // The payload is taken from the text itself, so its order and digits stay as they were received.
        var raws: [JSONText] = []
        if case .array(let list)? = JSONText(parsing: String(decoding: data, as: UTF8.self))?["entries"] { raws = list }
        return entries.indices.map { i in
            let raw = raws.indices.contains(i) ? raws[i]["raw"] : nil
            return PixDetail(entry: entries[i], raw: raw?.isNull == false ? raw : nil, account: extras[i].account, linked: extras[i].linkedUnconfirmed)
        }
    }
}

/// The DREX HTTP API with the owner token. Tokens never reach a log.
public final class NetworkRepository: PixRepository, @unchecked Sendable {
    public let isSample = false
    public let baseUrl: String
    private let token: String

    public init(baseUrl: String, token: String) { self.baseUrl = baseUrl; self.token = token }

    // Nothing is kept on disk: no cache, no cookies.
    private static let session: URLSession = {
        let c = URLSessionConfiguration.ephemeral
        c.timeoutIntervalForRequest = 60
        c.urlCache = nil
        c.httpShouldSetCookies = false
        return URLSession(configuration: c, delegate: Redirects(), delegateQueue: nil)
    }()

    /// The token goes only to the server it was given for: a redirect to another place is not followed.
    private final class Redirects: NSObject, URLSessionTaskDelegate {
        func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                        newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
            let from = task.originalRequest?.url, to = request.url
            completionHandler(from?.scheme == to?.scheme && from?.host == to?.host && from?.port == to?.port ? request : nil)
        }
    }

    /// Trims and checks an address a person typed: only `https`, as the owner token
    /// must not travel in the clear. `http` works for this same device, which the tests use.
    public static func normalize(_ input: String) -> String? {
        var s = input.trimmed
        while s.hasSuffix("/") { s.removeLast() }
        guard !s.isEmpty else { return nil }
        if !s.contains("://") { s = (isLoopback(String(s.prefix { $0 != "/" && $0 != ":" })) ? "http://" : "https://") + s }
        guard let u = URLComponents(string: s), let host = u.host, !host.isEmpty, u.query == nil, u.fragment == nil, u.user == nil,
              let scheme = u.scheme?.lowercased(), scheme == "https" || (scheme == "http" && isLoopback(host)) else { return nil }
        return s
    }

    static func isLoopback(_ host: String) -> Bool { host == "localhost" || host.range(of: #"^127(\.\d{1,3}){3}$"#, options: .regularExpression) != nil }

    private static func request(_ base: String, _ method: String, _ path: String, _ query: [(String, String)] = [], _ body: Data? = nil, token: String?) throws -> URLRequest {
        guard var c = URLComponents(string: base + "/v1/" + path) else { throw ApiError(0, "invalid_request", "Invalid server address") }
        if !query.isEmpty {
            // `+` means a space to servers that read forms, and URLComponents leaves it alone.
            let ok = CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~")
            c.percentEncodedQuery = query.map { "\($0.0)=\($0.1.addingPercentEncoding(withAllowedCharacters: ok) ?? "")" }.joined(separator: "&")
        }
        guard let url = c.url else { throw ApiError(0, "invalid_request", "Invalid server address") }
        var r = URLRequest(url: url)
        r.httpMethod = method
        r.setValue("application/json", forHTTPHeaderField: "Accept")
        if let token { r.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        if let body { r.httpBody = body; r.setValue("application/json; charset=utf-8", forHTTPHeaderField: "Content-Type") }
        return r
    }

    /// Stopping the task stops the call; anything else that goes wrong becomes an `ApiError`.
    private static func transport<T>(_ call: () async throws -> T) async throws -> T {
        do { return try await call() } catch {
            if error is CancellationError || (error as? URLError)?.code == .cancelled { throw CancellationError() }
            throw ApiError(0, "network_error", error.localizedDescription)
        }
    }
    private static func send(_ r: URLRequest) async throws -> Data {
        let (data, response) = try await transport { try await session.data(for: r) }
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(status) else { throw ApiError.from(status: status, body: String(decoding: data, as: UTF8.self)) }
        return data
    }
    private static func read<T>(_ data: Data, _ how: (Data) throws -> T) throws -> T {
        do { return try how(data) } catch { throw ApiError(200, "invalid_response", "Unexpected response from the server") }
    }

    private func call(_ method: String, _ path: String, _ query: [(String, String)] = [], _ body: Data? = nil) async throws -> Data {
        try await Self.send(Self.request(baseUrl, method, path, query, body, token: token))
    }
    private func get<T: Decodable>(_ path: String, _ query: [(String, String)] = []) async throws -> T {
        try Self.read(try await call("GET", path, query)) { try Wire.decoder.decode(T.self, from: $0) }
    }
    private func post<T: Decodable>(_ path: String, _ query: [(String, String)] = [], _ body: (some Encodable)?) async throws -> T {
        let sent = try body.map { try Wire.encoder.encode($0) } ?? Data("{}".utf8)
        return try Self.read(try await call("POST", path, query, sent)) { try Wire.decoder.decode(T.self, from: $0) }
    }

    /// Creates the owner. The admin token, when given, goes with this one request and is not kept.
    public static func createOwner(baseUrl: String, document: String, name: String, adminToken: String?) async throws -> CreatedOwner {
        let body = try Wire.encoder.encode(["document": document, "name": name])
        do {
            let data = try await send(request(baseUrl, "POST", "owners", [], body, token: adminToken?.trimmed.nonEmpty))
            return try read(data) { try Wire.decoder.decode(CreatedOwner.self, from: $0) }
        } catch let e as ApiError where e.status == 401 || e.status == 403 {
            throw ApiError(e.status, "admin_token_required", e.message)
        }
    }

    public func owner() async throws -> Owner { try await get("owner") }
    public func deleteOwner() async throws { _ = try await call("DELETE", "owner") }
    public func accounts() async throws -> [Account] { (try await get("accounts") as Items<Account>).items }
    public func createAccount(_ new: NewAccount) async throws -> CreatedAccount { try await post("accounts", [], new) }
    public func rotateToken(_ accountId: String) async throws -> IngestCredentials { try await post("accounts/\(accountId)/rotate-token", [], nil as String?) }
    public func disconnectAccount(_ accountId: String, purge: Bool) async throws {
        _ = try await call("DELETE", "accounts/\(accountId)", purge ? [("purge", "1")] : [])
    }
    public func banks(_ q: String) async throws -> [Bank] {
        (try await get("banks", q.trimmed.nonEmpty.map { [("q", $0)] } ?? []) as Items<Bank>).items
    }
    public func pix(_ filter: PixFilter, cursor: String?, limit: Int) async throws -> PixPage {
        try await get("pix", filter.query + [("limit", String(limit))] + (cursor.map { [("cursor", $0)] } ?? []))
    }
    public func removeEntry(_ e2eId: String, accountId: String) async throws { _ = try await call("DELETE", "pix/\(e2eId)", [("account_id", accountId)]) }
    public func pixDetail(_ id: String) async throws -> [PixDetail] { try Self.read(try await call("GET", "pix/\(id)"), Wire.details) }
    public func summary(_ filter: PixFilter, by: GroupBy) async throws -> Summary { try await get("summary", filter.query + [("group_by", by.rawValue)]) }
    public func export(_ filter: PixFilter, format: ExportFormat, includeRaw: Bool, to file: URL) async throws {
        let r = try Self.request(baseUrl, "GET", "export", filter.query + [("format", format.rawValue), ("include_raw", includeRaw ? "1" : "0")], token: token)
        let (temp, response) = try await Self.transport { try await Self.session.download(for: r) }
        defer { try? FileManager.default.removeItem(at: temp) }
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(status) else { throw ApiError.from(status: status, body: (try? String(contentsOf: temp, encoding: .utf8)) ?? "") }
        try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
        try? FileManager.default.removeItem(at: file)
        try FileManager.default.moveItem(at: temp, to: file)
    }
    public func tokens() async throws -> [TokenInfo] { (try await get("tokens") as Items<TokenInfo>).items }
    public func createReadToken(_ label: String) async throws -> CreatedToken { try await post("tokens", [], ["scope": "read", "label": label]) }
    public func revokeToken(_ id: String) async throws { _ = try await call("DELETE", "tokens/\(id)") }
    public func unconfirmed(_ state: UnconfirmedState, accountId: String?, cursor: String?, limit: Int) async throws -> UnconfirmedPage {
        let q: [(String, String?)] = [("state", state.rawValue), ("account_id", accountId), ("limit", String(limit)), ("cursor", cursor)]
        return try await get("unconfirmed", q.compactMap { k, v in v.map { (k, $0) } })
    }
    public func confirm(_ id: String, with e2eId: String) async throws -> UnconfirmedEntry { try await post("unconfirmed/\(id)/confirm", [], ["e2e_id": e2eId]) }
    public func unlink(_ id: String) async throws -> UnconfirmedEntry {
        try Self.read(try await call("DELETE", "unconfirmed/\(id)/confirm")) { try Wire.decoder.decode(UnconfirmedEntry.self, from: $0) }
    }
    public func ingestReceipt(_ accountId: String, _ receipt: Receipt, direction: Direction?, dryRun: Bool) async throws -> IngestResponse {
        try await post("ingest/receipt", [("account_id", accountId)] + (dryRun ? [("dry_run", "1")] : []),
                       ReceiptBody(text: receipt.text, direction: direction, ocr: receipt.ocr ? true : nil))
    }
}

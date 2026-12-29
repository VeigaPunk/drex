import Foundation
#if canImport(SQLite3)
import SQLite3
#endif

/// The four export formats for the sample data, in the shapes the contract gives for `GET /v1/export`.
struct SampleExport {
    var owner: Owner, accounts: [Account], entries: [PixEntry], unconfirmed: [UnconfirmedEntry], allUnconfirmed: [UnconfirmedEntry], raw: [String: JSONText]?

    static func json(_ value: some Encodable) -> JSONText {
        (try? Wire.encoder.encode(value)).flatMap { JSONText(parsing: String(decoding: $0, as: UTF8.self)) } ?? .literal("null")
    }

    private func line(_ e: PixEntry, withAccount: Bool) -> JSONText {
        guard case .object(var pairs) = Self.json(e) else { return .literal("null") }
        if withAccount, let a = accounts.first(where: { $0.id == e.accountId }) { pairs.append(.init(key: "account", value: Self.json(a.ref))) }
        if let r = raw?[e.id] { pairs.append(.init(key: "raw", value: r)) }
        return .object(pairs)
    }

    func write(to file: URL, _ format: ExportFormat, now: Date) throws {
        switch format {
        case .jsonl: try Data(entries.map { line($0, withAccount: true).compact + "\n" }.joined().utf8).write(to: file)
        case .json:
            let all = JSONText.object([
                .init(key: "owner", value: Self.json(owner)), .init(key: "accounts", value: Self.json(accounts)),
                .init(key: "pix", value: .array(entries.map { line($0, withAccount: false) })), .init(key: "unconfirmed", value: Self.json(unconfirmed)),
                .init(key: "exported_at", value: .string(Dates.iso(now))),
            ])
            try Data(all.compact.utf8).write(to: file)
        case .csv: try Data(csv().utf8).write(to: file)
        case .sqlite: try sqlite(file)
        }
    }

    func csv() -> String {
        let head = ["e2e_id", "short_id", "occurred_at", "direction", "kind", "amount_cents", "amount", "account_id", "account_label", "account_ispb",
                    "account_bank_name", "counterparty_name", "counterparty_document", "counterparty_ispb", "counterparty_bank_name", "counterparty_key",
                    "txid", "description", "refund_of", "source"]
        let rows = entries.map { e -> String in
            let a = accounts.first { $0.id == e.accountId }, cp = e.counterparty
            let row: [String?] = [e.e2eId, e.shortId, Dates.iso(e.occurredAt), e.direction.rawValue, e.kind.rawValue, String(e.amountCents),
                                  "\(e.amountCents / 100).\(pad(e.amountCents % 100))", e.accountId, a?.label, a?.ispb, a?.bankName, cp?.name, cp?.document,
                                  cp?.ispb, cp?.bankName, cp?.key, e.txid, e.description, e.refundOf, e.source.rawValue]
            return row.map(Self.cell).joined(separator: ",")
        }
        return ([head.joined(separator: ",")] + rows).joined(separator: "\n") + "\n"
    }
    /// A cell a spreadsheet would run as a formula (a payer's message can be anything) is defused with a quote.
    static func cell(_ value: String?) -> String {
        guard var v = value, let first = v.unicodeScalars.first else { return "" }
        if "=+-@\t\r".unicodeScalars.contains(first) { v = "'" + v }
        return v.unicodeScalars.contains { ",\"\n\r".unicodeScalars.contains($0) } ? "\"" + v.replacingOccurrences(of: "\"", with: "\"\"") + "\"" : v
    }

    private func sqlite(_ file: URL) throws {
        #if canImport(SQLite3)
        var db: OpaquePointer?
        defer { sqlite3_close(db) }
        func check(_ code: Int32) throws {
            guard code == SQLITE_OK || code == SQLITE_DONE else { throw ApiError(0, "export_failed", String(cString: sqlite3_errmsg(db))) }
        }
        try check(sqlite3_open(file.path, &db))
        func insert(_ table: String, _ row: [Any?]) throws {
            var s: OpaquePointer?
            defer { sqlite3_finalize(s) }
            try check(sqlite3_prepare_v2(db, "INSERT INTO \(table) VALUES (\(row.map { _ in "?" }.joined(separator: ",")))", -1, &s, nil))
            for (i, v) in row.enumerated() {
                switch v {
                case let n as Int: try check(sqlite3_bind_int64(s, Int32(i + 1), Int64(n)))
                case let t as String: try check(sqlite3_bind_text(s, Int32(i + 1), t, -1, unsafeBitCast(-1, to: sqlite3_destructor_type.self)))
                default: try check(sqlite3_bind_null(s, Int32(i + 1)))
                }
            }
            try check(sqlite3_step(s))
        }
        let party = "counterparty_name TEXT, counterparty_document TEXT, counterparty_ispb TEXT, counterparty_bank_name TEXT, counterparty_key TEXT"
        try check(sqlite3_exec(db, """
        BEGIN;
        CREATE TABLE owners (id TEXT PRIMARY KEY, document TEXT, document_type TEXT, name TEXT, created_at TEXT);
        CREATE TABLE accounts (id TEXT PRIMARY KEY, owner_id TEXT, ispb TEXT, bank_name TEXT, branch TEXT, number TEXT, label TEXT, holder_document TEXT,
          connector TEXT, created_at TEXT, disconnected_at TEXT);
        CREATE TABLE pix (e2e_id TEXT, account_id TEXT, short_id TEXT, direction TEXT, kind TEXT, amount_cents INTEGER, occurred_at TEXT, \(party), txid TEXT,
          description TEXT, refund_of TEXT, source TEXT, ingested_at TEXT, raw TEXT, PRIMARY KEY (e2e_id, account_id));
        CREATE TABLE unconfirmed (id TEXT PRIMARY KEY, account_id TEXT, external_id TEXT, direction TEXT, amount_cents INTEGER, occurred_at TEXT, \(party),
          description TEXT, source TEXT, ingested_at TEXT, confirmed_by TEXT, confirmed_at TEXT, UNIQUE (account_id, external_id));
        """, nil, nil, nil))
        try insert("owners", [owner.id, owner.document, owner.documentType, owner.name, Dates.iso(owner.createdAt)])
        for a in accounts {
            try insert("accounts", [a.id, owner.id, a.ispb, a.bankName, a.branch, a.number, a.label, a.holderDocument, a.connector.rawValue,
                                    Dates.iso(a.createdAt), a.disconnectedAt.map(Dates.iso)])
        }
        func partyValues(_ c: Counterparty?) -> [Any?] { [c?.name, c?.document, c?.ispb, c?.bankName, c?.key] }
        for e in entries {
            try insert("pix", [e.e2eId, e.accountId, e.shortId, e.direction.rawValue, e.kind.rawValue, e.amountCents, Dates.iso(e.occurredAt)] + partyValues(e.counterparty)
                + [e.txid, e.description, e.refundOf, e.source.rawValue, e.ingestedAt.map(Dates.iso), raw?[e.id]?.compact])
        }
        for u in allUnconfirmed {
            try insert("unconfirmed", [u.id, u.accountId, u.externalId, u.direction.rawValue, u.amountCents, Dates.iso(u.occurredAt)] + partyValues(u.counterparty)
                + [u.description, u.source.rawValue, u.ingestedAt.map(Dates.iso), u.confirmedBy, u.confirmedAt.map(Dates.iso)])
        }
        try check(sqlite3_exec(db, "COMMIT", nil, nil, nil))
        #else
        throw ApiError(0, "export_failed", "SQLite is not available here")
        #endif
    }
}

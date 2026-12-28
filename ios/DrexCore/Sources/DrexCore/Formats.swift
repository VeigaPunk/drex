import Foundation

/// Amounts and dates are always Brazilian and in America/Sao_Paulo, whatever the language of the app.
let ptBR = Locale(identifier: "pt_BR")
public let saoPaulo = TimeZone(identifier: "America/Sao_Paulo")!
let utc = TimeZone(secondsFromGMT: 0)!
let spCalendar: Calendar = { var c = Calendar(identifier: .gregorian); c.timeZone = saoPaulo; c.locale = ptBR; return c }()

/// A civil day, `2026-12-07`.
public struct Day: Hashable, Comparable, Sendable {
    public let iso: String

    /// The civil day an instant belongs to in São Paulo.
    public init(_ date: Date) {
        let c = spCalendar.dateComponents([.year, .month, .day], from: date)
        self.init(c.year!, c.month!, c.day!)
    }
    public init(_ y: Int, _ m: Int, _ d: Int) { iso = [pad(y, 4), pad(m), pad(d)].joined(separator: "-") }

    var parts: [Int] { iso.split(separator: "-").map { Int($0)! } }
    public var day: Int { parts[2] }
    public var month: Int { parts[1] }

    /// A moment of this day in São Paulo.
    public func at(_ h: Int, _ m: Int = 0, _ s: Int = 0) -> Date {
        let p = parts
        return spCalendar.date(from: DateComponents(year: p[0], month: p[1], day: p[2], hour: h, minute: m, second: s))!
    }
    /// Counted at noon, away from any clock change.
    public func plus(days: Int = 0, months: Int = 0) -> Day {
        Day(spCalendar.date(byAdding: DateComponents(month: months, day: days), to: at(12))!)
    }
    public var firstOfMonth: Day { Day(parts[0], parts[1], 1) }
    public var firstOfYear: Day { Day(parts[0], 1, 1) }

    public static func < (a: Day, b: Day) -> Bool { a.iso < b.iso }
}

func pad(_ n: Int, _ width: Int = 2) -> String {
    let s = String(n)
    return String(repeating: "0", count: max(0, width - s.count)) + s
}

public enum Money {
    /// `15000` → `R$ 150,00`; `123456789` → `R$ 1.234.567,89`.
    public static func brl(_ cents: Int) -> String {
        let reais = String(cents.magnitude / 100)
        var grouped = ""
        for (i, c) in reais.enumerated() {
            if i > 0, (reais.count - i) % 3 == 0 { grouped += "." }
            grouped.append(c)
        }
        return (cents < 0 ? "-" : "") + "R$ \(grouped),\(pad(Int(cents.magnitude % 100)))"
    }
    /// `+R$ 150,00` for money in, `−R$ 150,00` for money out.
    public static func signed(_ cents: Int, _ direction: Direction) -> String { (direction == .in ? "+" : "\u{2212}") + brl(cents) }
    /// A net amount with its sign; zero has none.
    public static func net(_ cents: Int) -> String { cents == 0 ? brl(0) : (cents > 0 ? "+" : "\u{2212}") + brl(abs(cents)) }

    /// Reais as a person types them (`150`, `150,5`, `1.234,56`, `1234.56`) → centavos.
    public static func parse(_ input: String) -> Int? {
        var s = input.trimmed
        if s.hasPrefix("R$") { s.removeFirst(2) }
        s = s.replacingOccurrences(of: " ", with: "").replacingOccurrences(of: "\u{a0}", with: "")
        if s.contains(",") {
            s = s.replacingOccurrences(of: ".", with: "").replacingOccurrences(of: ",", with: ".")
        } else if let dot = s.firstIndex(of: "."), dot == s.lastIndex(of: "."), s.distance(from: dot, to: s.endIndex) <= 3 {
            // One point with at most two digits after it is a decimal point.
        } else {
            s = s.replacingOccurrences(of: ".", with: "")
        }
        let parts = s.split(separator: ".", omittingEmptySubsequences: false)
        guard (1...2).contains(parts.count), parts.contains(where: { !$0.isEmpty }), parts.allSatisfy({ $0.allSatisfy(\.isDigit) }) else { return nil }
        let cents = parts.count == 2 ? parts[1] : ""
        guard cents.count <= 2, parts[0].count <= 13 else { return nil }
        return (Int(parts[0]) ?? 0) * 100 + (Int(String(cents).padding(toLength: 2, withPad: "0", startingAt: 0)) ?? 0)
    }
    /// Centavos → the editable form `150,00`.
    public static func input(_ cents: Int) -> String { "\(cents / 100),\(pad(cents % 100))" }
}

extension Character { var isDigit: Bool { ("0"..."9").contains(self) } }

public enum Dates {
    private static func formatter(_ format: String, _ zone: TimeZone = saoPaulo, _ locale: Locale = ptBR) -> DateFormatter {
        let f = DateFormatter()
        f.calendar = Calendar(identifier: .gregorian)
        f.locale = locale; f.timeZone = zone; f.dateFormat = format
        return f
    }
    private static let headerF = formatter("EEE, dd MMM yyyy")
    private static let dayF = formatter("dd/MM/yyyy")
    private static let timeF = formatter("HH:mm")
    private static let dateTimeF = formatter("dd/MM/yyyy HH:mm")
    private static let secondsF = formatter("dd/MM/yyyy HH:mm:ss")
    private static let posix = Locale(identifier: "en_US_POSIX")
    private static let logF = formatter("yyyy-MM-dd HH:mm:ss xxx", saoPaulo, posix)
    private static let onelineF = formatter("yyyy-MM-dd HH:mm", saoPaulo, posix)
    private static let utcF = formatter("yyyy-MM-dd HH:mm:ss 'UTC'", utc, posix)
    private static let stampF = formatter("yyyyMMddHHmm", utc, posix)
    private static let fileF = formatter("yyyyMMdd-HHmmss", saoPaulo, posix)
    private static let isoF = formatter("yyyy-MM-dd'T'HH:mm:ss", utc, posix)

    /// `Seg., 07 dez. 2026`
    public static func header(_ day: Day) -> String {
        let s = headerF.string(from: day.at(12))
        return s.prefix(1).uppercased() + s.dropFirst()
    }
    public static func day(_ day: Day) -> String { dayF.string(from: day.at(12)) }
    public static func time(_ d: Date) -> String { timeF.string(from: d) }
    public static func dateTime(_ d: Date) -> String { dateTimeF.string(from: d) }
    public static func seconds(_ d: Date) -> String { secondsF.string(from: d) }
    public static func utcText(_ d: Date) -> String { utcF.string(from: d) }
    public static func log(_ d: Date) -> String { logF.string(from: d) }
    public static func oneline(_ d: Date) -> String { onelineF.string(from: d) }
    public static func file(_ d: Date) -> String { fileF.string(from: d) }
    static func stamp(_ d: Date) -> String { stampF.string(from: d) }
    /// Strict: the 30th of February is not a date.
    static func parseStamp(_ s: String) -> Date? {
        guard s.count == 12, let d = stampF.date(from: s), stampF.string(from: d) == s else { return nil }
        return d
    }

    /// RFC 3339 in UTC, with milliseconds only when there are some.
    public static func iso(_ d: Date) -> String {
        let ms = Int((d.timeIntervalSince1970 * 1000).rounded())
        let whole = Date(timeIntervalSince1970: Double(Int((Double(ms) / 1000).rounded(.down))))
        let rest = ((ms % 1000) + 1000) % 1000
        return isoF.string(from: whole) + (rest == 0 ? "" : "." + pad(rest, 3)) + "Z"
    }
    /// RFC 3339 with `Z` or a numeric offset.
    public static func parse(_ s: String) -> Date? {
        guard s.count >= 20, let base = isoF.date(from: String(s.prefix(19))) else { return nil }
        var rest = s.dropFirst(19), fraction = 0.0
        if rest.first == "." {
            let digits = rest.dropFirst().prefix(while: \.isDigit)
            guard let f = Double("0." + digits) else { return nil }
            fraction = f
            rest = rest.dropFirst(1 + digits.count)
        }
        if rest == "Z" || rest == "z" { return base.addingTimeInterval(fraction) }
        let parts = rest.dropFirst().split(separator: ":")
        guard let sign = rest.first, sign == "+" || sign == "-", parts.count == 2, let h = Int(parts[0]), let m = Int(parts[1]) else { return nil }
        return base.addingTimeInterval(fraction - Double((sign == "-" ? -1 : 1) * (h * 3600 + m * 60)))
    }
}

/// A civil day of entries with the day's totals.
public struct DayGroup: Identifiable, Sendable {
    public var day: Day, entries: [PixEntry]
    public var id: String { day.iso }
    public var inCents: Int { entries.sum(.in) }
    public var outCents: Int { entries.sum(.out) }

    /// Entries, already newest first, by their day.
    public static func make(_ entries: [PixEntry]) -> [DayGroup] {
        entries.reduce(into: []) { groups, e in
            let d = Day(e.occurredAt)
            if groups.last?.day == d { groups[groups.count - 1].entries.append(e) } else { groups.append(DayGroup(day: d, entries: [e])) }
        }
    }
}

extension Array where Element == PixEntry {
    func sum(_ d: Direction) -> Int { reduce(0) { $0 + ($1.direction == d ? $1.amountCents : 0) } }
}

/// The parts of a Pix id: `E` (pix) or `D` (refund), the 8 characters of the agent that generated it, `yyyyMMddHHmm`
/// in UTC, and 11 free characters. The agent is the payer bank's ISPB or, for a Pix started through Open Finance, the
/// root of the payment initiator's CNPJ, which may hold letters.
public struct PixId: Hashable, Sendable {
    public let prefix: String, agent: String, stamp: String, timestamp: Date?, sequence: String
    public var isReturn: Bool { prefix == "D" }
    /// Only an agent of digits can be an ISPB worth looking up.
    public var agentIsIspb: Bool { agent.allSatisfy(\.isDigit) }

    public init?(_ id: String) {
        let c = Array(id)
        func upper(_ x: Character) -> Bool { x.isDigit || ("A"..."Z").contains(x) }
        guard c.count == 32, c[0] == "E" || c[0] == "D", c[1..<9].allSatisfy(upper), c[9..<21].allSatisfy(\.isDigit),
              c[21...].allSatisfy({ upper($0) || ("a"..."z").contains($0) }) else { return nil }
        prefix = String(c[0]); agent = String(c[1..<9]); stamp = String(c[9..<21]); sequence = String(c[21...])
        timestamp = Dates.parseStamp(stamp)
    }
}

public enum Documents {
    /// Digits and capital letters only, as the server stores them.
    public static func normalize(_ s: String) -> String { s.uppercased().filter { $0.isDigit || ("A"..."Z").contains($0) } }

    public static func isCpf(_ doc: String) -> Bool {
        let d = doc.compactMap { $0.isDigit ? Int(String($0)) : nil }
        guard doc.count == 11, d.count == 11, Set(d).count > 1 else { return false }
        func check(_ n: Int) -> Int {
            var sum = 0
            for i in 0..<n { sum += d[i] * (n + 1 - i) }
            let r = 11 - sum % 11
            return r >= 10 ? 0 : r
        }
        return d[9] == check(9) && d[10] == check(10)
    }

    /// 12 letters or digits (value = ASCII − 48) and two check digits, modulo 11 with weights 2 to 9.
    public static func isCnpj(_ doc: String) -> Bool {
        guard doc.count == 14, normalize(doc) == doc, doc.suffix(2).allSatisfy(\.isDigit), Set(doc).count > 1 else { return false }
        func check(_ body: Substring) -> String {
            var weight = 2, sum = 0
            for c in body.reversed() { sum += (Int(c.asciiValue!) - 48) * weight; weight = weight == 9 ? 2 : weight + 1 }
            return String(sum % 11 < 2 ? 0 : 11 - sum % 11)
        }
        let one = check(doc.prefix(12))
        return doc.suffix(2) == one + check(doc.prefix(12) + one)
    }

    public static func isValid(_ doc: String) -> Bool { isCpf(doc) || isCnpj(doc) }

    /// `12345678909` → `123.456.789-09`; `12ABC34501DE35` → `12.ABC.345/01DE-35`; anything else as it is.
    public static func format(_ doc: String) -> String {
        let c = Array(doc)
        func s(_ r: Range<Int>) -> String { String(c[r]) }
        if c.count == 11, c.allSatisfy(\.isDigit) { return "\(s(0..<3)).\(s(3..<6)).\(s(6..<9))-\(s(9..<11))" }
        if c.count == 14, !c.contains("*"), !c.contains(".") { return "\(s(0..<2)).\(s(2..<5)).\(s(5..<8))/\(s(8..<12))-\(s(12..<14))" }
        return doc
    }
}

/// The contract's `GET /v1/log` text, rebuilt on the phone so an entry can be shared without asking the server.
public enum LogFormat {
    public static func medium(_ e: PixEntry, _ account: AccountRef?) -> String {
        var out = "\(e.kind.rawValue) \(e.e2eId) (\(e.direction.rawValue))\n"
        out += "Account: \(accountLine(e, account))\n"
        if let r = e.refundOf { out += "Refund-of: \(r)\n" }
        out += (e.direction == .in ? "From:    " : "To:      ") + counterpartyLine(e) + "\n"
        out += "Date:    \(Dates.log(e.occurredAt))\n\n    \(Money.brl(e.amountCents))"
        if let d = e.description, !d.trimmed.isEmpty { out += "  " + clean(d) }
        return out + "\n"
    }

    /// `1b2c3d4e 2026-12-07 15:12 - R$ 150,00 MARIA DA SILVA [Nubank pessoal]`
    public static func oneline(_ e: PixEntry, _ account: AccountRef?) -> String {
        let name = (account?.label ?? account?.bankName ?? account?.ispb).map { " [\(clean($0))]" } ?? ""
        return "\(e.shortId) \(Dates.oneline(e.occurredAt)) \(e.direction == .in ? "+" : "-") \(Money.brl(e.amountCents)) "
            + clean(e.counterparty?.name ?? e.counterparty?.document ?? "-") + name
    }

    private static func accountLine(_ e: PixEntry, _ a: AccountRef?) -> String {
        guard let a else { return e.accountId }
        let bank = a.bankName ?? a.ispb ?? a.id
        let tail = a.branch == nil && a.number == nil ? "" : " \(a.branch ?? "")/\(a.number ?? "")"
        return clean((a.label.map { "\($0) · \(bank)" } ?? bank) + tail)
    }
    private static func counterpartyLine(_ e: PixEntry) -> String {
        let name = e.counterparty?.name ?? "-"
        let who = e.counterparty?.document.map { "\(name) <\($0)>" } ?? name
        return clean(e.counterparty?.bankName.map { "\(who) · \($0)" } ?? who)
    }
    /// Fields come from others and the text may land in a terminal: control characters become `?`.
    private static func clean(_ s: String) -> String {
        String(String.UnicodeScalarView(s.unicodeScalars.map { $0.properties.generalCategory == .control ? "?" : $0 }))
    }
}

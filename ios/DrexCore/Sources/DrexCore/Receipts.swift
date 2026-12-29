import Foundation

/// How a shared PDF becomes receipt text. The server never receives the file itself.
public enum PdfPlan: Equatable, Sendable {
    /// A usable text layer, sent as text.
    case text(String)
    /// No usable text layer: draw this many pages and recognize them.
    case recognize(pages: Int)
}

public enum PdfReceipt {
    /// A Pix receipt is one or two pages; anything longer is some other document.
    public static let maxPages = 5
    /// The server's limit for receipt text.
    public static let maxTextBytes = 64 * 1024

    public static func plan(pages: Int, text: (Int) -> String?) throws -> PdfPlan {
        guard pages > 0 else { throw ApiError(0, "pdf_unreadable") }
        guard pages <= maxPages else { throw ApiError(0, "not_one_receipt") }
        let all = (0..<pages).map { text($0) ?? "" }.joined(separator: "\n").trimmed
        // Fewer letters and digits than this is not a text layer: scans often carry only stray marks.
        guard all.filter({ $0.isLetter || $0.isNumber }).count >= 16 else { return .recognize(pages: pages) }
        return .text(try withinLimit(all))
    }

    /// Text recognized from the drawn pages, refused when empty or longer than one receipt can be.
    public static func recognized(_ text: String) throws -> String {
        guard !text.trimmed.isEmpty else { throw ApiError(0, "no_text") }
        return try withinLimit(text)
    }
    private static func withinLimit(_ text: String) throws -> String {
        guard text.utf8.count <= maxTextBytes else { throw ApiError(0, "not_one_receipt") }
        return text
    }
    /// Recognized text beyond the limit is noise from a long picture.
    public static func cap(_ text: String, _ max: Int = maxTextBytes) -> String {
        guard text.utf8.count > max else { return text }
        var bytes = 0
        return String(text.prefix { bytes += String($0).utf8.count; return bytes <= max })
    }
}

/// Receipt text as a bank app shares it, and the small parser the sample data uses to read one back.
public enum ReceiptText {
    public struct Parsed: Sendable {
        public var e2eId: String, amountCents: Int, occurredAt: Date, direction: Direction, counterparty: Counterparty?, description: String?
        /// A character misread in the id's date was corrected.
        public var repaired: Bool
    }

    private static let id = "[ED][0-9A-Z]{8}[0-9]{12}[A-Za-z0-9]{11}"
    /// The same shape, with letters commonly read in place of digits in the date.
    private static let looseId = "[ED][0-9A-Z]{8}[0-9OoIlSB]{12}[A-Za-z0-9]{11}"
    private static let digitFor: [Character: Character] = ["O": "0", "o": "0", "I": "1", "l": "1", "S": "5", "B": "8"]
    private static let outHeaders: Set = ["destino", "para", "recebedor", "quem recebeu"]
    private static let inHeaders: Set = ["origem", "de", "pagador", "quem pagou"]

    static func groups(_ pattern: String, _ text: String) -> [String]? {
        guard let r = try? NSRegularExpression(pattern: pattern),
              let m = r.firstMatch(in: text, range: NSRange(text.startIndex..., in: text)) else { return nil }
        return (0..<m.numberOfRanges).map { Range(m.range(at: $0), in: text).map { String(text[$0]) } ?? "" }
    }

    public static func parse(_ text: String, _ chosen: Direction?) -> Parsed? {
        // Recognized text may break the id across lines or put spaces in it; look again without them.
        let compact = String(text.filter { !$0.isWhitespace })
        var found = (groups(id, text) ?? groups(id, compact))?[0]
        var repaired = false
        if found == nil, let loose = (groups(looseId, text) ?? groups(looseId, compact))?[0] {
            found = String(loose.enumerated().map { (9..<21).contains($0) ? digitFor[$1] ?? $1 : $1 })
            repaired = true
        }
        guard let e2e = found, PixId(e2e) != nil,
              let amount = groups("R\\$\\s*([0-9.]+,[0-9]{2})", text).flatMap({ Int($0[1].filter(\.isDigit)) }),
              let d = groups("(\\d{2})/(\\d{2})/(\\d{4})(?:\\D{1,6}(\\d{2}):(\\d{2})(?::(\\d{2}))?)?", text) else { return nil }
        let n = d.dropFirst().map { Int($0) ?? 0 }
        guard (1...12).contains(n[1]), (1...31).contains(n[0]), n[3] < 24, n[4] < 60, n[5] < 60 else { return nil }
        let day = Day(n[2], n[1], n[0]), when = d[4].isEmpty ? day.at(12) : day.at(n[3], n[4], n[5])
        guard Day(when) == day else { return nil }
        let direction = chosen ?? (fold(text).contains("recebid") ? .in : .out)
        let lines = text.components(separatedBy: .newlines)
        return Parsed(e2eId: e2e, amountCents: amount, occurredAt: when, direction: direction, counterparty: counterparty(lines, direction),
                      description: field(lines, ["descricao", "mensagem"]), repaired: repaired)
    }

    /// The other party's section: Destino for money out, Origem for money in.
    private static func counterparty(_ lines: [String], _ direction: Direction) -> Counterparty? {
        func header(_ l: String) -> String { fold(l.trimmed.trimmingCharacters(in: CharacterSet(charactersIn: ":"))) }
        guard let start = lines.firstIndex(where: { (direction == .out ? outHeaders : inHeaders).contains(header($0)) }) else { return nil }
        let section = lines[(start + 1)...].prefix { !outHeaders.contains(header($0)) && !inHeaders.contains(header($0)) }
        let c = Counterparty(field(section, ["nome"]), field(section, ["cpf/cnpj", "cpf", "cnpj"]), nil, field(section, ["instituicao", "banco"]))
        return c.name != nil || c.document != nil ? c : nil
    }
    private static func field(_ lines: some Sequence<String>, _ names: [String]) -> String? {
        for l in lines {
            if let m = groups("^\\s*([\\p{L}/ ]+?)\\s*:\\s*(.+)$", l), names.contains(fold(m[1].trimmed)) { return m[2].trimmed }
        }
        return nil
    }

    public static func render(_ e: PixEntry, _ account: Account) -> String {
        let cp = e.counterparty
        let lines: [String?] = [
            "Comprovante de transferência", e.direction == .in ? "Pix recebido" : "Pix enviado",
            "Valor: \(Money.brl(e.amountCents))", "Data: \(Dates.seconds(e.occurredAt))",
            e.direction == .in ? "Origem" : "Destino",
            cp?.name.map { "Nome: \($0)" }, cp?.document.map { "CPF/CNPJ: \($0)" }, cp?.bankName.map { "Instituição: \($0)" },
            e.direction == .in ? "Destino" : "Origem", "Nome: FULANO DE TAL", account.bankName.map { "Instituição: \($0)" },
            e.description.map { "Descrição: \($0)" }, "ID da transação: \(e.e2eId)",
        ]
        return lines.compactMap { $0 }.joined(separator: "\n") + "\n"
    }

    /// Lower case, without accents.
    static func fold(_ s: String) -> String { s.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: Locale(identifier: "en_US_POSIX")).lowercased() }
}

import Foundation

/// JSON exactly as it was received: keys keep their order and numbers their digits, so an original payload is shown
/// unchanged (Foundation would turn `150.00` into `150`).
public indirect enum JSONText: Hashable, Sendable {
    case object([Pair]), array([JSONText]), string(String), literal(String)

    public struct Pair: Hashable, Sendable { public var key: String, value: JSONText }

    public init?(parsing text: String) {
        var p = Parser(Array(text.utf8))
        guard let v = p.value(0) else { return nil }
        p.space()
        guard p.i == p.s.count else { return nil }
        self = v
    }

    public subscript(key: String) -> JSONText? {
        if case .object(let pairs) = self { return pairs.last { $0.key == key }?.value }
        return nil
    }
    public var string: String? { if case .string(let s) = self { return s }; return nil }
    public var isNull: Bool { self == .literal("null") }

    public var compact: String {
        switch self {
        case .literal(let s): return s
        case .string(let s): return Self.quoted(s)
        case .array(let a): return "[" + a.map(\.compact).joined(separator: ",") + "]"
        case .object(let o): return "{" + o.map { Self.quoted($0.key) + ":" + $0.value.compact }.joined(separator: ",") + "}"
        }
    }

    /// Indented by two spaces; a text payload is shown as its text.
    public var pretty: String { string ?? pretty("") }

    private func pretty(_ indent: String) -> String {
        let inner = indent + "  "
        switch self {
        case .array(let a) where !a.isEmpty:
            return "[\n" + a.map { inner + $0.pretty(inner) }.joined(separator: ",\n") + "\n\(indent)]"
        case .object(let o) where !o.isEmpty:
            return "{\n" + o.map { inner + Self.quoted($0.key) + ": " + $0.value.pretty(inner) }.joined(separator: ",\n") + "\n\(indent)}"
        default: return compact
        }
    }

    static func quoted(_ s: String) -> String {
        var out = "\""
        for u in s.unicodeScalars {
            switch u {
            case "\"": out += "\\\""
            case "\\": out += "\\\\"
            case "\n": out += "\\n"
            case "\r": out += "\\r"
            case "\t": out += "\\t"
            default:
                if u.value < 32 { out += "\\u" + String(repeating: "0", count: u.value < 16 ? 3 : 2) + String(u.value, radix: 16) } else { out.unicodeScalars.append(u) }
            }
        }
        return out + "\""
    }

    private struct Parser {
        let s: [UInt8]
        var i = 0
        init(_ s: [UInt8]) { self.s = s }

        mutating func space() { while i < s.count, [32, 9, 10, 13].contains(s[i]) { i += 1 } }
        mutating func eat(_ c: Character) -> Bool {
            space()
            guard i < s.count, s[i] == c.asciiValue! else { return false }
            i += 1
            return true
        }

        mutating func value(_ depth: Int) -> JSONText? {
            guard depth < 200 else { return nil }
            space()
            guard i < s.count else { return nil }
            if eat("{") {
                var pairs: [Pair] = []
                if eat("}") { return .object(pairs) }
                repeat {
                    space()
                    guard let k = text(), eat(":"), let v = value(depth + 1) else { return nil }
                    pairs.append(Pair(key: k, value: v))
                } while eat(",")
                return eat("}") ? .object(pairs) : nil
            }
            if eat("[") {
                var list: [JSONText] = []
                if eat("]") { return .array(list) }
                repeat {
                    guard let v = value(depth + 1) else { return nil }
                    list.append(v)
                } while eat(",")
                return eat("]") ? .array(list) : nil
            }
            if s[i] == UInt8(ascii: "\"") { return text().map { .string($0) } }
            let start = i
            while i < s.count, !",]} \n\r\t".utf8.contains(s[i]) { i += 1 }
            let word = String(decoding: s[start..<i], as: UTF8.self)
            guard ["true", "false", "null"].contains(word) || (Double(word) != nil && word.first.map { $0 == "-" || $0.isNumber } == true) else { return nil }
            return .literal(word)
        }

        /// A quoted string; Foundation decodes its escapes.
        mutating func text() -> String? {
            guard i < s.count, s[i] == UInt8(ascii: "\"") else { return nil }
            let start = i
            i += 1
            var escaped = false
            while i < s.count, s[i] != UInt8(ascii: "\"") {
                if s[i] == UInt8(ascii: "\\") { escaped = true; i += 1 }
                i += 1
            }
            guard i < s.count else { return nil }
            i += 1
            if !escaped { return String(decoding: s[(start + 1)..<(i - 1)], as: UTF8.self) }
            return try? JSONDecoder().decode([String].self, from: Data([91] + s[start..<i] + [93])).first
        }
    }
}

import DrexCore
import SwiftUI
import UIKit

/// A text of the app, by its name in the Android resources.
func S(_ key: String, _ args: CVarArg...) -> String {
    let text = NSLocalizedString(key, comment: "")
    return args.isEmpty ? text : String(format: text, arguments: args)
}
/// A text with a count.
func N(_ key: String, _ n: Int) -> String { S(key + (n == 1 ? "_one" : "_other"), Int64(n)) }

/// The colors and typefaces of the Android app.
enum Look {
    static func pair(_ light: UInt32, _ dark: UInt32) -> Color {
        func rgb(_ v: UInt32) -> UIColor { UIColor(red: CGFloat(v >> 16 & 255) / 255, green: CGFloat(v >> 8 & 255) / 255, blue: CGFloat(v & 255) / 255, alpha: 1) }
        return Color(UIColor { $0.userInterfaceStyle == .dark ? rgb(dark) : rgb(light) })
    }
    static let primary = pair(0x0B6E66, 0x5FD4C4), onPrimary = pair(0xFFFFFF, 0x00201D), primarySoft = pair(0xCDEDE8, 0x12443F), onPrimarySoft = pair(0x00201D, 0xBDEFE7)
    static let ground = pair(0xF7F7F4, 0x0E1013), ink = pair(0x16181D, 0xE6E8EB), muted = pair(0x5B616C, 0x9AA1AC)
    static let card = pair(0xFFFFFF, 0x0A0C0E), low = pair(0xF1F1EE, 0x14171B)
    static let outline = pair(0xC4C6C1, 0x3A4048), hair = pair(0xE0E1DC, 0x262A30), faint = pair(0x9A9D98, 0x6B727D)
    static let error = pair(0xB3261E, 0xF2B8B5), tag = pair(0xE3E6EA, 0x2A3038), onTag = pair(0x1B222B, 0xD9DEE5)
    static let moneyIn = pair(0x0B7A4B, 0x5ED6A0), moneyOut = pair(0x1B1D22, 0xE6E8EB), refund = pair(0x8A5300, 0xF2B95C)
    static let sample = pair(0xFFE3A8, 0x4A3608), onSample = pair(0x4A3000, 0xFFDFA0), graph = pair(0xCBCDC8, 0x2E333A)
    static let idAgent = pair(0x0B6E66, 0x5FD4C4), idTime = pair(0x4F5BB5, 0xA9B4FF), idFree = pair(0x5D6370, 0x9AA1AC)
    static let warning = pair(0x7A4B00, 0xFFD08A), warningSoft = pair(0xFFF1D6, 0x3A2C10)

    static func money(_ d: Direction) -> Color { d == .in ? moneyIn : moneyOut }
}

extension Font {
    static func plex(_ size: CGFloat, _ weight: Font.Weight = .regular, _ style: TextStyle = .body) -> Font {
        .custom(weight == .semibold ? "IBMPlexSans-SmBld" : weight == .medium ? "IBMPlexSans-Medm" : "IBMPlexSans", size: size, relativeTo: style)
    }
    static func mono(_ size: CGFloat = 13, _ weight: Font.Weight = .regular) -> Font {
        .custom(weight == .medium ? "IBMPlexMono-Medm" : "IBMPlexMono", size: size, relativeTo: .footnote)
    }
    static let title = plex(20, .medium, .title3), heading = plex(16, .medium, .headline), body15 = plex(15), small = plex(13, .regular, .footnote), tiny = plex(11, .medium, .caption2)
}

func amountText(_ cents: Int, _ d: Direction, _ size: CGFloat = 15) -> some View {
    Text(Money.signed(cents, d)).font(.plex(size, .medium)).monospacedDigit().foregroundStyle(Look.money(d)).lineLimit(1).minimumScaleFactor(0.75)
}

/// A Pix id with its four parts tinted: kind, agent, UTC date, free part.
func pixId(_ id: String, spaced: Bool = false) -> Text {
    guard let p = PixId(id) else { return Text(id) }
    let gap = Text(spaced ? "\u{2009}" : "")
    return Text(p.prefix).foregroundColor(Look.refund) + gap + Text(p.agent).foregroundColor(Look.idAgent) + gap
        + Text(p.stamp).foregroundColor(Look.idTime) + gap + Text(p.sequence).foregroundColor(Look.idFree)
}

/// The data on screen is the app's sample, not a server's.
struct SampleBadge: View {
    var body: some View {
        Text(S("sample_badge")).font(.plex(11, .semibold, .caption2)).kerning(0.8).foregroundStyle(Look.onSample)
            .padding(.horizontal, 6).padding(.vertical, 2).background(Look.sample, in: RoundedRectangle(cornerRadius: 4)).fixedSize()
    }
}

struct OcrMarker: View {
    var body: some View {
        Label(S("marker_ocr"), systemImage: "doc.viewfinder").labelStyle(.titleAndIcon).font(.plex(10, .medium, .caption2)).foregroundStyle(Look.warning)
            .padding(.horizontal, 5).padding(.vertical, 1).background(Look.warningSoft, in: RoundedRectangle(cornerRadius: 4)).lineLimit(1).fixedSize()
    }
}

struct SectionLabel: View {
    let text: String
    init(_ text: String) { self.text = text }
    var body: some View {
        Text(text).font(.plex(13, .medium, .footnote)).foregroundStyle(Look.muted).padding(.top, 20).padding(.bottom, 8)
            .frame(maxWidth: .infinity, alignment: .leading).accessibilityAddTraits(.isHeader)
    }
}

struct Hairline: View { var body: some View { Look.hair.frame(height: 1) } }

struct Card<Content: View>: View {
    @ViewBuilder var content: Content
    var body: some View {
        VStack(alignment: .leading, spacing: 0) { content }
            .padding(.horizontal, 16).padding(.vertical, 8).frame(maxWidth: .infinity, alignment: .leading)
            .background(Look.card, in: RoundedRectangle(cornerRadius: 10)).overlay(RoundedRectangle(cornerRadius: 10).strokeBorder(Look.hair))
    }
}

/// A label and its value; a missing value shows as a dash.
struct Field<Value: View>: View {
    let label: String
    @ViewBuilder var value: Value
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize
    var body: some View {
        if dynamicTypeSize.isAccessibilitySize {
            VStack(alignment: .leading, spacing: 2) {
                Text(label).font(.small).foregroundStyle(Look.muted)
                value.frame(maxWidth: .infinity, alignment: .leading)
            }.padding(.vertical, 7)
        } else {
            HStack(alignment: .firstTextBaseline, spacing: 12) {
                Text(label).font(.small).foregroundStyle(Look.muted).frame(minWidth: 96, idealWidth: 112, maxWidth: 168, alignment: .leading)
                value.frame(maxWidth: .infinity, alignment: .leading)
            }.padding(.vertical, 7)
        }
    }
}
extension Field where Value == AnyView {
    init(_ label: String, _ text: String?, mono: Bool = false) {
        self.label = label
        value = AnyView(Text(text ?? "—").font(mono && text != nil ? .mono() : .body15).foregroundStyle(text == nil ? Look.muted : Look.ink).textSelection(.enabled))
    }
}

/// Text in a frame with a copy button: tokens, addresses, prompts.
struct CopyBlock: View {
    let text: String
    var sensitive = false
    init(_ text: String, sensitive: Bool = false) { self.text = text; self.sensitive = sensitive }
    var body: some View {
        HStack(alignment: .center, spacing: 0) {
            Text(text).font(.mono()).textSelection(.enabled).frame(maxWidth: .infinity, alignment: .leading).padding(.vertical, 10)
            CopyButton(text: text, label: S("action_copy"), sensitive: sensitive)
        }
        .padding(.leading, 12).background(Look.low, in: RoundedRectangle(cornerRadius: 6)).overlay(RoundedRectangle(cornerRadius: 6).strokeBorder(Look.hair))
    }
}

struct CopyButton: View {
    let text: String, label: String
    var sensitive = false
    @State private var done = false
    var body: some View {
        Button {
            // A token stays off the other devices' shared clipboard and leaves this one after ten minutes.
            UIPasteboard.general.setItems([["public.utf8-plain-text": text]], options: sensitive ? [.localOnly: true, .expirationDate: Date(timeIntervalSinceNow: 600)] : [:])
            done = true
            UIAccessibility.post(notification: .announcement, argument: S("copied"))
            Task { try? await Task.sleep(nanoseconds: 1_500_000_000); done = false }
        } label: {
            Image(systemName: done ? "checkmark" : "doc.on.doc").foregroundStyle(done ? Look.moneyIn : Look.muted).frame(width: 44, height: 44).contentShape(Rectangle())
        }.buttonStyle(.plain).accessibilityLabel(done ? S("copied") : label)
    }
}

/// Filled for the main step, outlined for the others.
struct Wide: ButtonStyle {
    var filled = true, color = Look.primary
    @Environment(\.isEnabled) private var on
    func makeBody(configuration c: Configuration) -> some View {
        c.label.font(.plex(15, .medium)).multilineTextAlignment(.center).padding(.horizontal, 16).padding(.vertical, 11).frame(maxWidth: .infinity, minHeight: 44)
            .foregroundStyle(filled ? (on ? Look.onPrimary : Look.muted) : (on ? color : Look.faint))
            .background(filled ? (on ? color : Look.hair) : .clear, in: RoundedRectangle(cornerRadius: 22))
            .overlay { if !filled { RoundedRectangle(cornerRadius: 22).strokeBorder(Look.outline) } }
            .contentShape(RoundedRectangle(cornerRadius: 22)).opacity(c.isPressed ? 0.7 : 1)
    }
}

struct Chip: View {
    let text: String, on: Bool
    let tap: () -> Void
    var body: some View {
        Button(action: tap) {
            Text(text).font(.plex(13, .medium, .footnote)).lineLimit(1).padding(.horizontal, 12).frame(minHeight: 34)
                .foregroundStyle(on ? Look.onPrimarySoft : Look.muted).background(on ? Look.primarySoft : .clear, in: RoundedRectangle(cornerRadius: 8))
                .overlay(RoundedRectangle(cornerRadius: 8).strokeBorder(on ? .clear : Look.outline))
                .frame(minHeight: 44).contentShape(Rectangle())
        }.buttonStyle(.plain).accessibilityAddTraits(on ? .isSelected : [])
    }
}

/// Chips that wrap to the next line.
struct Flow: Layout {
    var gap: CGFloat = 8
    private func rows(_ width: CGFloat, _ views: Subviews) -> ([CGPoint], CGSize) {
        var at: [CGPoint] = [], x: CGFloat = 0, y: CGFloat = 0, line: CGFloat = 0, widest: CGFloat = 0
        for v in views {
            let s = v.sizeThatFits(ProposedViewSize(width: width, height: nil))
            if x > 0, x + s.width > width + 0.5 { x = 0; y += line + gap; line = 0 }
            at.append(CGPoint(x: x, y: y))
            x += s.width + gap; line = max(line, s.height); widest = max(widest, x - gap)
        }
        return (at, CGSize(width: widest, height: y + line))
    }
    func sizeThatFits(proposal p: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize { rows(p.width ?? .infinity, subviews).1 }
    func placeSubviews(in b: CGRect, proposal p: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        for (v, at) in zip(subviews, rows(b.width, subviews).0) { v.place(at: CGPoint(x: b.minX + at.x, y: b.minY + at.y), proposal: ProposedViewSize(width: b.width, height: nil)) }
    }
}

/// A labelled text field with a line of help or an error under it. A secret one calls itself a one-time code, because
/// it is no password: the app keeps the token in the Keychain. iOS may offer to save it all the same.
struct Entry: View {
    let label: String
    @Binding var text: String
    var hint = "", help: String?, bad = false, mono = false, secret = false
    @State private var shown = false
    @FocusState private var focused: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(label).font(.plex(12, .medium, .caption)).foregroundStyle(bad ? Look.error : focused ? Look.primary : Look.muted)
            HStack(spacing: 0) {
                Group {
                    if secret, !shown { SecureField(hint, text: $text).textContentType(.oneTimeCode) } else { TextField(hint, text: $text) }
                }.font(mono ? .mono(16) : .plex(16)).focused($focused).frame(minHeight: 44).accessibilityLabel(label)
                if secret {
                    Button { shown.toggle() } label: { Image(systemName: shown ? "eye.slash" : "eye").foregroundStyle(Look.muted).frame(width: 40, height: 44) }
                        .buttonStyle(.plain).accessibilityLabel(S(shown ? "action_hide" : "action_show"))
                }
            }
            .padding(.horizontal, 12).background(Look.card, in: RoundedRectangle(cornerRadius: 6))
            .overlay(RoundedRectangle(cornerRadius: 6).strokeBorder(bad ? Look.error : focused ? Look.primary : Look.outline, lineWidth: focused ? 1.5 : 1))
            if let help { Text(help).font(.plex(12, .regular, .caption)).foregroundStyle(bad ? Look.error : Look.muted) }
        }.padding(.vertical, 4)
    }
}

struct Radio: View {
    let on: Bool
    var body: some View { Image(systemName: on ? "largecircle.fill.circle" : "circle").font(.system(size: 20)).foregroundStyle(on ? Look.primary : Look.muted) }
}

/// The server's own words; trouble on the way and unknown errors get a sentence of ours.
func say(_ error: Error) -> String {
    guard let e = error as? ApiError else { return error.localizedDescription }
    let ours = ["network_error": "error_network", "unauthorized": "error_unauthorized", "forbidden": "error_forbidden", "invalid_response": "error_invalid_response",
                "internal": "error_internal", "payload_too_large": "error_payload_too_large", "admin_token_required": "error_admin_token_required",
                "no_text": "share_no_text", "unreadable_image": "share_unreadable_image", "pdf_locked": "share_pdf_locked", "pdf_unreadable": "share_pdf_unreadable",
                "not_one_receipt": "share_not_one_receipt", "too_large": "share_too_large", "read_failed": "share_read_failed"]
    return ours[e.code].map { S($0) } ?? e.message.nonEmpty ?? S("error_generic")
}

struct ErrorText: View {
    let error: Error
    init(_ error: Error) { self.error = error }
    var body: some View { Text(say(error)).font(.small).foregroundStyle(Look.error).frame(maxWidth: .infinity, alignment: .leading) }
}

/// A failed load and the way out: again, or to the sign-in when the stored session itself is the trouble.
struct ErrorState: View {
    let error: Error, retry: () -> Void
    @EnvironmentObject private var app: AppModel
    private var api: ApiError? { error as? ApiError }
    var body: some View {
        VStack(spacing: 14) {
            Image(systemName: "exclamationmark.circle").font(.title2).foregroundStyle(Look.error)
            Text(say(error)).font(.body15).multilineTextAlignment(.center)
            if api?.code == "network_error", let url = app.repo?.baseUrl { Text(url).font(.mono(12)).foregroundStyle(Look.muted) }
            if api?.status == 401 { Button(S("action_sign_in_again")) { app.signOut() }.buttonStyle(Wide()) } else {
                Button(S("action_retry"), action: retry).buttonStyle(Wide(filled: false))
            }
            if api?.code == "network_error" { Button(S("action_change_server")) { app.signOut() }.font(.plex(15, .medium)) }
        }.padding(32).frame(maxWidth: 420, maxHeight: .infinity).frame(maxWidth: .infinity)
    }
}

struct Loading: View { var body: some View { ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity) } }

/// The page under every screen: the title, the sample badge, and the ground color.
struct Screen: ViewModifier {
    let title: String
    var mono = false
    @EnvironmentObject private var app: AppModel
    func body(content: Content) -> some View {
        content.frame(maxWidth: .infinity, maxHeight: .infinity).background(Look.ground).foregroundStyle(Look.ink)
            .navigationBarTitleDisplayMode(.inline).toolbarBackground(Look.ground, for: .navigationBar)
            .toolbar {
                ToolbarItem(placement: .principal) {
                    HStack(spacing: 8) {
                        Text(title).font(mono ? .mono(17, .medium) : .plex(17, .medium, .headline)).lineLimit(1).accessibilityAddTraits(.isHeader)
                        if app.repo?.isSample == true { SampleBadge() }
                    }
                }
            }
    }
}
/// Money and tokens stay out of the picture that iOS keeps for the app switcher, inside sheets too.
struct PrivacyCurtain: ViewModifier {
    @Environment(\.scenePhase) private var phase
    func body(content: Content) -> some View {
        content.overlay {
            if phase != .active {
                Look.ground.ignoresSafeArea().overlay(Text(S("app_name")).font(.mono(34, .medium)).foregroundStyle(Look.ink))
            }
        }.animation(nil, value: phase)
    }
}
extension View {
    func screen(_ title: String, mono: Bool = false) -> some View { modifier(Screen(title: title, mono: mono)) }
    func privacyCurtain() -> some View { modifier(PrivacyCurtain()) }
    /// A page of cards that scrolls, no wider than is easy to read.
    func page() -> some View { ScrollView { self.padding(.horizontal, 16).padding(.bottom, 32).frame(maxWidth: 640).frame(maxWidth: .infinity) }.scrollDismissesKeyboard(.interactively) }
    /// The system's share sheet for a file or text.
    func sharing(_ item: Binding<Shared?>) -> some View { sheet(item: item) { ShareSheet(item: $0.value).presentationDetents([.medium, .large]).privacyCurtain() } }
}

struct Shared: Identifiable { let id = UUID(); let value: Any }
struct ShareSheet: UIViewControllerRepresentable {
    let item: Any
    func makeUIViewController(context: Context) -> UIActivityViewController { UIActivityViewController(activityItems: [item], applicationActivities: nil) }
    func updateUIViewController(_ c: UIActivityViewController, context: Context) {}
}

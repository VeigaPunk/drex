import DrexCore
import ImageIO
import PDFKit
import PhotosUI
import SwiftUI
import UniformTypeIdentifiers
import Vision

/// Reads a receipt on this phone. Only its text goes to the server.
enum Reader {
    enum Input: Sendable { case text(String), picture(Data, name: String?), pdf(Data, name: String?) }
    /// Caps that keep a hostile file out of memory; a receipt is small.
    static let maxDocument = 5 << 20, maxPicture = 20 << 20

    static func open(_ url: URL) throws -> Input {
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        let type = UTType(filenameExtension: url.pathExtension.lowercased()) ?? .data, name = url.lastPathComponent
        let limit = type.conforms(to: .image) ? maxPicture : maxDocument
        guard let size = try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize else { throw ApiError(0, "read_failed") }
        guard size <= limit else { throw ApiError(0, "too_large") }
        guard let data = try? Data(contentsOf: url) else { throw ApiError(0, "read_failed") }
        if type.conforms(to: .pdf) || data.starts(with: Data("%PDF".utf8)) { return .pdf(data, name: name) }
        if type.conforms(to: .image) { return .picture(data, name: name) }
        guard let text = String(data: data, encoding: .utf8) ?? String(data: data, encoding: .isoLatin1), !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { throw ApiError(0, "read_failed") }
        return .text(text)
    }

    /// The picture upright, no larger than this on its longest side.
    static func picture(_ data: Data, side: Int = 2400) -> CGImage? {
        guard let s = CGImageSourceCreateWithData(data as CFData, nil) else { return nil }
        let how: [CFString: Any] = [kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceCreateThumbnailWithTransform: true, kCGImageSourceThumbnailMaxPixelSize: side]
        return CGImageSourceCreateThumbnailAtIndex(s, 0, how as CFDictionary)
    }

    /// The text, whether it was read from a picture, and the picture to compare it with.
    static func read(_ input: Input) throws -> (Receipt, CGImage?) {
        switch input {
        case .text(let t): return (Receipt(text: t, ocr: false), nil)
        case .picture(let data, _):
            guard let image = picture(data) else { throw ApiError(422, "unreadable_image") }
            let text = try recognize(image)
            guard !text.isEmpty else { throw ApiError(422, "no_text") }
            return (Receipt(text: PdfReceipt.cap(text), ocr: true), image)
        case .pdf(let data, _):
            guard let doc = PDFDocument(data: data) else { throw ApiError(0, "pdf_unreadable") }
            guard !doc.isLocked else { throw ApiError(0, "pdf_locked") }
            switch try PdfReceipt.plan(pages: doc.pageCount, text: { doc.page(at: $0)?.string }) {
            case .text(let t): return (Receipt(text: t, ocr: false), nil)
            case .recognize(let pages):
                var first: CGImage?, all: [String] = []
                for i in 0..<pages {
                    // One page at a time, so that only the first stays in memory.
                    try autoreleasepool {
                        guard let page = doc.page(at: i), let image = draw(page) else { throw ApiError(0, "pdf_unreadable") }
                        if i == 0 { first = image }
                        all.append(try recognize(image))
                    }
                }
                return (Receipt(text: try PdfReceipt.recognized(all.joined(separator: "\n")), ocr: true), first)
            }
        }
    }

    /// One page on white, 1600 px on its longest side: enough to read a receipt.
    static func draw(_ page: PDFPage) -> CGImage? {
        let box = page.bounds(for: .cropBox), turned = page.rotation % 180 != 0
        let size = turned ? CGSize(width: box.height, height: box.width) : box.size
        guard size.width >= 1, size.height >= 1 else { return nil }
        let scale = 1600 / max(size.width, size.height), format = UIGraphicsImageRendererFormat()
        format.scale = 1; format.opaque = true
        let out = CGSize(width: max(1, size.width * scale), height: max(1, size.height * scale))
        return UIGraphicsImageRenderer(size: out, format: format).image { c in
            UIColor.white.setFill(); c.fill(CGRect(origin: .zero, size: out))
            c.cgContext.translateBy(x: 0, y: out.height); c.cgContext.scaleBy(x: scale, y: -scale)
            page.draw(with: .cropBox, to: c.cgContext)
        }.cgImage
    }

    /// Text recognition that runs on this phone. What stands on one line of the receipt stays on one line of the text.
    static func recognize(_ image: CGImage) throws -> String {
        let r = VNRecognizeTextRequest()
        r.recognitionLevel = .accurate
        r.recognitionLanguages = ["pt-BR", "en-US"]
        // A Pix id is not a word: no guessing at spelling.
        r.usesLanguageCorrection = false
        try VNImageRequestHandler(cgImage: image).perform([r])
        var lines: [(y: CGFloat, height: CGFloat, parts: [(CGFloat, String)])] = []
        for o in (r.results ?? []).sorted(by: { $0.boundingBox.midY > $1.boundingBox.midY }) {
            guard let t = o.topCandidates(1).first?.string else { continue }
            let b = o.boundingBox
            if let l = lines.last, abs(l.y - b.midY) < min(l.height, b.height) * 0.5 { lines[lines.count - 1].parts.append((b.minX, t)) } else { lines.append((b.midY, b.height, [(b.minX, t)])) }
        }
        return lines.map { $0.parts.sorted { $0.0 < $1.0 }.map(\.1).joined(separator: " ") }.joined(separator: "\n")
    }
}

/// One receipt on its way in: chosen, read, tried on the server without storing, shown for review, saved.
@MainActor
final class ReceiptFlow: ObservableObject, Identifiable {
    enum Phase { case pick, reading, choose, checking, review, saving, done }
    @Published var phase = Phase.pick
    @Published var trouble: Error?
    @Published var input: Reader.Input?
    @Published var preview: CGImage?
    @Published var accounts: [Account]?
    @Published var accountsError: Error?
    @Published var accountId: String?
    /// Nil: as the receipt says.
    @Published var direction: Direction?
    /// Answered in the review, after the server could not tell or was wrong.
    @Published var answered: Direction?
    @Published private(set) var result: IngestItemResult?
    @Published private(set) var error: Error?
    @Published private(set) var saveError: Error?
    @Published private(set) var saved = false
    @Published private(set) var ocr = false
    private var payload: Receipt?
    private weak var app: AppModel?

    init(_ app: AppModel) { self.app = app }
    var account: Account? { accounts?.first { $0.id == accountId } }
    var savable: Bool { error == nil && (result?.status == .created || result?.status == .merged) }

    func take(file url: URL) {
        phase = .reading; trouble = nil
        Task {
            defer { Self.discardInboxCopy(url) }
            do { take(try await Task.detached { try Reader.open(url) }.value) } catch { phase = .pick; trouble = error }
        }
    }
    /// iOS copies files that are not opened in place into our Documents/Inbox. Only those copies are ours to remove.
    static func discardInboxCopy(_ url: URL) {
        guard url.isFileURL, let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first else { return }
        let inbox = docs.appendingPathComponent("Inbox", isDirectory: true).standardizedFileURL.resolvingSymlinksInPath()
        let file = url.standardizedFileURL.resolvingSymlinksInPath()
        guard file.deletingLastPathComponent().path == inbox.path else { return }
        try? FileManager.default.removeItem(at: file)
    }
    func take(picture data: Data?) {
        guard let data else { trouble = ApiError(0, "read_failed"); return }
        guard data.count <= Reader.maxPicture else { trouble = ApiError(0, "too_large"); return }
        take(.picture(data, name: nil))
    }
    /// What is on the clipboard: a receipt copied as text, as a picture or as a PDF.
    func paste(_ items: [NSItemProvider]) {
        trouble = nil
        let kinds: [(UTType, (Data) -> Reader.Input?)] = [(.pdf, { .pdf($0, name: nil) }), (.image, { .picture($0, name: nil) }),
            (.utf8PlainText, { String(data: $0, encoding: .utf8)?.trimmingCharacters(in: .whitespacesAndNewlines).nonEmpty.map { .text($0) } })]
        for (type, make) in kinds {
            guard let p = items.first(where: { $0.hasItemConformingToTypeIdentifier(type.identifier) }) else { continue }
            phase = .reading
            _ = p.loadDataRepresentation(forTypeIdentifier: type.identifier) { data, _ in
                Task { @MainActor in
                    if let data, data.count > (type == .image ? Reader.maxPicture : Reader.maxDocument) { self.phase = .pick; self.trouble = ApiError(0, "too_large") }
                    else if let i = data.flatMap(make) { self.take(i) } else { self.phase = .pick; self.trouble = Nothing() }
                }
            }
            return
        }
        trouble = Nothing()
    }
    struct Nothing: LocalizedError { var errorDescription: String? { S("share_nothing") } }

    /// Starts from a file already read, for example one that arrived before sign-in.
    func open(_ i: Reader.Input) { take(i) }

    private func take(_ i: Reader.Input) {
        input = i; preview = nil
        if case .picture(let data, _) = i { preview = Reader.picture(data) }
        phase = .choose
        loadAccounts()
    }
    func loadAccounts() {
        guard let app, let repo = app.repo else { return }
        accountsError = nil
        Task {
            do {
                let open = try await repo.accounts().filter(\.isConnected)
                accounts = open
                if accountId == nil { accountId = open.first { $0.id == app.sessions.lastAccount }?.id ?? (open.count == 1 ? open[0].id : nil) }
            } catch { accountsError = error }
        }
    }

    func check() {
        guard let app, let repo = app.repo, let id = accountId, let input else { return }
        app.sessions.lastAccount = id
        phase = .checking; result = nil; error = nil; saveError = nil
        Task {
            do {
                if payload == nil {
                    let (r, image) = try await Task.detached(priority: .userInitiated) { try Reader.read(input) }.value
                    payload = r; ocr = r.ocr
                    if let image { preview = image }
                }
                result = try await repo.ingestReceipt(id, payload!, direction: answered ?? direction, dryRun: true).results.first
            } catch { self.error = error }
            phase = .review
        }
    }
    func answer(_ d: Direction) { answered = d; check() }
    func back() { phase = .choose; answered = nil; result = nil; error = nil }
    func save() {
        guard let app, let repo = app.repo, let id = accountId, let payload, savable else { return }
        phase = .saving; saveError = nil
        Task {
            do {
                if let r = try await repo.ingestReceipt(id, payload, direction: answered ?? direction, dryRun: false).results.first { result = r; saved = true }
                app.changed()
            } catch { self.saveError = error }
            phase = .done
        }
    }
}

struct ReceiptSheet: View {
    @ObservedObject var flow: ReceiptFlow
    @EnvironmentObject private var app: AppModel
    @State private var photo: PhotosPickerItem?
    @State private var files = false
    @State private var zoomed = false

    var body: some View {
        NavigationStack {
            Group {
                switch flow.phase {
                case .pick: pick
                case .reading: busy("share_reading")
                case .choose: choose
                case .checking: busy("share_checking")
                case .saving: busy("share_saving")
                case .review: review
                case .done: done
                }
            }
            .screen(S(flow.phase == .review || flow.phase == .saving ? "share_review_title" : flow.phase == .done && flow.saved ? "share_done_title" : "share_title"))
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button { app.receipt = nil } label: { Image(systemName: "xmark") }.accessibilityLabel(S("action_close")).disabled(flow.phase == .saving) } }
            .safeAreaInset(edge: .bottom) { actions }
        }
        .interactiveDismissDisabled(flow.phase == .saving)
        .fullScreenCover(isPresented: $zoomed) { if let image = flow.preview { Zoomed(image: image) } }
        .privacyCurtain()
    }

    private func busy(_ key: String) -> some View {
        VStack(spacing: 12) { ProgressView(); Text(S(key)).font(.body15).foregroundStyle(Look.muted) }.frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private var pick: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(S("add_intro")).font(.body15).padding(.bottom, 6)
            if let e = flow.trouble { ErrorText(e) }
            // The system's own button: pasting this way asks for no permission.
            HStack { row("doc.on.clipboard", "add_paste"); PasteButton(supportedContentTypes: [.pdf, .image, .utf8PlainText]) { p in Task { @MainActor in flow.paste(p) } }.labelStyle(.titleOnly).buttonBorderShape(.capsule).tint(Look.primary) }.modifier(Tile())
            PhotosPicker(selection: $photo, matching: .images) { row("photo", "add_photo", true).modifier(Tile()) }.buttonStyle(.plain)
            Button { files = true } label: { row("doc", "add_file", true).modifier(Tile()) }.buttonStyle(.plain)
            Text(S("add_hint")).font(.small).foregroundStyle(Look.muted).padding(.top, 6)
        }
        .padding(.top, 12).page()
        .onChange(of: photo) {
            guard let p = photo else { return }
            photo = nil
            Task { flow.take(picture: try? await p.loadTransferable(type: Data.self)) }
        }
        .fileImporter(isPresented: $files, allowedContentTypes: [.pdf, .image, .plainText]) { r in
            switch r { case .success(let url): flow.take(file: url); case .failure: flow.trouble = ApiError(0, "read_failed") }
        }
    }
    private func row(_ icon: String, _ key: String, _ more: Bool = false) -> some View {
        HStack(spacing: 14) {
            Image(systemName: icon).foregroundStyle(Look.primary).frame(width: 26)
            Text(S(key)).font(.plex(15, .medium)).frame(maxWidth: .infinity, alignment: .leading)
            if more { Image(systemName: "chevron.right").font(.caption).foregroundStyle(Look.faint) }
        }
    }
    struct Tile: ViewModifier {
        func body(content: Content) -> some View {
            content.padding(.horizontal, 16).frame(minHeight: 60).background(Look.card, in: RoundedRectangle(cornerRadius: 10)).overlay(RoundedRectangle(cornerRadius: 10).strokeBorder(Look.hair)).contentShape(Rectangle())
        }
    }

    private var choose: some View {
        VStack(alignment: .leading, spacing: 0) {
            SectionLabel(S("share_received"))
            Card { summary.padding(.vertical, 6) }
            SectionLabel(S("share_account"))
            if let e = flow.accountsError { ErrorText(e); Button(S("action_retry")) { flow.loadAccounts() }.frame(minHeight: 44) }
            else if let list = flow.accounts {
                if list.isEmpty { Text(S("share_no_accounts")).font(.body15) } else {
                    Card { ForEach(list) { a in choice(a); if a.id != list.last?.id { Hairline() } } }
                }
            } else { ProgressView() }
            SectionLabel(S("share_direction"))
            Picker(S("share_direction"), selection: $flow.direction) {
                Text(S("share_direction_auto")).tag(Direction?.none); Text(S("direction_out")).tag(Direction?.some(.out)); Text(S("direction_in")).tag(Direction?.some(.in))
            }.pickerStyle(.segmented)
            Text(S("share_review_note")).font(.small).foregroundStyle(Look.muted).padding(.top, 12)
        }.page()
    }
    @ViewBuilder private var summary: some View {
        switch flow.input {
        case .text(let t)?: Text(t.trimmingCharacters(in: .whitespacesAndNewlines)).font(.mono(12)).lineLimit(6)
        case .pdf(_, let name)?: file("doc.richtext", name ?? "PDF", "share_pdf_note")
        case .picture(_, let name)?:
            HStack(spacing: 12) { thumbnail(56, 84); file(flow.preview == nil ? "photo" : nil, name ?? S("share_image"), "share_image_ocr_note") }
        case nil: EmptyView()
        }
    }
    private func file(_ icon: String?, _ name: String, _ note: String) -> some View {
        HStack(spacing: 12) {
            if let icon { Image(systemName: icon).foregroundStyle(Look.muted) }
            VStack(alignment: .leading, spacing: 2) { Text(name).font(.body15).lineLimit(2); Text(S(note)).font(.small).foregroundStyle(Look.muted) }
        }
    }
    @ViewBuilder private func thumbnail(_ w: CGFloat, _ h: CGFloat) -> some View {
        if let image = flow.preview {
            Image(decorative: image, scale: 1).resizable().scaledToFill().frame(width: w, height: h, alignment: .top).clipShape(RoundedRectangle(cornerRadius: 6))
                .overlay(RoundedRectangle(cornerRadius: 6).strokeBorder(Look.hair))
        }
    }
    private func choice(_ a: Account) -> some View {
        Button { flow.accountId = a.id } label: {
            HStack(spacing: 12) {
                Radio(on: flow.accountId == a.id)
                VStack(alignment: .leading, spacing: 1) {
                    Text(a.name).font(.body15)
                    Text([a.bankName, [a.branch, a.number].compactMap { $0 }.joined(separator: " / ").nonEmpty].compactMap { $0 }.joined(separator: " · ")).font(.small).foregroundStyle(Look.muted)
                }.frame(maxWidth: .infinity, alignment: .leading)
            }.padding(.vertical, 9).contentShape(Rectangle())
        }.buttonStyle(.plain).accessibilityAddTraits(flow.accountId == a.id ? .isSelected : [])
    }

    private var review: some View {
        Card {
            if let api = flow.error as? ApiError, api.needsDirection { question }
            else if let e = flow.error {
                // A refusal that the server explains with a reason this app does not know yet is shown in the server's words.
                let own = (e as? ApiError).flatMap { $0.code == "unparseable_receipt" && $0.reason != nil ? $0.message.nonEmpty : nil }
                let network = (e as? ApiError)?.code == "network_error"
                HStack(alignment: .top, spacing: 10) {
                    Image(systemName: "exclamationmark.circle").foregroundStyle(Look.error)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(own ?? S(network ? "error_network" : "share_unreadable")).font(.plex(15, .medium))
                        if own == nil, !network { Text(say(e)).font(.small).foregroundStyle(Look.muted) }
                    }
                }.padding(.vertical, 8)
            } else if let r = flow.result { found(r) }
        }.padding(.top, 12).page()
    }

    private var done: some View {
        Card {
            if flow.saved {
                if let r = flow.result { found(r) }
            } else {
                VStack(alignment: .leading, spacing: 10) {
                    if let e = flow.saveError { ErrorText(e) }
                    if let r = flow.result { found(r) }
                }.padding(.vertical, 4)
            }
        }.padding(.top, 12).page()
    }
    private var question: some View {
        VStack(alignment: .leading, spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                Text(S("share_direction_unknown_title")).font(.plex(15, .medium))
                Text(S("share_direction_unknown_body")).font(.small).foregroundStyle(Look.muted)
            }
            HStack(spacing: 8) {
                Button(S("share_direction_choose_out")) { flow.answer(.out) }
                Button(S("share_direction_choose_in")) { flow.answer(.in) }
            }.buttonStyle(Wide(filled: false))
        }.padding(.vertical, 8)
    }

    @ViewBuilder private func found(_ r: IngestItemResult) -> some View {
        let bad = r.status == .rejected
        Label(status(r), systemImage: bad ? "exclamationmark.circle" : "checkmark.circle").font(.plex(14, .medium))
            .foregroundStyle(bad ? Look.error : r.status == .duplicate ? Look.muted : r.status == .unconfirmed ? Look.warning : Look.moneyIn).padding(.vertical, 6)
        HStack(alignment: .top, spacing: 12) {
            if flow.ocr, flow.preview != nil {
                Button { zoomed = true } label: { thumbnail(92, 150) }.buttonStyle(.plain).accessibilityLabel(S("share_source_image"))
            }
            VStack(alignment: .leading, spacing: 6) {
                if let id = r.entry?.e2eId ?? r.e2eId {
                    let warn = flow.ocr || r.repaired == true
                    pixId(id, spaced: true).font(.mono()).padding(warn ? 6 : 0).background(warn ? Look.warningSoft : .clear, in: RoundedRectangle(cornerRadius: 4))
                }
                if let e = r.entry {
                    amountText(e.amountCents, e.direction, 22).minimumScaleFactor(0.6)
                    Text(Dates.seconds(e.occurredAt)).font(.body15)
                }
            }.frame(maxWidth: .infinity, alignment: .leading)
        }.padding(.bottom, 8)
        if let e = r.entry {
            Field(S("field_direction"), S(e.direction == .in ? "direction_in" : "direction_out") + (e.kind == .refund ? " · " + S("kind_refund") : ""))
            Field(S("field_counterparty"), [e.counterparty?.name, e.counterparty?.document].compactMap { $0 }.joined(separator: "\n").nonEmpty)
            Field(S("field_bank"), e.counterparty?.bankName ?? e.counterparty?.ispb)
            Field(S("field_account"), flow.account?.name ?? e.accountId)
            if let d = e.description { Field(S("field_description"), d) }
        }
        if let d = flow.answered {
            notice("arrow.up.arrow.down", "share_direction_chosen")
            // A wrong answer shows up as a holder mismatch; the other side is one tap away.
            if flow.phase == .review {
                Button(S(d == .in ? "share_direction_choose_out" : "share_direction_choose_in")) { flow.answer(d == .in ? .out : .in) }.font(.plex(14, .medium)).frame(minHeight: 44)
            }
        }
        if flow.ocr { notice("exclamationmark.triangle", "share_ocr_warning", true) }
        if r.repaired == true { notice("exclamationmark.triangle", "share_repaired_warning", true) }
        if r.confirms != nil { notice("link", flow.saved ? "share_confirmed_done" : "share_confirms") }
    }
    private func notice(_ icon: String, _ key: String, _ warn: Bool = false) -> some View {
        HStack(alignment: .top, spacing: 8) { Image(systemName: icon); Text(S(key)) }.font(.small).foregroundStyle(warn ? Look.warning : Look.onPrimarySoft)
            .padding(10).frame(maxWidth: .infinity, alignment: .leading).background(warn ? Look.warningSoft : Look.primarySoft.opacity(0.5), in: RoundedRectangle(cornerRadius: 6)).padding(.top, 6)
    }
    private func status(_ r: IngestItemResult) -> String {
        switch r.status {
        case .created: return S(flow.saved ? "status_created" : "status_will_create")
        case .merged: return S(flow.saved ? "status_merged" : "status_will_merge")
        case .duplicate: return S("status_duplicate")
        case .unconfirmed: return S("status_unconfirmed")
        case .rejected:
            let known = ["invalid_e2e_id", "invalid_amount", "invalid_timestamp", "conflict", "holder_mismatch"]
            let why = r.reason.flatMap { known.contains($0) ? S("reason_" + $0) : nil } ?? r.message ?? (r.reason == "invalid_item" ? S("reason_invalid_item") : r.reason ?? "?")
            return S("status_rejected", why)
        }
    }

    @ViewBuilder private var actions: some View {
        Group {
            switch flow.phase {
            case .choose: Button(S("share_read_action")) { flow.check() }.buttonStyle(Wide()).disabled(flow.accountId == nil)
            case .review:
                HStack(spacing: 8) {
                    Button(S("action_back")) { flow.back() }.buttonStyle(Wide(filled: false))
                    Button(S("share_save_action")) { flow.save() }.buttonStyle(Wide()).disabled(!flow.savable)
                }
            case .done:
                if flow.saved {
                    HStack(spacing: 8) {
                        Button(S("share_open_history")) { app.receipt = nil; app.historyPath = []; app.tab = .history }.buttonStyle(Wide(filled: false))
                        Button(S("reveal_done")) { app.receipt = nil }.buttonStyle(Wide())
                    }
                } else {
                    HStack(spacing: 8) {
                        Button(S("action_back")) { flow.phase = .review }.buttonStyle(Wide(filled: false))
                        Button(S("share_save_action")) { flow.save() }.buttonStyle(Wide()).disabled(!flow.savable)
                    }
                }
            default: EmptyView()
            }
        }.padding(.horizontal, 16).padding(.vertical, 10).frame(maxWidth: 640).frame(maxWidth: .infinity).background(Look.ground)
    }
}

/// The picture on its own, to compare the id with it.
struct Zoomed: View {
    let image: CGImage
    @Environment(\.dismiss) private var dismiss
    @State private var big = false
    var body: some View {
        GeometryReader { g in
            ScrollView([.horizontal, .vertical]) {
                Image(decorative: image, scale: 1).resizable().scaledToFit().frame(width: g.size.width * (big ? 2.5 : 1), height: big ? nil : g.size.height).onTapGesture { withAnimation { big.toggle() } }
            }
        }
        .background(.black)
        .overlay(alignment: .topTrailing) {
            Button { dismiss() } label: { Image(systemName: "xmark").font(.body.bold()).foregroundStyle(.white).frame(width: 44, height: 44).background(.black.opacity(0.5), in: Circle()) }.padding(12).accessibilityLabel(S("action_close"))
        }
        .privacyCurtain()
    }
}

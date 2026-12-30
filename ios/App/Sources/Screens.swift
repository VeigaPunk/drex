import DrexCore
import SwiftUI

struct Export: View {
    @EnvironmentObject private var app: AppModel
    @State private var agents = false
    var body: some View {
        VStack(spacing: 0) {
            Picker(S("tab_export"), selection: $agents) { Text(S("export_tab_file")).tag(false); Text(S("export_tab_agent")).tag(true) }
                .pickerStyle(.segmented).padding(.horizontal, 16).padding(.vertical, 8)
            if agents { AgentAccess() } else { FileExport() }
        }.screen(S("tab_export"))
    }
}

struct FileExport: View {
    @EnvironmentObject private var app: AppModel
    @State private var format = ExportFormat.jsonl
    @State private var raw = false
    @State private var busy = false
    @State private var error: Error?
    @State private var last: URL?
    @State private var shared: Shared?
    @State private var accounts: [Account] = []

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            SectionLabel(S("export_format"))
            Card {
                ForEach(ExportFormat.allCases, id: \.self) { f in
                    if f != .jsonl { Hairline() }
                    Button { format = f; if f == .csv { raw = false } } label: {
                        HStack(spacing: 12) {
                            Radio(on: format == f)
                            VStack(alignment: .leading, spacing: 1) {
                                Text("." + f.rawValue).font(.mono(16))
                                Text(S("format_" + f.rawValue)).font(.small).foregroundStyle(Look.muted).multilineTextAlignment(.leading)
                            }.frame(maxWidth: .infinity, alignment: .leading)
                        }.padding(.vertical, 9).contentShape(Rectangle())
                    }.buttonStyle(.plain).accessibilityAddTraits(format == f ? .isSelected : [])
                }
            }
            Card {
                Toggle(isOn: $raw) {
                    Text(S("export_include_raw")).font(.body15)
                    Text(S(format == .csv ? "export_include_raw_csv" : "export_include_raw_help")).font(.small).foregroundStyle(Look.muted)
                }.disabled(format == .csv).padding(.vertical, 4)
            }.padding(.top, 12)
            SectionLabel(S("export_filters"))
            Card {
                HStack {
                    Text(filters).font(.body15).frame(maxWidth: .infinity, alignment: .leading)
                    Button(S("action_edit")) { app.openFilters = true; app.historyPath = []; app.tab = .history }.font(.plex(15, .medium)).frame(minHeight: 44)
                }
            }
            if let error { ErrorText(error).padding(.top, 12) }
            Button(action: export) { if busy { ProgressView() } else { Label(S("action_export_share"), systemImage: "square.and.arrow.down") } }
                .buttonStyle(Wide()).disabled(busy).padding(.top, 20)
            if let last {
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(last.lastPathComponent).font(.mono(12)).accessibilityIdentifier("exported")
                        Text(ByteCountFormatter.string(fromByteCount: Int64((try? last.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0), countStyle: .file)).font(.small).foregroundStyle(Look.muted)
                    }.frame(maxWidth: .infinity, alignment: .leading)
                    Button { shared = Shared(value: last) } label: { Image(systemName: "square.and.arrow.up").frame(width: 44, height: 44) }.accessibilityLabel(S("action_share"))
                }.padding(.top, 12)
            }
        }.page().sharing($shared)
            .task { if let repo = app.repo { accounts = (try? await repo.accounts()) ?? [] } }
    }

    private func export() {
        guard let repo = app.repo else { return }
        busy = true; error = nil
        let filter = app.filter, format = format, raw = raw && format != .csv
        Task {
            do {
                try FileManager.default.createDirectory(at: AppModel.exports, withIntermediateDirectories: true)
                let file = AppModel.exports.appendingPathComponent("drex-\(Dates.file(Date())).\(format.rawValue)")
                try await repo.export(filter, format: format, includeRaw: raw, to: file)
                last = file
                shared = Shared(value: file)
            } catch { self.error = error }
            busy = false
        }
    }
    private var filters: String {
        let f = app.filter
        if f.isEmpty { return S("export_whole_history") }
        var parts: [String] = []
        if let q = f.q { parts.append("“\(q)”") }
        if let d = f.direction { parts.append(S(d == .in ? "direction_in" : "direction_out")) }
        if let k = f.kind { parts.append(S(k == .pix ? "kind_pix" : "kind_refund")) }
        if let id = f.accountId { parts.append(accounts.first { $0.id == id }?.name ?? S("export_one_account")) }
        if f.from != nil || f.to != nil { parts.append([f.from, f.to].compactMap { $0.map(Dates.day) }.joined(separator: " – ")) }
        if let m = f.minCents { parts.append("≥ " + Money.brl(m)) }
        if let m = f.maxCents { parts.append("≤ " + Money.brl(m)) }
        return parts.joined(separator: " · ")
    }
}

struct AgentAccess: View {
    @EnvironmentObject private var app: AppModel
    @State private var label = ""
    @State private var tokens: [TokenInfo]?
    @State private var error: Error?
    @State private var busy = false
    @State private var revoking: TokenInfo?

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(S("agent_title")).font(.heading).padding(.top, 12)
            Text(S("agent_body")).font(.small).foregroundStyle(Look.muted).padding(.top, 2).padding(.bottom, 12)
            Entry(label: S("agent_label"), text: $label, hint: S("agent_label_default"))
            Button(S("agent_create")) {
                busy = true
                act { repo in
                    defer { busy = false }
                    let made = try await repo.createReadToken(label.trimmingCharacters(in: .whitespaces).nonEmpty ?? S("agent_label_default"))
                    label = ""
                    app.reveal = .agent(token: made.token, base: repo.baseUrl)
                    await load()
                }
            }.buttonStyle(Wide()).disabled(busy).padding(.top, 8)
            if let error { ErrorText(error).padding(.top, 8) }
            SectionLabel(S("tokens_title"))
            if let tokens {
                if tokens.isEmpty { Text(S("tokens_empty")).font(.body15).foregroundStyle(Look.muted) } else {
                    Card { ForEach(tokens) { t in row(t); if t.id != tokens.last?.id { Hairline() } } }
                }
            } else if error == nil { ProgressView() }
        }
        .page().task { await load() }
        .alert(revoking.map { S("revoke_title", $0.label ?? $0.id) } ?? "", isPresented: Binding { revoking != nil } set: { if !$0 { revoking = nil } }, presenting: revoking) { t in
            Button(S("action_revoke"), role: .destructive) { act { try await $0.revokeToken(t.id); await load() } }
            Button(S("action_cancel"), role: .cancel) {}
        } message: { _ in Text(S("revoke_body")) }
    }
    private func load() async {
        guard let repo = app.repo else { return }
        do { tokens = try await repo.tokens() } catch { if !Task.isCancelled { self.error = error } }
    }
    private func act(_ work: @escaping (PixRepository) async throws -> Void) {
        guard let repo = app.repo else { return }
        error = nil
        Task { do { try await work(repo) } catch { self.error = error } }
    }
    private func row(_ t: TokenInfo) -> some View {
        HStack {
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 8) { Text(t.label ?? t.id).font(.body15); Text(t.scope).font(.mono(12)).foregroundStyle(Look.primary) }
                Text(S("token_created", Dates.dateTime(t.createdAt)) + " · " + (t.lastUsedAt.map { S("token_last_used", Dates.dateTime($0)) } ?? S("token_never_used"))).font(.small).foregroundStyle(Look.muted)
            }.frame(maxWidth: .infinity, alignment: .leading)
            Button { revoking = t } label: { Image(systemName: "trash").foregroundStyle(Look.muted).frame(width: 44, height: 44) }.buttonStyle(.plain).accessibilityLabel(S("action_revoke") + " " + (t.label ?? t.id))
        }.padding(.vertical, 4)
    }
}

struct Settings: View {
    @EnvironmentObject private var app: AppModel
    @State private var owner: Owner?
    @State private var error: Error?
    @State private var leaving = false
    @State private var erasing = false

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            SectionLabel(S("settings_server"))
            Card {
                if app.repo?.isSample == true { Field(S("settings_mode"), S("settings_mode_sample")) } else {
                    Field(S("settings_address"), app.repo?.baseUrl, mono: true)
                    Field(S("settings_token"), S("settings_token_stored"))
                }
            }
            SectionLabel(S("settings_owner"))
            Card {
                Field(S("settings_owner_name"), owner?.name)
                Field(S(owner?.documentType == "cnpj" ? "settings_cnpj" : "settings_cpf"), owner.map { Documents.format($0.document) }, mono: true)
                Field(S("settings_owner_since"), owner.map { Dates.dateTime($0.createdAt) })
                Field(S("settings_owner_id"), owner?.id, mono: true)
            }
            if let error { ErrorText(error).padding(.top, 8) }
            Button(S("action_sign_out")) { leaving = true }.buttonStyle(Wide(filled: false)).padding(.top, 20)
            Button(S("action_erase_owner")) { erasing = true }.buttonStyle(Wide(filled: false, color: Look.error)).disabled(owner == nil).padding(.top, 8)
            SectionLabel(S("settings_about"))
            Card {
                Text(S("about_notice")).font(.small).padding(.vertical, 6)
                Text(S("about_never_asks")).font(.small).foregroundStyle(Look.muted).padding(.bottom, 6)
                Field(S("settings_version"), Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String, mono: true)
                Field(S("settings_fonts"), S("settings_fonts_value"))
            }
        }
        .page().screen(S("tab_settings"))
        .task {
            guard let repo = app.repo else { return }
            do { owner = try await repo.owner(); error = nil } catch { if !Task.isCancelled { self.error = error } }
        }
        .alert(S("sign_out_title"), isPresented: $leaving) {
            Button(S("action_sign_out"), role: .destructive) { app.signOut() }
            Button(S("action_cancel"), role: .cancel) {}
        } message: { Text(S(app.repo?.isSample == true ? "sign_out_sample_body" : "sign_out_body")) }
        .sheet(isPresented: $erasing) { if let owner { EraseSheet(owner: owner).environmentObject(app).tint(Look.primary) } }
    }
}

struct EraseSheet: View {
    let owner: Owner
    @EnvironmentObject private var app: AppModel
    @Environment(\.dismiss) private var dismiss
    @State private var typed = ""
    @State private var busy = false
    @State private var error: Error?
    var body: some View {
        NavigationStack {
            VStack(alignment: .leading, spacing: 12) {
                Text(S("erase_body")).font(.body15)
                Entry(label: S("erase_type", Documents.format(owner.document)), text: $typed, mono: true).keyboardType(.numbersAndPunctuation).autocorrectionDisabled()
                if let error { ErrorText(error) }
                Button(S("action_erase")) {
                    guard let repo = app.repo else { return }
                    busy = true
                    Task { do { try await repo.deleteOwner(); dismiss(); app.signOut() } catch { self.error = error }; busy = false }
                }.buttonStyle(Wide(color: Look.error)).disabled(Documents.normalize(typed) != owner.document || busy)
            }
            .padding(.top, 12).page().background(Look.ground).foregroundStyle(Look.ink).navigationTitle(S("erase_title")).navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button(S("action_cancel")) { dismiss() }.disabled(busy) } }
        }.interactiveDismissDisabled(busy).privacyCurtain()
    }
}

struct Onboarding: View {
    @EnvironmentObject private var app: AppModel
    private enum Step { case choose, connect, create }
    @State private var step = Step.choose
    @State private var server = ""
    @State private var token = ""
    @State private var document = ""
    @State private var name = ""
    @State private var admin = ""
    @State private var tokenTrouble: String?
    @State private var error: Error?
    @State private var busy = false

    private var base: String? { NetworkRepository.normalize(server) }
    private var doc: String { Documents.normalize(document) }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            if let notice = app.notice {
                Text(notice).font(.body15).foregroundStyle(Look.onPrimarySoft).frame(maxWidth: .infinity, alignment: .leading)
                    .padding(12).background(Look.primarySoft, in: RoundedRectangle(cornerRadius: 10)).padding(.bottom, 12)
            }
            if step == .choose { Color.clear.frame(height: 40) } else {
                Button { step = .choose; error = nil } label: { Image(systemName: "chevron.left").font(.body.weight(.medium)).frame(width: 44, height: 44, alignment: .leading).contentShape(Rectangle()) }.accessibilityLabel(S("action_back"))
            }
            wordmark.padding(.bottom, 28)
            switch step {
            case .choose: choose
            case .connect: connect
            case .create: create
            }
        }.padding(.horizontal, 8).page().background(Look.ground).foregroundStyle(Look.ink)
    }

    private var wordmark: some View {
        // A few lines of log, the product's own picture of itself.
        let lines = [("1b2c3d4e", "\u{2212}R$ 150,00", S("onboarding_sample_lunch")), ("7f3a9c21", "+R$ 7.800,00", S("onboarding_sample_salary")), ("c04e18b6", "\u{2212}R$ 920,00", S("onboarding_sample_condo"))]
        return VStack(alignment: .leading, spacing: 0) {
            Text(S("app_name")).font(.mono(34, .medium)).accessibilityAddTraits(.isHeader)
            Text(S("onboarding_tagline")).font(.plex(16)).foregroundStyle(Look.muted).padding(.bottom, 20)
            VStack(alignment: .leading, spacing: 3) {
                ForEach(lines, id: \.0) { id, amount, note in
                    Text("* ").foregroundColor(Look.faint) + Text(id).foregroundColor(Look.idAgent)
                        + Text("  " + amount.padding(toLength: 13, withPad: " ", startingAt: 0)).foregroundColor(amount.hasPrefix("+") ? Look.moneyIn : Look.moneyOut) + Text(note).foregroundColor(Look.idFree)
                }
            }.font(.mono()).lineLimit(1).minimumScaleFactor(0.7).padding(.horizontal, 14).padding(.vertical, 12).frame(maxWidth: .infinity, alignment: .leading)
                .background(Look.low, in: RoundedRectangle(cornerRadius: 10)).overlay(RoundedRectangle(cornerRadius: 10).strokeBorder(Look.hair)).accessibilityHidden(true)
        }
    }

    private var choose: some View {
        VStack(alignment: .leading, spacing: 10) {
            option("server.rack", "onboarding_connect", "onboarding_connect_body") { step = .connect }
            option("person.badge.plus", "onboarding_create", "onboarding_create_body") { step = .create }
            option("flask", "onboarding_sample", "onboarding_sample_body") { app.openSample() }
            Text(S("about_notice")).font(.small).foregroundStyle(Look.muted).padding(.top, 14)
        }
    }
    private func option(_ icon: String, _ title: String, _ body: String, _ tap: @escaping () -> Void) -> some View {
        Button(action: tap) {
            HStack(spacing: 14) {
                Image(systemName: icon).foregroundStyle(Look.primary).frame(width: 26)
                VStack(alignment: .leading, spacing: 2) {
                    Text(S(title)).font(.plex(15, .medium))
                    Text(S(body)).font(.small).foregroundStyle(Look.muted).multilineTextAlignment(.leading)
                }.frame(maxWidth: .infinity, alignment: .leading)
                Image(systemName: "chevron.right").font(.caption).foregroundStyle(Look.faint)
            }.padding(16).background(Look.card, in: RoundedRectangle(cornerRadius: 10)).overlay(RoundedRectangle(cornerRadius: 10).strokeBorder(Look.hair)).contentShape(Rectangle())
        }.buttonStyle(.plain)
    }

    private var serverField: some View {
        let bad = !server.trimmingCharacters(in: .whitespaces).isEmpty && base == nil
        return Entry(label: S("onboarding_server"), text: $server, hint: "https://pix.example.com", help: S(bad ? "onboarding_server_https_only" : "onboarding_server_help"), bad: bad, mono: true)
            .keyboardType(.URL).textContentType(.URL).autocorrectionDisabled().textInputAutocapitalization(.never)
    }
    private func go(_ key: String, on: Bool, _ work: @escaping () async throws -> Void) -> some View {
        VStack(spacing: 8) {
            if let error { ErrorText(error) }
            Button {
                busy = true; error = nil
                Task { do { try await work() } catch { self.error = error }; busy = false }
            } label: { if busy { ProgressView() } else { Text(S(key)) } }.buttonStyle(Wide()).disabled(!on || busy)
        }.padding(.top, 12)
    }

    @ViewBuilder private var connect: some View {
        Text(S("onboarding_connect")).font(.title).padding(.bottom, 8)
        serverField
        Entry(label: S("onboarding_owner_token"), text: $token, help: S(tokenTrouble ?? "onboarding_owner_token_help"), bad: tokenTrouble != nil, mono: true, secret: true)
            .autocorrectionDisabled().textInputAutocapitalization(.never).onChange(of: token) { tokenTrouble = nil }
        go("action_connect", on: base != nil && !token.isEmpty) {
            let t = token.trimmingCharacters(in: .whitespacesAndNewlines)
            guard let base, t.hasPrefix("drx_owner_") else { tokenTrouble = "onboarding_owner_token_wrong"; return }
            do {
                // Both calls: the second is refused to anything but an owner token.
                let repo = NetworkRepository(baseUrl: base, token: t)
                _ = try await repo.owner()
                _ = try await repo.accounts()
                try app.signIn(base, t)
            } catch let e as ApiError where e.status == 401 { tokenTrouble = "onboarding_owner_token_refused" }
        }
    }

    @ViewBuilder private var create: some View {
        let bad = !document.isEmpty && !Documents.isValid(doc)
        Text(S("onboarding_create")).font(.title).padding(.bottom, 8)
        serverField
        Entry(label: S("onboarding_document"), text: $document, help: S(bad ? "document_invalid" : "onboarding_document_help"), bad: bad, mono: true)
            .keyboardType(.numbersAndPunctuation).autocorrectionDisabled().textInputAutocapitalization(.characters)
        Entry(label: S("onboarding_name"), text: $name).textInputAutocapitalization(.words)
        // Sent with this one request only, never stored.
        Entry(label: S("onboarding_admin_token"), text: $admin, help: S("onboarding_admin_token_help"), mono: true, secret: true).autocorrectionDisabled().textInputAutocapitalization(.never)
        go("action_create_owner", on: base != nil && Documents.isValid(doc) && !name.trimmingCharacters(in: .whitespaces).isEmpty) {
            guard let base else { return }
            let made = try await NetworkRepository.createOwner(baseUrl: base, document: doc, name: name.trimmingCharacters(in: .whitespaces), adminToken: admin.nonEmpty)
            // Shown even if the Keychain refuses it: this token is the only key to the new history.
            var trouble: Error?
            do { try app.signIn(base, made.token) } catch { trouble = error }
            app.reveal = .owner(token: made.token, base: base)
            if let trouble { throw trouble }
        }
    }
}

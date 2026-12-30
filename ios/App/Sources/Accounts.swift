import DrexCore
import SwiftUI

extension Connector {
    var title: String { S(self == .api ? "connector_api" : self == .bcbPixWebhook ? "connector_bcb" : self == .openFinance ? "connector_of" : "connector_receipt") }
    var explanation: String { S(self == .api ? "connector_api_body" : self == .bcbPixWebhook ? "connector_bcb_body" : self == .openFinance ? "connector_of_body" : "connector_receipt_body") }
}

struct Accounts: View {
    @EnvironmentObject private var app: AppModel
    @State private var accounts: [Account]?
    @State private var error: Error?
    @State private var actionError: Error?
    @State private var attempt = 0
    @State private var rotating: Account?
    @State private var leaving: Account?
    @State private var purging: Account?

    var body: some View {
        Group {
            if let accounts { list(accounts) } else if let error { ErrorState(error: error) { attempt += 1 } } else { Loading() }
        }
        .screen(S("tab_accounts"))
        .task(id: "\(attempt)-\(app.version)") {
            guard let repo = app.repo else { return }
            error = nil
            do { accounts = try await repo.accounts() } catch { if !Task.isCancelled { self.error = error } }
        }
        .alert(S("rotate_title"), isPresented: shown($rotating), presenting: rotating) { a in
            Button(S("action_rotate")) {
                act { app.reveal = .ingest(account: a.name, connector: a.connector, keys: try await $0.rotateToken(a.id), base: $0.baseUrl, rotated: true) }
            }
            Button(S("action_cancel"), role: .cancel) {}
        } message: { Text(S("rotate_body", $0.name)) }
        .alert(leaving.map { S("disconnect_title", $0.name) } ?? "", isPresented: shown($leaving), presenting: leaving) { a in
            Button(S("disconnect_keep")) { act { try await $0.disconnectAccount(a.id, purge: false); attempt += 1 } }
            Button(S("disconnect_purge"), role: .destructive) { ask(a) }
            Button(S("action_cancel"), role: .cancel) {}
        } message: { _ in Text(S("disconnect_body")) }
        .alert(purging.map { S("purge_title", $0.name) } ?? "", isPresented: shown($purging), presenting: purging) { a in
            Button(S("action_erase"), role: .destructive) { act { try await $0.disconnectAccount(a.id, purge: true); app.changed() } }
            Button(S("action_cancel"), role: .cancel) {}
        } message: { Text(S("purge_body", N("pix_count", $0.pixCount ?? 0), N("unconfirmed_count", $0.unconfirmedCount ?? 0))) }
    }
    private func shown(_ item: Binding<Account?>) -> Binding<Bool> { Binding { item.wrappedValue != nil } set: { if !$0 { item.wrappedValue = nil } } }
    /// The second question comes once the first is off the screen.
    private func ask(_ a: Account) { Task { try? await Task.sleep(nanoseconds: 400_000_000); purging = a } }
    private func act(_ work: @escaping (PixRepository) async throws -> Void) {
        guard let repo = app.repo else { return }
        actionError = nil
        Task { do { try await work(repo) } catch { actionError = error } }
    }

    private func list(_ all: [Account]) -> some View {
        let gone = all.filter { !$0.isConnected }
        return VStack(alignment: .leading, spacing: 10) {
            if let actionError { ErrorText(actionError) }
            if all.isEmpty { Text(S("accounts_empty")).font(.body15).foregroundStyle(Look.muted).padding(.vertical, 24) }
            ForEach(all.filter(\.isConnected)) { card($0) }
            NavigationLink(value: Route.connect) { Label(S("action_connect_account"), systemImage: "plus") }.buttonStyle(Wide()).padding(.top, 6)
            if !gone.isEmpty { SectionLabel(S("accounts_disconnected")).padding(.bottom, -10); ForEach(gone) { card($0) } }
        }.padding(.top, 8).page()
    }

    private func card(_ a: Account) -> some View {
        Card {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 1) {
                    Text(a.name).font(.heading).foregroundStyle(a.isConnected ? Look.ink : Look.muted)
                    Text(a.bankName ?? S("bank_unknown", a.ispb)).font(.small).foregroundStyle(Look.muted)
                    if let at = [a.branch, a.number].compactMap({ $0 }).joined(separator: " / ").nonEmpty { Text(at).font(.mono(12)).foregroundStyle(Look.muted) }
                }.lineLimit(1).padding(.vertical, 6).frame(maxWidth: .infinity, alignment: .leading)
                Menu {
                    if a.isConnected {
                        Button { rotating = a } label: { Label(S("action_rotate_token"), systemImage: "arrow.triangle.2.circlepath") }
                        Button { leaving = a } label: { Label(S("action_disconnect"), systemImage: "minus.circle") }
                    }
                    Button(role: .destructive) { purging = a } label: { Label(S("action_purge"), systemImage: "trash") }
                } label: { Image(systemName: "ellipsis").foregroundStyle(Look.muted).frame(width: 44, height: 44).contentShape(Rectangle()) }
                    .accessibilityLabel(S("action_more") + " " + a.name).padding(.trailing, -10)
            }
            Flow(gap: 10) {
                Text(a.connector.title).font(.tiny).foregroundStyle(Look.onTag).padding(.horizontal, 6).padding(.vertical, 2).background(Look.tag, in: RoundedRectangle(cornerRadius: 4))
                Text(N("pix_count", a.pixCount ?? 0)).font(.plex(13, .medium, .footnote)).monospacedDigit()
                if let n = a.unconfirmedCount, n > 0 {
                    NavigationLink(value: Route.unconfirmed) { Text(N("unconfirmed_count", n)).font(.plex(13, .medium, .footnote)).foregroundStyle(Look.warning).frame(minHeight: 44).contentShape(Rectangle()) }.buttonStyle(.plain)
                }
            }.padding(.top, 4)
            Text(a.disconnectedAt.map { S("account_disconnected_at", Dates.dateTime($0)) } ?? a.lastIngestAt.map { S("account_last_ingest", Dates.dateTime($0)) } ?? S("account_never_ingested"))
                .font(.small).foregroundStyle(Look.muted).padding(.top, 4).padding(.bottom, 6)
        }
    }
}

struct Connect: View {
    @EnvironmentObject private var app: AppModel
    @Environment(\.dismiss) private var dismiss
    @State private var bank: Bank?
    @State private var picking = false
    @State private var busy = false
    @State private var branch = ""
    @State private var number = ""
    @State private var label = ""
    @State private var holder = ""
    @State private var connector = Connector.receipt
    @State private var error: Error?

    private var document: String { Documents.normalize(holder) }
    private var bad: Bool { !holder.isEmpty && !Documents.isValid(document) }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            SectionLabel(S("connect_bank"))
            Button { picking = true } label: {
                HStack(spacing: 12) {
                    Image(systemName: "building.columns").foregroundStyle(Look.muted)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(bank?.displayName ?? S("connect_pick_bank")).font(.plex(16))
                        if let bank { Text("\(bank.ispb) · \(bank.name)").font(.mono(11)).foregroundStyle(Look.muted).multilineTextAlignment(.leading) }
                    }.frame(maxWidth: .infinity, alignment: .leading)
                    Image(systemName: "chevron.right").font(.caption).foregroundStyle(Look.faint)
                }.padding(14).background(Look.card, in: RoundedRectangle(cornerRadius: 6)).overlay(RoundedRectangle(cornerRadius: 6).strokeBorder(Look.outline)).contentShape(Rectangle())
            }.buttonStyle(.plain)
            SectionLabel(S("connect_account_details"))
            HStack(spacing: 8) {
                Entry(label: S("connect_branch"), text: $branch).frame(maxWidth: 120)
                Entry(label: S("connect_number"), text: $number)
            }.keyboardType(.numbersAndPunctuation).autocorrectionDisabled()
            Entry(label: S("connect_label"), text: $label, hint: S("connect_label_hint"))
            Entry(label: S("connect_holder"), text: $holder, help: S(bad ? "document_invalid" : "connect_holder_help"), bad: bad, mono: true)
                .keyboardType(.numbersAndPunctuation).autocorrectionDisabled().textInputAutocapitalization(.characters)
            SectionLabel(S("connect_connector"))
            Text(S("connect_connector_help")).font(.small).foregroundStyle(Look.muted).padding(.bottom, 8)
            VStack(spacing: 8) { ForEach(Connector.allCases, id: \.self, content: option) }
            if let error { ErrorText(error).padding(.top, 12) }
            Button(action: create) { if busy { ProgressView() } else { Text(S("action_connect_account")) } }
                .buttonStyle(Wide()).disabled(bank == nil || holder.isEmpty || bad || busy).padding(.top, 16)
        }
        .page().screen(S("connect_title"))
        .task { if holder.isEmpty, let o = try? await app.repo?.owner() { holder = Documents.format(o.document) } }
        .sheet(isPresented: $picking) { BankPicker { bank = $0; picking = false }.environmentObject(app).tint(Look.primary) }
    }

    private func option(_ c: Connector) -> some View {
        Button { connector = c } label: {
            HStack(alignment: .top, spacing: 12) {
                Radio(on: connector == c)
                VStack(alignment: .leading, spacing: 3) {
                    Text(c.title).font(.plex(15, .medium))
                    Text(c.explanation).font(.small).foregroundStyle(Look.muted).multilineTextAlignment(.leading)
                }.frame(maxWidth: .infinity, alignment: .leading)
            }
            .padding(14).background(connector == c ? Look.primarySoft.opacity(0.35) : Look.card, in: RoundedRectangle(cornerRadius: 10))
            .overlay(RoundedRectangle(cornerRadius: 10).strokeBorder(connector == c ? Look.primary : Look.hair, lineWidth: connector == c ? 1.5 : 1)).contentShape(Rectangle())
        }.buttonStyle(.plain).accessibilityAddTraits(connector == c ? .isSelected : [])
    }

    private func create() {
        guard let repo = app.repo, let bank else { return }
        func some(_ s: String) -> String? { s.trimmingCharacters(in: .whitespaces).nonEmpty }
        let new = NewAccount(ispb: bank.ispb, branch: some(branch), number: some(number), label: some(label), holderDocument: document, connector: connector)
        busy = true; error = nil
        Task {
            do {
                let made = try await repo.createAccount(new)
                app.changed()
                app.reveal = .ingest(account: made.account.label ?? bank.displayName, connector: connector, keys: IngestCredentials(token: made.ingestToken, webhook: made.webhookUrl), base: repo.baseUrl, rotated: false)
                dismiss()
            } catch { self.error = error }
            busy = false
        }
    }
}

/// A searchable list of the Pix participants that the server knows.
struct BankPicker: View {
    let pick: (Bank) -> Void
    @EnvironmentObject private var app: AppModel
    @Environment(\.dismiss) private var dismiss
    @State private var query = ""
    @State private var banks: [Bank] = []
    @State private var error: Error?

    var body: some View {
        let typed = query.trimmingCharacters(in: .whitespaces)
        NavigationStack {
            List {
                if let error { ErrorText(error).listRowBackground(Look.ground) }
                // An ISPB that is not in the list is allowed, but it must be exactly 8 digits.
                if typed.count == 8, typed.allSatisfy({ "0123456789".contains($0) }), !banks.contains(where: { $0.ispb == typed }) {
                    Button(S("bank_manual", typed)) { pick(Bank(ispb: typed, name: typed)) }.listRowBackground(Look.ground)
                }
                ForEach(banks) { b in
                    Button { pick(b) } label: {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(b.displayName).font(.plex(16))
                            Text("\(b.ispb) · \(b.name)").font(.mono(11)).foregroundStyle(Look.muted)
                        }.frame(maxWidth: .infinity, alignment: .leading).contentShape(Rectangle())
                    }.buttonStyle(.plain).listRowBackground(Look.ground)
                }
            }
            .listStyle(.plain).background(Look.ground).foregroundStyle(Look.ink).navigationTitle(S("connect_pick_bank")).navigationBarTitleDisplayMode(.inline)
            .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: S("bank_search_hint")).autocorrectionDisabled()
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button { dismiss() } label: { Image(systemName: "xmark") }.accessibilityLabel(S("action_close")) } }
        }
        .task(id: query) {
            if !query.isEmpty { try? await Task.sleep(nanoseconds: 250_000_000) }
            guard !Task.isCancelled, let repo = app.repo else { return }
            do { banks = try await repo.banks(typed); error = nil } catch { if !Task.isCancelled { self.error = error } }
        }
    }
}

/// The one place a new secret is shown. Leaving it forgets the secret.
struct RevealScreen: View {
    let reveal: Reveal
    @EnvironmentObject private var app: AppModel
    @State private var shared: Shared?

    var body: some View {
        NavigationStack {
            VStack(alignment: .leading, spacing: 0) {
                Text(title).font(.plex(22, .medium, .title2)).padding(.top, 12).padding(.bottom, 16).accessibilityAddTraits(.isHeader)
                HStack(alignment: .top, spacing: 10) {
                    Image(systemName: "key")
                    Text(S(isOwner ? "reveal_owner_warning" : "reveal_once_warning")).font(.small)
                }.foregroundStyle(Look.warning).padding(12).frame(maxWidth: .infinity, alignment: .leading).background(Look.warningSoft, in: RoundedRectangle(cornerRadius: 6))
                blocks
                Button { shared = Shared(value: text) } label: { Label(S("action_share"), systemImage: "square.and.arrow.up") }.buttonStyle(Wide(filled: false)).padding(.top, 24)
                Button(S("reveal_done")) { app.reveal = nil }.buttonStyle(Wide()).padding(.top, 8)
            }
            .page().screen("DREX", mono: true)
        }
        .sharing($shared).interactiveDismissDisabled()
    }
    private var isOwner: Bool { if case .owner = reveal { return true } else { return false } }
    private var title: String {
        switch reveal {
        case .ingest(let account, _, _, _, let rotated): return S(rotated ? "reveal_rotated_title" : "reveal_ingest_title", account)
        case .owner: return S("reveal_owner_title")
        case .agent: return S("reveal_agent_title")
        }
    }
    private var text: String {
        switch reveal {
        case .ingest(let account, _, let k, _, _): return "\(account)\ningest token: \(k.ingestToken)\nwebhook: \(k.webhookUrl)"
        case .owner(let token, let base): return "\(base)\nowner token: \(token)"
        case .agent(let token, let base): return S("agent_prompt_text", base, token)
        }
    }

    @ViewBuilder private var blocks: some View {
        switch reveal {
        case .ingest(_, let connector, let k, let base, _):
            SectionLabel(S("reveal_ingest_token")); CopyBlock(k.ingestToken, sensitive: true)
            SectionLabel(S("reveal_webhook_url")); CopyBlock(k.webhookUrl, sensitive: true)
            Text(S("reveal_webhook_help")).font(.small).foregroundStyle(Look.muted).padding(.top, 4)
            SectionLabel(S("reveal_how_to_feed", connector.title))
            let head = "curl -X POST \(base)/v1/ingest/\(connector == .api ? "pix" : "open-finance") \\\n  -H 'Authorization: Bearer \(k.ingestToken)' \\\n  -H 'Content-Type: application/json' \\\n"
            switch connector {
            case .api: CopyBlock(head + #"  -d '{"e2e_id":"E…","direction":"out","amount_cents":15000,"occurred_at":"2026-12-07T18:12:03Z"}'"#, sensitive: true)
            case .openFinance: CopyBlock(head + "  --data @transactions.json", sensitive: true)
            case .bcbPixWebhook: Text(S("reveal_feed_bcb")).font(.body15)
            case .receipt: Text(S("reveal_feed_receipt")).font(.body15)
            }
        case .owner(let token, let base):
            SectionLabel(S("reveal_owner_token")); CopyBlock(token, sensitive: true)
            SectionLabel(S("reveal_server")); CopyBlock(base)
        case .agent(let token, let base):
            SectionLabel(S("agent_block")); CopyBlock("DREX_URL=\(base)\nDREX_TOKEN=\(token)\n# start here: GET $DREX_URL/v1/agent", sensitive: true)
            SectionLabel(S("agent_prompt")); CopyBlock(S("agent_prompt_text", base, token), sensitive: true)
        }
    }
}

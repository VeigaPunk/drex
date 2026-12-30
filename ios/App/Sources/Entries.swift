import DrexCore
import SwiftUI

struct Detail: View {
    let id: String
    @EnvironmentObject private var app: AppModel
    @Environment(\.dismiss) private var dismiss
    @State private var details: [PixDetail]?
    @State private var candidates: [String]?
    @State private var error: Error?
    @State private var actionError: Error?
    @State private var bank: Bank?
    @State private var removing: PixEntry?
    @State private var shared: Shared?

    private var first: PixEntry? { details?.first?.entry }

    var body: some View {
        Group {
            if let c = candidates { ambiguous(c) }
            else if let error { ErrorState(error: error) { Task { await load() } } }
            else if let details, let e = first { content(details, e) }
            else { Loading() }
        }
        .screen(first?.shortId ?? String(id.suffix(8)), mono: true)
        .toolbar {
            if let details, let e = first {
                ToolbarItemGroup(placement: .topBarTrailing) {
                    CopyButton(text: e.e2eId, label: S("action_copy_id")).padding(.trailing, -12)
                    Button { shared = Shared(value: details.map { LogFormat.medium($0.entry, $0.account) }.joined(separator: "\n")) } label: { Image(systemName: "square.and.arrow.up") }
                        .accessibilityLabel(S("action_share_text"))
                }
            }
        }
        .sharing($shared)
        .task(id: id) { await load() }
        .alert(S("remove_title"), isPresented: Binding { removing != nil } set: { if !$0 { removing = nil } }, presenting: removing) { e in
            Button(S("action_remove"), role: .destructive) { act { try await $0.removeEntry(e.e2eId, accountId: e.accountId); app.changed(); dismiss() } }
            Button(S("action_cancel"), role: .cancel) {}
        } message: { _ in Text(S("remove_body")) }
    }

    private func load() async {
        guard let repo = app.repo else { return }
        error = nil
        do {
            let found = try await repo.pixDetail(id)
            details = found
            // Only an all-digit agent can be a bank's ISPB; an Open Finance initiator's CNPJ root is shown as is.
            if let p = found.first.flatMap({ PixId($0.entry.e2eId) }), p.agentIsIspb { bank = try? await repo.banks(p.agent).first { $0.ispb == p.agent } }
        } catch let e as ApiError where e.code == "ambiguous_id" && e.candidates != nil { candidates = e.candidates }
        catch { if !(error is CancellationError) { self.error = error } }
    }
    private func act(_ work: @escaping (PixRepository) async throws -> Void) {
        guard let repo = app.repo else { return }
        actionError = nil
        Task { do { try await work(repo) } catch { actionError = error } }
    }

    private func ambiguous(_ ids: [String]) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(S("detail_ambiguous")).font(.body15)
            Card { ForEach(ids, id: \.self) { c in idLink(c); if c != ids.last { Hairline() } } }
        }.padding(.top, 8).page()
    }
    private func idLink(_ id: String, _ note: String? = nil) -> some View {
        NavigationLink(value: Route.entry(id)) {
            HStack {
                VStack(alignment: .leading, spacing: 3) {
                    pixId(id).font(.mono())
                    if let note { Text(note).font(.small).foregroundStyle(Look.primary) }
                }.frame(maxWidth: .infinity, alignment: .leading)
                Image(systemName: "chevron.right").font(.caption).foregroundStyle(Look.faint)
            }.padding(.vertical, 8).contentShape(Rectangle())
        }.buttonStyle(.plain)
    }

    private func content(_ details: [PixDetail], _ e: PixEntry) -> some View {
        let own = details.count == 2
        return VStack(alignment: .leading, spacing: 0) {
            hero(details, e, own)
            SectionLabel(S("detail_pix_id"))
            idCard(e.e2eId)
            if let original = e.refundOf { SectionLabel(S("detail_refund_of")); Card { idLink(original, S("detail_open_original")) } }
            ForEach(details, id: \.entry.id) { d in
                SectionLabel(!own ? S("detail_fields") : S(d.entry.direction == .out ? "detail_side_out" : "detail_side_in", name(d)))
                fields(d)
                if let u = d.linked { linked(u) }
                if let raw = d.raw { RawPayload(text: raw.string ?? raw.pretty) }
            }
            if let actionError { ErrorText(actionError).padding(.top, 12) }
            ForEach(details, id: \.entry.id) { d in
                Button { removing = d.entry } label: { Label(own ? S("action_remove_side", name(d)) : S("action_remove_entry"), systemImage: "trash").frame(minHeight: 44) }
                    .font(.plex(15, .medium)).foregroundStyle(Look.error).buttonStyle(.plain)
            }.padding(.top, 12)
        }.page()
    }
    private func name(_ d: PixDetail) -> String { d.account?.label ?? d.account?.bankName ?? d.entry.accountId }

    private func hero(_ details: [PixDetail], _ e: PixEntry, _ own: Bool) -> some View {
        let title = own ? "hero_own_transfer" : e.kind == .refund ? (e.direction == .in ? "hero_refund_in" : "hero_refund_out") : e.direction == .in ? "hero_in" : "hero_out"
        return VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 8) {
                Text(S(title)).font(.plex(14, .medium)).foregroundStyle(Look.muted)
                if details.contains(where: { $0.entry.source == .receiptOcr }) { OcrMarker() }
            }
            if own, let out = details.first(where: { $0.entry.direction == .out }), let inn = details.first(where: { $0.entry.direction == .in }) {
                Text(Money.brl(e.amountCents)).font(.plex(32, .medium)).monospacedDigit().minimumScaleFactor(0.5).lineLimit(1)
                Text("\(name(out)) → \(name(inn))").font(.heading)
            } else {
                amountText(e.amountCents, e.direction, 32).minimumScaleFactor(0.5)
                Text(e.who ?? S("counterparty_unknown")).font(.heading)
            }
            Text(Dates.seconds(e.occurredAt) + (own ? "" : " · " + (details.first.map(name) ?? ""))).font(.small).foregroundStyle(Look.muted)
            if let d = e.description { Text("“\(d)”").font(.body15).padding(.top, 4) }
        }.padding(.top, 8)
    }

    private func idCard(_ id: String) -> some View {
        Card {
            HStack(spacing: 0) {
                pixId(id, spaced: true).font(.mono(14)).textSelection(.enabled).frame(maxWidth: .infinity, alignment: .leading)
                CopyButton(text: id, label: S("action_copy_id"))
            }
            if let p = PixId(id) {
                Hairline()
                Field(label: S("id_prefix")) { Text(p.prefix + "  " + S(p.isReturn ? "id_prefix_d" : "id_prefix_e")).font(.body15).foregroundStyle(Look.refund) }
                Field(label: S("id_agent")) {
                    VStack(alignment: .leading) {
                        Text(p.agent).font(.mono()).foregroundStyle(Look.idAgent)
                        Text(bank?.name ?? S(p.agentIsIspb ? "id_agent_ispb_unknown" : "id_agent_initiator")).font(.small).foregroundStyle(Look.muted)
                    }
                }
                Field(label: S("id_timestamp")) {
                    VStack(alignment: .leading) {
                        Text(p.stamp).font(.mono()).foregroundStyle(Look.idTime)
                        Text(p.timestamp.map { Dates.dateTime($0) + " · " + Dates.utcText($0) } ?? S("id_timestamp_invalid")).font(.small).foregroundStyle(Look.muted)
                    }
                }
                Field(label: S("id_sequence")) { Text(p.sequence).font(.mono()).foregroundStyle(Look.idFree) }
            }
        }
    }

    private func fields(_ d: PixDetail) -> some View {
        let e = d.entry, c = e.counterparty
        func some(_ parts: [String?], _ by: String = " · ") -> String? { parts.compactMap { $0 }.joined(separator: by).nonEmpty }
        return Card {
            Field(S("field_account"), some([d.account?.label, d.account?.bankName]) ?? e.accountId)
            if let at = some([d.account?.branch, d.account?.number], " / ") { Field(S("field_branch_number"), at, mono: true) }
            Field(S("field_direction"), S(e.direction == .in ? "direction_in" : "direction_out"))
            Field(S("field_kind"), S(e.kind == .pix ? "kind_pix" : "kind_refund"))
            Field(label: S("field_amount")) {
                VStack(alignment: .leading, spacing: 1) { amountText(e.amountCents, e.direction); Text(N("field_amount_cents", e.amountCents)).font(.mono(11)).foregroundStyle(Look.muted) }
            }
            Field(label: S("field_occurred_at")) {
                VStack(alignment: .leading, spacing: 1) { Text(Dates.seconds(e.occurredAt)).font(.body15); Text(Dates.utcText(e.occurredAt)).font(.mono(11)).foregroundStyle(Look.muted) }
            }
            Hairline()
            Group {
                Field(S("field_counterparty"), c?.name)
                // Shown as received: banks mask documents in their own ways.
                Field(S("field_document"), c?.document, mono: true)
                Field(S("field_bank"), some([c?.ispb, c?.bankName]))
                Field(S("field_key"), c?.key, mono: true)
                Hairline()
                Field(S("field_txid"), e.txid, mono: true)
                Field(S("field_description"), e.description)
                Field(S("field_source"), e.source.rawValue, mono: true)
                Field(S("field_ingested_at"), e.ingestedAt.map(Dates.seconds))
            }
        }
    }

    /// What Open Finance reported for this same Pix, read through the confirmation link.
    private func linked(_ u: UnconfirmedEntry) -> some View {
        Card {
            Label(S("linked_title"), systemImage: "link").font(.plex(15, .medium)).padding(.vertical, 4)
            Field(S("field_document"), u.counterparty?.document, mono: true)
            Field(S("field_bank"), [u.counterparty?.ispb, u.counterparty?.bankName].compactMap { $0 }.joined(separator: " · ").nonEmpty)
            Field(S("field_description"), u.description)
            Field(S("field_occurred_at"), Dates.seconds(u.occurredAt))
            Field(S("linked_bank_id"), u.externalId, mono: true)
            Button { act { _ = try await $0.unlink(u.id); app.changed(); await load() } } label: { Label(S("action_unlink"), systemImage: "personalhotspot.slash").frame(minHeight: 44) }
                .font(.plex(14, .medium)).foregroundStyle(Look.primary).buttonStyle(.plain).frame(maxWidth: .infinity, alignment: .trailing)
        }.padding(.top, 8)
    }
}

struct RawPayload: View {
    let text: String
    @State private var open = false
    var body: some View {
        Card {
            Button { withAnimation { open.toggle() } } label: {
                HStack { Text(S("detail_raw")).font(.plex(15, .medium)); Spacer(); Image(systemName: open ? "chevron.up" : "chevron.down").foregroundStyle(Look.muted) }.frame(minHeight: 40).contentShape(Rectangle())
            }.buttonStyle(.plain)
            if open {
                Hairline()
                ScrollView(.horizontal) { Text(text).font(.mono(12)).textSelection(.enabled).padding(.vertical, 10) }
                CopyButton(text: text, label: S("action_copy")).frame(maxWidth: .infinity, alignment: .trailing)
            }
        }.padding(.top, 8)
    }
}

/// Movements that a source reported without a Pix id: a to-do list until a receipt confirms each.
struct Unconfirmed: View {
    @EnvironmentObject private var app: AppModel
    @State private var state = UnconfirmedState.open
    @State private var items: [UnconfirmedEntry]?
    @State private var accounts: [String: Account] = [:]
    @State private var error: Error?
    @State private var unlinkError: Error?
    @State private var linking: UnconfirmedEntry?
    @State private var attempt = 0

    var body: some View {
        VStack(spacing: 0) {
            Picker(S("unconfirmed_title"), selection: $state) { Text(S("unconfirmed_open")).tag(UnconfirmedState.open); Text(S("unconfirmed_confirmed")).tag(UnconfirmedState.confirmed) }
                .pickerStyle(.segmented).padding(.horizontal, 16).padding(.vertical, 8)
            if let error { ErrorState(error: error) { attempt += 1 } }
            else if let items {
                LazyVStack(alignment: .leading, spacing: 10) {
                    if let unlinkError { ErrorText(unlinkError) }
                    Text(S("unconfirmed_intro")).font(.small).foregroundStyle(Look.muted)
                    if items.isEmpty { Text(S(state == .open ? "unconfirmed_empty_open" : "unconfirmed_empty_confirmed")).font(.body15).padding(.vertical, 24) }
                    ForEach(items) { u in UnconfirmedCard(u: u, account: accounts[u.accountId], link: { linking = u }, unlink: { unlink(u) }) }
                }.padding(.top, 8).page()
            } else { Loading() }
        }
        .screen(S("unconfirmed_title"))
        .task(id: "\(state)\(attempt)\(app.version)") { await load() }
        .sheet(item: $linking) { LinkSheet(u: $0).environmentObject(app).tint(Look.primary) }
    }
    private func load() async {
        guard let repo = app.repo else { return }
        error = nil; items = nil
        do {
            let list = try await repo.accounts()
            var all: [UnconfirmedEntry] = [], cursor: String?
            repeat {
                let page = try await repo.unconfirmed(state, accountId: nil, cursor: cursor, limit: 200)
                all += page.items; cursor = page.nextCursor
            } while cursor != nil
            accounts = Dictionary(list.map { ($0.id, $0) }) { $1 }
            items = all
        } catch { if !Task.isCancelled { self.error = error } }
    }
    private func unlink(_ u: UnconfirmedEntry) {
        guard let repo = app.repo else { return }
        Task { do { _ = try await repo.unlink(u.id); unlinkError = nil; app.changed() } catch { unlinkError = error } }
    }
}

struct UnconfirmedCard: View {
    let u: UnconfirmedEntry, account: Account?, link: () -> Void, unlink: () -> Void
    @State private var help = false

    var body: some View {
        let cp = u.counterparty
        Card {
            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(S(u.direction == .in ? "hero_in" : "hero_out") + " · " + Dates.seconds(u.occurredAt)).font(.plex(12, .medium, .caption)).foregroundStyle(Look.muted)
                    Text([cp?.name, cp?.document].compactMap { $0 }.joined(separator: " · ").nonEmpty ?? S("counterparty_unknown")).font(.body15).lineLimit(1)
                }.frame(maxWidth: .infinity, alignment: .leading)
                amountText(u.amountCents, u.direction)
            }.padding(.top, 4)
            Text([cp?.bankName ?? cp?.ispb, account?.name, u.description].compactMap { $0 }.joined(separator: " · ")).font(.small).foregroundStyle(Look.muted)
            Text(S("unconfirmed_external_id", u.externalId)).font(.mono(11)).foregroundStyle(Look.muted).lineLimit(1).padding(.top, 2).padding(.bottom, 8)
            Hairline()
            if let by = u.confirmedBy {
                NavigationLink(value: Route.entry(by)) {
                    HStack(spacing: 8) {
                        Image(systemName: "checkmark.circle").foregroundStyle(Look.moneyIn)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(S("unconfirmed_confirmed_by", u.confirmedAt.map(Dates.dateTime) ?? "")).font(.small).foregroundStyle(Look.muted)
                            pixId(by).font(.mono(11))
                        }.frame(maxWidth: .infinity, alignment: .leading)
                        Image(systemName: "chevron.right").font(.caption).foregroundStyle(Look.faint)
                    }.padding(.vertical, 10).contentShape(Rectangle())
                }.buttonStyle(.plain)
                Button(action: unlink) { Label(S("action_unlink"), systemImage: "personalhotspot.slash").frame(minHeight: 40) }.frame(maxWidth: .infinity, alignment: .trailing)
                    .font(.plex(14, .medium)).foregroundStyle(Look.primary).buttonStyle(.plain)
            } else {
                HStack(spacing: 18) {
                    Spacer(minLength: 0)
                    Button { withAnimation { help.toggle() } } label: { Label(S("unconfirmed_how"), systemImage: "questionmark.circle").frame(minHeight: 44) }
                    Button(action: link) { Label(S("unconfirmed_link"), systemImage: "link").frame(minHeight: 44) }
                }.font(.plex(14, .medium)).foregroundStyle(Look.primary).buttonStyle(.plain).lineLimit(1).minimumScaleFactor(0.8)
                if help { Text(S("unconfirmed_how_body")).font(.small).padding(.bottom, 8) }
            }
        }
    }
}

/// Candidate history entries: same account, direction and amount, closest in time first.
struct LinkSheet: View {
    let u: UnconfirmedEntry
    @EnvironmentObject private var app: AppModel
    @Environment(\.dismiss) private var dismiss
    @State private var found: [PixEntry]?
    @State private var error: Error?
    @State private var busy: String?
    @State private var attempt = 0

    var body: some View {
        NavigationStack {
            VStack(alignment: .leading, spacing: 12) {
                Text(S("link_body")).font(.small).foregroundStyle(Look.muted)
                if let error { ErrorText(error) }
                if let found {
                    if found.isEmpty { Text(S("link_none")).font(.body15) }
                    ForEach(found) { e in
                        Button { link(e) } label: {
                            HStack {
                                VStack(alignment: .leading, spacing: 2) {
                                    HStack(spacing: 8) { Text(e.shortId).font(.mono()).foregroundStyle(Look.idFree); Text(e.who ?? S("counterparty_unknown")).font(.body15).lineLimit(1) }
                                    Text(Dates.seconds(e.occurredAt)).font(.small).foregroundStyle(Look.muted)
                                }.frame(maxWidth: .infinity, alignment: .leading)
                                if busy == e.id { ProgressView() } else { amountText(e.amountCents, e.direction) }
                            }.frame(minHeight: 48).contentShape(Rectangle())
                        }.buttonStyle(.plain).disabled(busy != nil)
                        Hairline()
                    }
                } else if error != nil {
                    Button(S("action_retry")) { attempt += 1 }.font(.plex(15, .medium)).frame(minHeight: 44)
                } else { ProgressView().frame(maxWidth: .infinity, minHeight: 120) }
            }
            .padding(.top, 8).page().background(Look.ground).foregroundStyle(Look.ink).navigationTitle(S("link_title")).navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button(S("action_cancel")) { dismiss() } } }
        }
        .presentationDetents([.medium, .large])
        .privacyCurtain()
        .task(id: attempt) {
            guard let repo = app.repo else { return }
            error = nil
            let f = PixFilter(direction: u.direction, accountId: u.accountId, minCents: u.amountCents, maxCents: u.amountCents)
            do {
                let all = try await repo.pix(f, cursor: nil, limit: 100).items
                found = all.sorted { abs($0.occurredAt.timeIntervalSince(u.occurredAt)) < abs($1.occurredAt.timeIntervalSince(u.occurredAt)) }
            } catch { if !Task.isCancelled { self.error = error } }
        }
    }
    private func link(_ e: PixEntry) {
        guard let repo = app.repo else { return }
        busy = e.id; error = nil
        Task {
            do { _ = try await repo.confirm(u.id, with: e.e2eId); app.changed(); dismiss() } catch { self.error = error }
            busy = nil
        }
    }
}

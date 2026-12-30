import DrexCore
import SwiftUI

@MainActor
final class TimelineModel: ObservableObject {
    @Published var summary: Summary?
    @Published var entries: [PixEntry] = []
    @Published var groups: [DayGroup] = []
    /// Totals by day from the server, so a day split over two pages shows its full totals.
    @Published var totals: [String: SummaryGroup] = [:]
    @Published var accounts: [String: Account] = [:]
    @Published var open = 0
    @Published var cursor: String?
    @Published var loading = true
    @Published var more = false
    @Published var error: Error?
    @Published var moreError: Error?
    private var round = 0
    private var shown: String?

    func load(_ repo: PixRepository, _ filter: PixFilter, version: Int, again: Bool = false) async {
        // Coming back to the tab is no reason to load again.
        let what = "\(ObjectIdentifier(repo)) \(filter) \(version)"
        guard again || shown != what || error != nil else { return }
        round += 1
        let mine = round
        if !again { loading = true; entries = []; groups = []; summary = nil }
        error = nil
        do {
            async let sum = repo.summary(filter, by: .day)
            async let page = repo.pix(filter, cursor: nil, limit: 20)
            async let list = repo.accounts()
            let (s, p, a) = try await (sum, page, list)
            var waiting = a.reduce(0) { $0 + ($1.unconfirmedCount ?? 0) }
            if filter.accountId != nil { waiting = (try? await repo.unconfirmed(.open, accountId: filter.accountId, cursor: nil, limit: 500).items.count) ?? 0 }
            guard mine == round else { return }
            summary = s; entries = p.items; cursor = p.nextCursor; groups = DayGroup.make(entries)
            totals = Dictionary(s.groups.map { ($0.key, $0) }) { $1 }
            accounts = Dictionary(a.map { ($0.id, $0) }) { $1 }
            open = waiting; shown = what; moreError = nil; more = false
        } catch {
            guard mine == round else { return }
            if !(error is CancellationError) { self.error = error }
        }
        loading = false
    }

    func next(_ repo: PixRepository, _ filter: PixFilter) async {
        guard let at = cursor, !more, !loading else { return }
        let mine = round
        more = true; moreError = nil
        do {
            let p = try await repo.pix(filter, cursor: at, limit: 20)
            guard mine == round else { return }
            entries += p.items; cursor = p.nextCursor; groups = DayGroup.make(entries)
        } catch { if mine == round, !(error is CancellationError) { moreError = error } }
        if mine == round { more = false }
    }
}

struct Timeline: View {
    @EnvironmentObject private var app: AppModel
    @StateObject private var model = TimelineModel()
    @State private var filtering = false
    @State private var searching = false
    @State private var query = ""

    var body: some View {
        Group {
            if let e = model.error, model.entries.isEmpty { ErrorState(error: e) { Task { await load(again: true) } } }
            else if model.loading { Loading() }
            else { list }
        }
        .screen(S("tab_history"))
        .searchable(text: $query, isPresented: $searching, placement: .navigationBarDrawer(displayMode: .automatic), prompt: S("search_hint"))
        .autocorrectionDisabled().textInputAutocapitalization(.never)
        .toolbar {
            ToolbarItem(placement: .topBarLeading) {
                Button { app.receipt = ReceiptFlow(app) } label: { Image(systemName: "plus") }.accessibilityLabel(S("share_title"))
            }
            ToolbarItem(placement: .topBarTrailing) {
                Button { filtering = true } label: { Image(systemName: app.filter.sheetCount > 0 ? "line.3.horizontal.decrease.circle.fill" : "line.3.horizontal.decrease.circle") }
                    .accessibilityLabel(S("action_filter"))
            }
        }
        .sheet(isPresented: $filtering) { FilterSheet(accounts: oldestFirst).environmentObject(app).tint(Look.primary) }
        .onAppear { if app.openFilters { app.openFilters = false; filtering = true } }
        .onChange(of: app.openFilters) { if app.openFilters { app.openFilters = false; filtering = true } }
        .task(id: query) {
            let q = query.trimmingCharacters(in: .whitespacesAndNewlines).nonEmpty
            guard q != app.filter.q else { return }
            if q != nil { try? await Task.sleep(nanoseconds: 350_000_000) }
            if !Task.isCancelled { app.filter.q = q }
        }
        .onChange(of: app.filter.q) { if app.filter.q == nil { query = "" } }
        .task(id: "\(app.filter)\(app.version)") { await load() }
    }

    private var oldestFirst: [Account] {
        model.accounts.values.sorted { (a: Account, b: Account) -> Bool in
            a.createdAt == b.createdAt ? a.name < b.name : a.createdAt < b.createdAt
        }
    }

    private func load(again: Bool = false) async { if let r = app.repo { await model.load(r, app.filter, version: app.version, again: again) } }
    private func more() { if let r = app.repo { Task { await model.next(r, app.filter) } } }

    private var list: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0, pinnedViews: .sectionHeaders) {
                header
                if let e = model.error, !model.entries.isEmpty {
                    HStack(spacing: 8) {
                        ErrorText(e)
                        Button(S("action_retry")) { Task { await load(again: true) } }.font(.plex(14, .medium)).fixedSize(horizontal: true, vertical: false).frame(minHeight: 44)
                        Button { model.error = nil } label: { Image(systemName: "xmark").font(.caption).frame(width: 44, height: 44).contentShape(Rectangle()) }
                            .accessibilityLabel(S("action_close"))
                    }.padding(.horizontal, 16)
                }
                if !app.filter.isEmpty { chips }
                if model.open > 0 { banner }
                if model.entries.isEmpty { empty }
                ForEach(model.groups) { g in
                    Section { rows(g) } header: { dayHeader(g) }
                }
                footer
            }.frame(maxWidth: 720).frame(maxWidth: .infinity)
        }
        .refreshable { await load(again: true) }
    }

    private func rows(_ g: DayGroup) -> some View {
        ForEach(g.entries) { e in
            NavigationLink(value: Route.entry(e.e2eId)) {
                EntryRow(entry: e, account: model.accounts[e.accountId], first: e.id == model.entries.first?.id, last: model.cursor == nil && e.id == model.entries.last?.id)
            }.buttonStyle(.plain)
                .onAppear { if model.entries.suffix(6).contains(where: { $0.id == e.id }) { more() } }
        }
    }

    @ViewBuilder private var header: some View {
        if let t = model.summary?.total {
            let f = app.filter
            let period = f.from != nil && f.to != nil ? "\(Dates.day(f.from!)) – \(Dates.day(f.to!))"
                : f.from != nil ? S("period_since", Dates.day(f.from!)) : f.to != nil ? S("period_until", Dates.day(f.to!)) : S("period_all_time")
            VStack(alignment: .leading, spacing: 10) {
                Text("\(period) · \(N("pix_count", t.count))").font(.plex(12, .medium, .caption)).foregroundStyle(Look.muted)
                HStack(alignment: .top, spacing: 8) {
                    figure(S("summary_in"), "+" + Money.brl(t.inCents), Look.moneyIn)
                    figure(S("summary_out"), "\u{2212}" + Money.brl(t.outCents), Look.moneyOut)
                    figure(S("summary_net"), Money.net(t.netCents), t.netCents >= 0 ? Look.moneyIn : Look.moneyOut)
                }
            }.padding(.horizontal, 16).padding(.top, 4).padding(.bottom, 12)
        }
    }
    private func figure(_ label: String, _ value: String, _ color: Color) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(label).font(.tiny).foregroundStyle(Look.muted)
            Text(value).font(.plex(14, .medium)).monospacedDigit().foregroundStyle(color).lineLimit(1).minimumScaleFactor(0.7)
        }.frame(maxWidth: .infinity, alignment: .leading).accessibilityElement(children: .combine)
    }

    private var chips: some View {
        let f = app.filter
        var list: [(String, (inout PixFilter) -> Void)] = []
        if let q = f.q { list.append(("“\(q)”", { $0.q = nil })) }
        if let d = f.direction { list.append((S(d == .in ? "direction_in" : "direction_out"), { $0.direction = nil })) }
        if let k = f.kind { list.append((S(k == .pix ? "kind_pix" : "kind_refund"), { $0.kind = nil })) }
        if let a = f.accountId { list.append((model.accounts[a]?.name ?? a, { $0.accountId = nil })) }
        if f.from != nil || f.to != nil { list.append(([f.from, f.to].compactMap { $0.map(Dates.day) }.joined(separator: " – "), { $0.from = nil; $0.to = nil })) }
        if f.minCents != nil || f.maxCents != nil {
            let text = f.minCents != nil && f.maxCents != nil ? "\(Money.brl(f.minCents!)) – \(Money.brl(f.maxCents!))" : f.minCents.map { "≥ " + Money.brl($0) } ?? "≤ " + Money.brl(f.maxCents!)
            list.append((text, { $0.minCents = nil; $0.maxCents = nil }))
        }
        return Flow(gap: 6) {
            ForEach(list, id: \.0) { text, clear in
                HStack(spacing: 0) {
                    Button { filtering = true } label: { Text(text).lineLimit(1).padding(.leading, 12).frame(minHeight: 44) }
                    Button { clear(&app.filter) } label: { Image(systemName: "xmark").font(.caption2.bold()).frame(width: 44, height: 44).contentShape(Rectangle()) }
                        .accessibilityLabel(S("action_remove_filter") + " " + text)
                }.buttonStyle(.plain).font(.plex(13, .medium, .footnote)).foregroundStyle(Look.onPrimarySoft).background(Look.primarySoft, in: RoundedRectangle(cornerRadius: 8))
            }
        }.padding(.horizontal, 16).padding(.bottom, 10)
    }

    private var banner: some View {
        NavigationLink(value: Route.unconfirmed) {
            HStack(spacing: 10) {
                Image(systemName: "clock.badge.questionmark")
                Text(N("unconfirmed_banner", model.open)).font(.small).frame(maxWidth: .infinity, alignment: .leading)
                Image(systemName: "chevron.right").font(.caption).foregroundStyle(Look.faint)
            }.foregroundStyle(Look.muted).padding(.horizontal, 12).padding(.vertical, 11).background(Look.low, in: RoundedRectangle(cornerRadius: 6))
        }.buttonStyle(.plain).padding(.horizontal, 16).padding(.bottom, 8)
    }

    private var empty: some View {
        VStack(spacing: 12) {
            Text(S(app.filter.isEmpty ? "empty_history" : "empty_filtered")).font(.body15).foregroundStyle(Look.muted).multilineTextAlignment(.center)
            if app.filter.isEmpty { Button(S("share_title")) { app.receipt = ReceiptFlow(app) }.font(.plex(15, .medium)) } else {
                Button(S("action_clear_filters")) { app.filter = PixFilter() }.font(.plex(15, .medium))
            }
        }.frame(maxWidth: .infinity).padding(.horizontal, 32).padding(.vertical, 48)
    }

    private func dayHeader(_ g: DayGroup) -> some View {
        let t = model.totals[g.day.iso], inn = t?.inCents ?? g.inCents, out = t?.outCents ?? g.outCents
        return HStack(spacing: 10) {
            Text(Dates.header(g.day)).font(.plex(14, .medium)).frame(maxWidth: .infinity, alignment: .leading)
            if inn > 0 { Text("+" + Money.brl(inn)).foregroundStyle(Look.moneyIn) }
            if out > 0 { Text("\u{2212}" + Money.brl(out)).foregroundStyle(Look.muted) }
        }.font(.plex(12, .regular, .caption)).monospacedDigit().lineLimit(1).padding(.horizontal, 16).padding(.top, 10).padding(.bottom, 6).background(Look.ground)
    }

    @ViewBuilder private var footer: some View {
        Group {
            if model.more { ProgressView() } else if let e = model.moreError {
                VStack { ErrorText(e); Button(S("action_retry"), action: more) }
            } else if model.cursor == nil, !model.entries.isEmpty { Text(S("end_of_history")).font(.mono(12)).foregroundStyle(Look.muted) }
        }.frame(maxWidth: .infinity, minHeight: 24).padding(.vertical, 20)
    }
}

/// One entry as a line of a log: the rail, the short id, who, how much; the account, time and note beneath.
struct EntryRow: View {
    let entry: PixEntry, account: Account?
    var first = false, last = false

    var body: some View {
        HStack(spacing: 0) {
            Canvas { c, size in
                let x: CGFloat = 20, y = size.height / 2
                var rail = Path()
                rail.move(to: CGPoint(x: x, y: first ? y : 0)); rail.addLine(to: CGPoint(x: x, y: last ? y : size.height))
                c.stroke(rail, with: .color(Look.graph), lineWidth: 1.5)
                c.fill(Path(ellipseIn: CGRect(x: x - 5, y: y - 5, width: 10, height: 10)), with: .color(Look.ground))
                let dot = Path(ellipseIn: CGRect(x: x - 4, y: y - 4, width: 8, height: 8))
                if entry.direction == .in { c.fill(dot, with: .color(Look.moneyIn)) } else { c.stroke(dot, with: .color(Look.muted), lineWidth: 1.5) }
            }.frame(width: 36)
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 8) {
                    Text(entry.shortId).font(.mono()).foregroundStyle(Look.idFree).lineLimit(1)
                    Text(entry.who ?? S("counterparty_unknown")).font(.plex(14)).lineLimit(1)
                    if entry.kind == .refund { Text(S("kind_refund")).font(.tiny).foregroundStyle(Look.refund).fixedSize() }
                }
                HStack(spacing: 6) {
                    Text([account?.name, Dates.time(entry.occurredAt), entry.description].compactMap { $0 }.joined(separator: " · ")).font(.plex(12, .regular, .caption)).foregroundStyle(Look.muted).lineLimit(1)
                    if entry.source == .receiptOcr { OcrMarker() }
                }
            }.padding(.vertical, 9).frame(maxWidth: .infinity, alignment: .leading)
            amountText(entry.amountCents, entry.direction).layoutPriority(1).padding(.leading, 12)
        }
        .padding(.trailing, 16).frame(minHeight: 58).fixedSize(horizontal: false, vertical: true).contentShape(Rectangle()).accessibilityElement(children: .combine)
    }
}

struct FilterSheet: View {
    let accounts: [Account]
    @EnvironmentObject private var app: AppModel
    @Environment(\.dismiss) private var dismiss
    @State private var draft = PixFilter()
    @State private var min = ""
    @State private var max = ""

    var body: some View {
        NavigationStack {
            VStack(alignment: .leading, spacing: 0) {
                SectionLabel(S("filter_direction"))
                Picker(S("filter_direction"), selection: $draft.direction) {
                    Text(S("filter_any")).tag(Direction?.none); Text(S("direction_in")).tag(Direction?.some(.in)); Text(S("direction_out")).tag(Direction?.some(.out))
                }.pickerStyle(.segmented)
                SectionLabel(S("filter_kind"))
                Picker(S("filter_kind"), selection: $draft.kind) {
                    Text(S("filter_any")).tag(Kind?.none); Text(S("kind_pix")).tag(Kind?.some(.pix)); Text(S("kind_refund")).tag(Kind?.some(.refund))
                }.pickerStyle(.segmented)
                if !accounts.isEmpty {
                    SectionLabel(S("filter_account"))
                    Flow {
                        Chip(text: S("filter_all_accounts"), on: draft.accountId == nil) { draft.accountId = nil }
                        ForEach(accounts) { a in Chip(text: a.name, on: draft.accountId == a.id) { draft.accountId = a.id } }
                    }
                }
                SectionLabel(S("filter_period"))
                periods
                HStack(spacing: 8) { date(S("filter_from"), $draft.from); date(S("filter_to"), $draft.to) }.padding(.top, 10)
                SectionLabel(S("filter_amount"))
                HStack(alignment: .top, spacing: 8) {
                    Entry(label: S("filter_min"), text: $min, hint: "R$", bad: bad(min)).keyboardType(.decimalPad)
                    Entry(label: S("filter_max"), text: $max, hint: "R$", bad: bad(max)).keyboardType(.decimalPad)
                }
                HStack(spacing: 8) {
                    Button(S("action_clear_filters")) { draft = PixFilter(q: app.filter.q); min = ""; max = "" }.buttonStyle(Wide(filled: false))
                    Button(S("action_apply")) {
                        draft.minCents = Money.parse(min); draft.maxCents = Money.parse(max); draft.q = app.filter.q
                        app.filter = draft
                        dismiss()
                    }.buttonStyle(Wide()).disabled(bad(min) || bad(max))
                }.padding(.top, 24)
            }
            .page().background(Look.ground).foregroundStyle(Look.ink).navigationTitle(S("filters_title")).navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button { dismiss() } label: { Image(systemName: "xmark") }.accessibilityLabel(S("action_close")) } }
        }
        .onAppear { draft = app.filter; min = draft.minCents.map(Money.input) ?? ""; max = draft.maxCents.map(Money.input) ?? "" }
        .privacyCurtain()
    }

    private func bad(_ s: String) -> Bool { !s.trimmingCharacters(in: .whitespaces).isEmpty && Money.parse(s) == nil }

    private var periods: some View {
        let today = Day(Date()), last = today.firstOfMonth.plus(days: -1)
        let all = [("period_this_month", today.firstOfMonth, today), ("period_last_month", last.firstOfMonth, last), ("period_last_30", today.plus(days: -29), today), ("period_this_year", today.firstOfYear, today)]
        return Flow { ForEach(all, id: \.0) { key, from, to in Chip(text: S(key), on: draft.from == from && draft.to == to) { draft.from = from; draft.to = to } } }
    }

    /// The calendar works in São Paulo's days, as the filter does.
    private func date(_ label: String, _ day: Binding<Day?>) -> some View {
        HStack(spacing: 4) {
            if let d = day.wrappedValue {
                DatePicker(label, selection: Binding { d.at(12) } set: { day.wrappedValue = Day($0) }, displayedComponents: .date).labelsHidden()
                    .environment(\.timeZone, saoPaulo).accessibilityLabel(label)
                Button { day.wrappedValue = nil } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(Look.muted).frame(width: 44, height: 44).contentShape(Rectangle()) }
                    .buttonStyle(.plain).accessibilityLabel(S("action_clear") + " " + label)
            } else {
                Button { day.wrappedValue = Day(Date()) } label: { Label(label, systemImage: "calendar") }.buttonStyle(Wide(filled: false))
            }
        }.frame(maxWidth: .infinity)
    }
}

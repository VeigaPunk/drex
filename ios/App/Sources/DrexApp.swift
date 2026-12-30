import DrexCore
import Security
import SwiftUI

/// A secret to show once and forget: an ingest token and webhook address, a new read token, or a new owner token.
enum Reveal: Identifiable {
    /// `rotated`: a new token for an account that was already there.
    case ingest(account: String, connector: Connector, keys: IngestCredentials, base: String, rotated: Bool)
    case owner(token: String, base: String)
    case agent(token: String, base: String)
    var id: String { "reveal" }
}

enum Route: Hashable { case entry(String), unconfirmed, connect }
enum Tab: Hashable { case history, accounts, export, settings }

/// Which server the app is connected to. The owner token is in the Keychain, readable only on this phone.
struct Sessions {
    private let defaults = UserDefaults.standard
    private let item: [CFString: Any] = [kSecClass: kSecClassGenericPassword, kSecAttrService: "drex", kSecAttrAccount: "owner_token"]

    func load() -> PixRepository? {
        // iOS keeps Keychain items when an app is deleted; a fresh install must not find them.
        if defaults.string(forKey: "mode") == nil { SecItemDelete(item as CFDictionary) }
        if defaults.string(forKey: "mode") == "sample" { return SampleRepository() }
        var found: CFTypeRef?
        let q = item.merging([kSecReturnData: true, kSecMatchLimit: kSecMatchLimitOne]) { $1 }
        guard let base = defaults.string(forKey: "base_url"), SecItemCopyMatching(q as CFDictionary, &found) == errSecSuccess, let d = found as? Data else { return nil }
        return NetworkRepository(baseUrl: base, token: String(decoding: d, as: UTF8.self))
    }
    func saveSample() { clear(); defaults.set("sample", forKey: "mode") }
    func save(_ base: String, _ token: String) throws {
        clear()
        let added = item.merging([kSecValueData: Data(token.utf8), kSecAttrAccessible: kSecAttrAccessibleWhenUnlockedThisDeviceOnly]) { $1 }
        let status = SecItemAdd(added as CFDictionary, nil)
        guard status == errSecSuccess else { throw ApiError(0, "keychain", "Keychain: " + ((SecCopyErrorMessageString(status, nil) as String?) ?? "\(status)")) }
        defaults.set(base, forKey: "base_url")
        defaults.set("remote", forKey: "mode")
    }
    func clear() {
        for k in ["mode", "base_url", "last_receipt_account"] { defaults.removeObject(forKey: k) }
        SecItemDelete(item as CFDictionary)
    }
    /// Where the last receipt went: the next one goes there unless told otherwise.
    var lastAccount: String? {
        get { defaults.string(forKey: "last_receipt_account") }
        nonmutating set { defaults.set(newValue, forKey: "last_receipt_account") }
    }
}

@MainActor
final class AppModel: ObservableObject {
    let sessions = Sessions()
    @Published private(set) var repo: PixRepository?
    /// History's filters, which Export uses too: a download matches what is on screen.
    @Published var filter = PixFilter()
    @Published var reveal: Reveal?
    @Published var tab = Tab.history
    /// One-shot request from Export's Edit button for Timeline to open its filter sheet.
    @Published var openFilters = false
    @Published var historyPath: [Route] = []
    @Published var accountsPath: [Route] = []
    /// Raised when something other than History changes the history.
    @Published private(set) var version = 0
    @Published var receipt: ReceiptFlow?
    /// Shown on Onboarding when a receipt arrived before there was somewhere to save it.
    @Published var notice: String?
    private var pendingReceipt: Reader.Input?

    init() {
        // Exported files do not outlive the session they were shared in.
        try? FileManager.default.removeItem(at: Self.exports)
        // Receipts that iOS copied into Inbox for us are read once, never kept.
        if let inbox = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first?.appendingPathComponent("Inbox", isDirectory: true),
           let files = try? FileManager.default.contentsOfDirectory(at: inbox, includingPropertiesForKeys: [.isRegularFileKey]) {
            for file in files where (try? file.resourceValues(forKeys: [.isRegularFileKey]).isRegularFile) == true {
                try? FileManager.default.removeItem(at: file)
            }
        }
        #if DEBUG
        if ProcessInfo.processInfo.arguments.contains("-fresh") { sessions.clear() }
        #endif
        repo = sessions.load()
    }
    static let exports = FileManager.default.temporaryDirectory.appendingPathComponent("exports")

    func changed() { version += 1 }

    func openSample() { sessions.saveSample(); enter(SampleRepository()) }
    func signIn(_ base: String, _ token: String) throws {
        try sessions.save(base, token)
        enter(NetworkRepository(baseUrl: base, token: token))
    }
    private func enter(_ r: PixRepository) {
        reset()
        repo = r
        // Next turn: History's tabs are on screen, and a new owner has had its token screen set.
        Task { [weak self] in self?.openPendingReceipt() }
    }
    func signOut() { sessions.clear(); reset(); repo = nil }
    private func reset() { filter = PixFilter(); reveal = nil; receipt = nil; notice = nil; historyPath = []; accountsPath = []; tab = .history }

    /// A file that another app opened here.
    func open(_ url: URL) {
        guard repo != nil else {
            notice = S("share_not_signed_in")
            Task { [weak self] in
                let input = try? await Task.detached { try Reader.open(url) }.value
                ReceiptFlow.discardInboxCopy(url)
                guard let self else { return }
                if let input {
                    pendingReceipt = input
                    openPendingReceipt()
                } else {
                    notice = S("share_read_failed")
                }
            }
            return
        }
        let flow = ReceiptFlow(self)
        receipt = flow
        flow.take(file: url)
    }

    /// Opens a receipt that arrived before sign-in, once there is a history to save it into.
    func openPendingReceipt() {
        guard repo != nil, reveal == nil, receipt == nil, let input = pendingReceipt else { return }
        pendingReceipt = nil
        let flow = ReceiptFlow(self)
        receipt = flow
        flow.open(input)
    }
}

@main
struct DrexApp: App {
    @StateObject private var app = AppModel()
    var body: some Scene { WindowGroup { Root().environmentObject(app).tint(Look.primary) } }
}

struct Root: View {
    @EnvironmentObject private var app: AppModel

    var body: some View {
        Group {
            if app.repo == nil { Onboarding() } else { tabs }
        }
        .fullScreenCover(item: $app.reveal) { RevealScreen(reveal: $0).environmentObject(app).tint(Look.primary).privacyCurtain() }
        .privacyCurtain()
        .onChange(of: app.reveal != nil) { if app.reveal == nil { app.openPendingReceipt() } }
        .onOpenURL { app.open($0) }
    }

    private var tabs: some View {
        TabView(selection: $app.tab) {
            NavigationStack(path: $app.historyPath) { Timeline().navigationDestination(for: Route.self, destination: destination) }
                .tabItem { Label(S("tab_history"), systemImage: "point.topleft.down.to.point.bottomright.curvepath") }.tag(Tab.history)
            NavigationStack(path: $app.accountsPath) { Accounts().navigationDestination(for: Route.self, destination: destination) }
                .tabItem { Label(S("tab_accounts"), systemImage: "building.columns") }.tag(Tab.accounts)
            NavigationStack { Export() }.tabItem { Label(S("tab_export"), systemImage: "square.and.arrow.up") }.tag(Tab.export)
            NavigationStack { Settings() }.tabItem { Label(S("tab_settings"), systemImage: "gearshape") }.tag(Tab.settings)
        }
        .sheet(item: $app.receipt) { ReceiptSheet(flow: $0).environmentObject(app).tint(Look.primary) }
    }

    @ViewBuilder private func destination(_ r: Route) -> some View {
        switch r {
        case .entry(let id): Detail(id: id)
        case .unconfirmed: Unconfirmed()
        case .connect: Connect()
        }
    }
}

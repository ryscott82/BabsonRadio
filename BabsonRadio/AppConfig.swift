import SwiftUI
import Combine

// MARK: - App config (admin-controlled behavior)
// Reads GET /api/app/config (see /mnt/project-files/android/shared-screen-spec.md, section 4). Rules:
// - A bundled default (`AppConfigData.fallback`) means first launch and offline always work.
// - The last good reply is cached on disk with its ETag and rev; any error falls back to the cache, then the default.
// - Fetched on cold start and when the app returns to the foreground after 10+ minutes. Never on a timer.
// - Only `update.minVersion` and `maintenance.on` can block the app. Everything else only hides or retunes things.
// - A config failure must never block listening.

nonisolated struct AppConfigData: Codable, Equatable {
    nonisolated struct Update: Codable, Equatable {
        var minVersion: Int = 0
        var recommendedVersion: Int = 0
        var message: String = ""
        var storeUrl: String = ""
        init() {}
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: K.self)
            minVersion = (try? c.decodeIfPresent(Int.self, forKey: .minVersion)) ?? 0
            recommendedVersion = (try? c.decodeIfPresent(Int.self, forKey: .recommendedVersion)) ?? 0
            message = (try? c.decodeIfPresent(String.self, forKey: .message)) ?? ""
            storeUrl = (try? c.decodeIfPresent(String.self, forKey: .storeUrl)) ?? ""
        }
        enum K: String, CodingKey { case minVersion, recommendedVersion, message, storeUrl }
    }
    nonisolated struct Maintenance: Codable, Equatable {
        var on: Bool = false
        var message: String = ""
        init() {}
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: K.self)
            on = (try? c.decodeIfPresent(Bool.self, forKey: .on)) ?? false
            message = (try? c.decodeIfPresent(String.self, forKey: .message)) ?? ""
        }
        enum K: String, CodingKey { case on, message }
    }
    nonisolated struct Item: Codable, Equatable { var id: String; var visible: Bool }

    var schema = 1
    var rev = 0
    var update = Update()
    var maintenance = Maintenance()
    var tabs: [Item] = []
    /// Booleans only here; `eqMode` (a string) is read separately.
    var features: [String: Bool] = [:]
    var eqMode = "spectrum"
    var limits: [String: Int] = [:]
    var text: [String: String] = [:]
    var libraryCategories: [Item] = []
    var membersSections: [Item] = []
    var links: [String: String] = [:]

    static let fallback = AppConfigData()

    init() {}

    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: K.self)
        schema = (try? c.decodeIfPresent(Int.self, forKey: .schema)) ?? 1
        rev = (try? c.decodeIfPresent(Int.self, forKey: .rev)) ?? 0
        update = (try? c.decodeIfPresent(Update.self, forKey: .update)) ?? Update()
        maintenance = (try? c.decodeIfPresent(Maintenance.self, forKey: .maintenance)) ?? Maintenance()
        tabs = (try? c.decodeIfPresent([Item].self, forKey: .tabs)) ?? []
        limits = (try? c.decodeIfPresent([String: Int].self, forKey: .limits)) ?? [:]
        text = (try? c.decodeIfPresent([String: String].self, forKey: .text)) ?? [:]
        links = (try? c.decodeIfPresent([String: String].self, forKey: .links)) ?? [:]
        // Features mix booleans and one string (eqMode), so read them loosely.
        if let raw = try? c.decodeIfPresent([String: LooseValue].self, forKey: .features) {
            for (k, v) in raw {
                if let b = v.bool { features[k] = b }
                if k == "eqMode", let s = v.string { eqMode = s }
            }
        }
        if let lib = try? c.nestedContainer(keyedBy: ListK.self, forKey: .library) {
            libraryCategories = (try? lib.decodeIfPresent([Item].self, forKey: .categories)) ?? []
        }
        if let mem = try? c.nestedContainer(keyedBy: ListK.self, forKey: .members) {
            membersSections = (try? mem.decodeIfPresent([Item].self, forKey: .sections)) ?? []
        }
    }

    func encode(to e: Encoder) throws {
        var c = e.container(keyedBy: K.self)
        try c.encode(schema, forKey: .schema)
        try c.encode(rev, forKey: .rev)
        try c.encode(update, forKey: .update)
        try c.encode(maintenance, forKey: .maintenance)
        try c.encode(tabs, forKey: .tabs)
        var f: [String: LooseValue] = features.mapValues { LooseValue(bool: $0, string: nil) }
        f["eqMode"] = LooseValue(bool: nil, string: eqMode)
        try c.encode(f, forKey: .features)
        try c.encode(limits, forKey: .limits)
        try c.encode(text, forKey: .text)
        try c.encode(links, forKey: .links)
        var lib = c.nestedContainer(keyedBy: ListK.self, forKey: .library)
        try lib.encode(libraryCategories, forKey: .categories)
        var mem = c.nestedContainer(keyedBy: ListK.self, forKey: .members)
        try mem.encode(membersSections, forKey: .sections)
    }

    enum K: String, CodingKey { case schema, rev, update, maintenance, tabs, features, limits, text, library, members, links }
    enum ListK: String, CodingKey { case categories, sections }

    /// A boolean or a string, whichever the server sent.
    nonisolated struct LooseValue: Codable, Equatable {
        var bool: Bool?
        var string: String?
        init(bool: Bool?, string: String?) { self.bool = bool; self.string = string }
        init(from d: Decoder) throws {
            let c = try d.singleValueContainer()
            bool = try? c.decode(Bool.self)
            string = try? c.decode(String.self)
        }
        func encode(to e: Encoder) throws {
            var c = e.singleValueContainer()
            if let bool { try c.encode(bool) } else if let string { try c.encode(string) } else { try c.encodeNil() }
        }
    }

    // MARK: Lookups (an unknown key means "on", so an old config never hides a new feature)

    func feature(_ key: String) -> Bool { features[key] ?? true }
    /// For switches that start off (like `roomWeb`): missing means `d`.
    func feature(_ key: String, default d: Bool) -> Bool { features[key] ?? d }
    func tabVisible(_ id: String) -> Bool { tabs.first(where: { $0.id == id })?.visible ?? true }
    func categoryVisible(_ id: String) -> Bool { libraryCategories.first(where: { $0.id == id })?.visible ?? true }
    func membersSectionVisible(_ id: String) -> Bool { membersSections.first(where: { $0.id == id })?.visible ?? true }
    /// A link from the admin settings, or the built-in one when blank or not a web address.
    func link(_ key: String, default def: String) -> String {
        let v = (links[key] ?? "").trimmingCharacters(in: .whitespaces)
        return v.lowercased().hasPrefix("https://") ? v : def
    }
    func limit(_ key: String, default def: Int) -> Int { limits[key] ?? def }
    func textValue(_ key: String, default def: String = "") -> String {
        let v = text[key] ?? ""
        return v.isEmpty ? def : v
    }
}

/// What the app should do about the version and maintenance switches.
enum AppGate: Equatable {
    case open
    case updateRequired(message: String, url: URL?)
    case maintenance(message: String)
}

@MainActor
final class AppConfigManager: ObservableObject {
    static let shared = AppConfigManager()

    @Published private(set) var config: AppConfigData
    @Published private(set) var gate: AppGate = .open
    /// Set once a day at most when `recommendedVersion` is newer than this build.
    @Published var showRecommendedBanner = false

    private var etag: String?
    private var lastFetch: Date = .distantPast
    private var fetching = false
    private static let cacheKey = "br.appConfig.cache"
    private static let etagKey = "br.appConfig.etag"
    private static let bannerKey = "br.appConfig.bannerDay"

    /// The build number (CFBundleVersion), which `update.minVersion` is compared with.
    static var buildNumber: Int { Int(Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? "") ?? 0 }

    init() {
        if let data = UserDefaults.standard.data(forKey: Self.cacheKey), let cached = try? JSONDecoder().decode(AppConfigData.self, from: data) {
            config = cached
            etag = UserDefaults.standard.string(forKey: Self.etagKey)
        } else {
            config = .fallback
        }
        evaluate()
    }

    /// Cold start and return from the background: fetch only if the last fetch was 10 or more minutes ago.
    func refreshIfStale() async {
        guard Date().timeIntervalSince(lastFetch) > 600 else { return }
        await refresh()
    }

    func refresh() async {
        guard !fetching, BackendConfig.isConfigured else { return }
        fetching = true
        defer { fetching = false }
        lastFetch = Date()
        guard let url = URL(string: BackendConfig.baseURLString + "/api/app/config?platform=ios&v=\(Self.buildNumber)") else { return }
        var request = URLRequest(url: url)
        request.timeoutInterval = 10
        if let etag { request.setValue(etag, forHTTPHeaderField: "If-None-Match") }
        if !BackendConfig.previewKey.isEmpty { request.setValue(BackendConfig.previewKey, forHTTPHeaderField: "X-Preview-Key") }
        do {
            let (data, response) = try await URLSession.shared.data(for: request)
            guard let http = response as? HTTPURLResponse else { return }
            if http.statusCode == 304 { return }
            guard (200..<300).contains(http.statusCode), let fresh = try? JSONDecoder().decode(AppConfigData.self, from: data) else { return }
            config = fresh
            etag = http.value(forHTTPHeaderField: "ETag")
            UserDefaults.standard.set(data, forKey: Self.cacheKey)
            UserDefaults.standard.set(etag, forKey: Self.etagKey)
            evaluate()
        } catch {
            // Offline or server trouble: keep the cache (or the default). Listening is never blocked by this.
        }
    }

    private func evaluate() {
        let u = config.update
        let build = Self.buildNumber
        if u.minVersion > 0, build > 0, build < u.minVersion {
            gate = .updateRequired(message: u.message, url: URL(string: u.storeUrl))
        } else if config.maintenance.on {
            gate = .maintenance(message: config.maintenance.message)
        } else {
            gate = .open
        }
        // Newer build recommended: a dismissible banner, once per day.
        if u.recommendedVersion > build, build > 0, gate == .open {
            let today = Self.dayKey()
            showRecommendedBanner = UserDefaults.standard.string(forKey: Self.bannerKey) != today
        } else {
            showRecommendedBanner = false
        }
    }

    func dismissRecommendedBanner() {
        UserDefaults.standard.set(Self.dayKey(), forKey: Self.bannerKey)
        showRecommendedBanner = false
    }

    private static func dayKey() -> String {
        let c = Calendar.current.dateComponents([.year, .month, .day], from: Date())
        return "\(c.year ?? 0)-\(c.month ?? 0)-\(c.day ?? 0)"
    }
}

// MARK: - Blocking screens

/// Full-screen "Update needed" or "Back soon" page. The live stream keeps playing underneath if it was already playing;
/// this view only covers the app, it does not stop audio.
struct AppGateView: View {
    @ObservedObject private var mgr = AppConfigManager.shared
    @Environment(\.colorScheme) private var scheme
    @Environment(\.openURL) private var openURL

    var body: some View {
        switch mgr.gate {
        case .open:
            EmptyView()
        case let .updateRequired(message, url):
            page(title: "Update needed",
                 body: message.isEmpty ? "This version of Babson Radio is too old to keep working. Update it from the App Store to continue." : message,
                 button: "Update", action: { if let url { openURL(url) } },
                 code: "BR-APP-001")
        case let .maintenance(message):
            page(title: "Back soon",
                 body: message.isEmpty ? "Babson Radio is down for a short while. Please try again in a few minutes." : message,
                 button: nil, action: {},
                 code: "BR-APP-002")
        }
    }

    private func page(title: String, body: String, button: String?, action: @escaping () -> Void, code: String) -> some View {
        ZStack {
            HWDesk()
            VStack(spacing: 16) {
                Spacer()
                Text(title).font(BRFont.display(34)).foregroundColor(scheme == .dark ? .brDkText : .brLtText)
                Text(body).font(BRFont.body(16, .regular)).multilineTextAlignment(.center)
                    .foregroundColor(scheme == .dark ? .brDkSub : .brLtSub).padding(.horizontal, 32)
                Text(code).font(BRFont.body(12, .regular)).foregroundColor(scheme == .dark ? .brDkSub : .brLtSub)
                Spacer()
                if let button {
                    Button(action: action) {
                        Text(button).font(BRFont.display(15)).frame(maxWidth: .infinity).padding(.vertical, 16)
                    }
                    .buttonStyle(HWKeyStyle(corner: 14, lit: false, height: nil))
                    .padding(.horizontal, 32).padding(.bottom, 40)
                }
            }
        }
        .transition(.opacity).zIndex(4)
    }
}

/// Dismissible "a newer version is available" strip, once a day.
struct UpdateRecommendedBanner: View {
    @ObservedObject private var mgr = AppConfigManager.shared
    @Environment(\.colorScheme) private var scheme
    @Environment(\.openURL) private var openURL

    var body: some View {
        if mgr.showRecommendedBanner {
            HStack(spacing: 12) {
                Text(mgr.config.update.message.isEmpty ? "A newer version of Babson Radio is available." : mgr.config.update.message)
                    .font(BRFont.body(14, .semibold)).foregroundColor(scheme == .dark ? .brDkText : .brLtText)
                Spacer(minLength: 0)
                if let url = URL(string: mgr.config.update.storeUrl) {
                    Button("Update") { openURL(url) }.font(BRFont.body(14, .bold))
                }
                Button { mgr.dismissRecommendedBanner() } label: { Image(systemName: "xmark") }
                    .accessibilityLabel("Dismiss")
                    .frame(width: 44, height: 44)
            }
            .padding(.leading, 16)
            .background(.ultraThinMaterial)
        }
    }
}

/// Admin-set banner for the Live page (text slot `liveBanner`). Blank means nothing shows.
struct LiveBannerStrip: View {
    @ObservedObject private var mgr = AppConfigManager.shared
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        let msg = mgr.config.textValue("liveBanner")
        if !msg.isEmpty {
            Text(msg)
                .font(BRFont.body(14, .semibold))
                .foregroundColor(scheme == .dark ? .brDkText : .brLtText)
                .multilineTextAlignment(.center)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 8).padding(.horizontal, 16)
                .background(.ultraThinMaterial)
        }
    }
}

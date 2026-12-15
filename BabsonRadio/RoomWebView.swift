import SwiftUI
import WebKit
import Combine
import SafariServices

// MARK: - The site's own room inside the app (spec: /mnt/project-files/android/app-web-bridge.md)
// Live, Schedule, Library and Members can show https://babsonradio.com/app/<tab>, the site's phone column, so the app carries every
// detail of the website. Off until the admin switch `features.roomWeb` is on (missing key = off here, unlike other switches).
// Native keeps the bars, sign-in, Profile, playback, lock screen and CarPlay. If the page doesn't say `ready` within 10 seconds,
// or fails to load, the tab falls back to its native screen.

enum RoomWebTab: String { case live, schedule, library, members
    var index: Int { switch self { case .live: 0; case .schedule: 1; case .library: 2; case .members: 3 } }
}

/// One web view per tab, kept alive so switching tabs doesn't reload the room.
@MainActor
final class RoomWebStore {
    static let shared = RoomWebStore()
    private var hosts: [RoomWebTab: RoomWebHost] = [:]
    func host(_ tab: RoomWebTab) -> RoomWebHost {
        if let h = hosts[tab] { return h }
        let h = RoomWebHost(tab: tab)
        hosts[tab] = h
        return h
    }
    /// Sign-out or theme changes reach every open tab.
    func broadcast(_ detail: [String: Any]) { hosts.values.forEach { $0.send(detail) } }
}

@MainActor
final class RoomWebHost: NSObject, ObservableObject, WKScriptMessageHandler, WKNavigationDelegate {
    enum Phase { case loading, ready, failed }
    let tab: RoomWebTab
    let webView: WKWebView
    @Published var phase: Phase = .loading
    private var bag = Set<AnyCancellable>()
    private var timeout: Task<Void, Never>?
    private var theme = "light"
    private static let pool = WKProcessPool()

    init(tab: RoomWebTab) {
        self.tab = tab
        let cfg = WKWebViewConfiguration()
        cfg.processPool = Self.pool
        cfg.allowsInlineMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = .all   // audio is native; the page never plays sound itself
        let ucc = WKUserContentController()
        let boot = """
        window.BabsonApp = { platform: 'ios', post: function (s) { window.webkit.messageHandlers.babson.postMessage(typeof s === 'string' ? s : JSON.stringify(s)) } };
        (function () { var st = document.createElement('style');
          st.textContent = 'html{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}input,textarea{-webkit-user-select:text;user-select:text}';
          document.documentElement.appendChild(st) })();
        """
        ucc.addUserScript(WKUserScript(source: boot, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        cfg.userContentController = ucc
        webView = WKWebView(frame: .zero, configuration: cfg)
        super.init()
        ucc.add(WeakHandler(self), name: "babson")
        webView.navigationDelegate = self
        webView.isOpaque = false
        webView.backgroundColor = UIColor(red: 0.29, green: 0.18, blue: 0.11, alpha: 1)   // walnut, so nothing flashes white
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.scrollView.bouncesZoom = false
        webView.scrollView.minimumZoomScale = 1
        webView.scrollView.maximumZoomScale = 1
        webView.allowsLinkPreview = false
        observe()
    }

    // MARK: loading

    func load(theme: String, wide: Bool) {
        self.theme = theme
        var c = URLComponents(string: BackendConfig.baseURLString + "/app/" + tab.rawValue)!
        let v = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "0"
        c.queryItems = [URLQueryItem(name: "platform", value: "ios"), URLQueryItem(name: "theme", value: theme), URLQueryItem(name: "v", value: v)]
        if wide { c.queryItems?.append(URLQueryItem(name: "wide", value: "1")) }
        guard let url = c.url else { phase = .failed; return }
        phase = .loading
        webView.load(URLRequest(url: url, cachePolicy: .useProtocolCachePolicy, timeoutInterval: 15))
        timeout?.cancel()
        timeout = Task { [weak self] in
            try? await Task.sleep(nanoseconds: 10_000_000_000)
            guard let self, !Task.isCancelled, self.phase == .loading else { return }
            self.phase = .failed
        }
    }

    func setTheme(_ t: String) {
        guard t != theme else { return }
        theme = t
        send(["type": "theme", "theme": t])
    }

    // MARK: native -> web

    func send(_ detail: [String: Any]) {
        guard phase == .ready,
              let data = try? JSONSerialization.data(withJSONObject: detail),
              let json = String(data: data, encoding: .utf8) else { return }
        webView.evaluateJavaScript("window.dispatchEvent(new CustomEvent('br:native', { detail: \(json) }))", completionHandler: nil)
    }

    private func sendState() {
        let a = AudioPlayerManager.shared
        let insets = UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow }.first?.safeAreaInsets ?? .zero
        send(["type": "state", "playing": a.isPlaying, "buffering": a.isBuffering, "volumeDb": NSNull(), "theme": theme,
              "signedIn": AuthManager.shared.isSignedIn, "safeTop": insets.top, "safeBottom": insets.bottom])
    }

    private func sendNowPlaying() {
        // The page polls /api/nowplaying itself too; this just makes it instant. Send the raw fields it reads.
        guard let np = AudioPlayerManager.shared.nowPlaying,
              let data = try? JSONEncoder().encode(RoomWebNP(np)),
              let obj = try? JSONSerialization.jsonObject(with: data) else { return }
        send(["type": "nowPlaying", "nowPlaying": obj])
    }

    private func observe() {
        let a = AudioPlayerManager.shared
        a.$isPlaying.combineLatest(a.$isBuffering).removeDuplicates { $0 == $1 }
            .receive(on: RunLoop.main).sink { [weak self] _ in self?.sendState() }.store(in: &bag)
        a.$nowPlaying.removeDuplicates().receive(on: RunLoop.main).sink { [weak self] _ in self?.sendNowPlaying() }.store(in: &bag)
        AuthManager.shared.$isSignedIn.removeDuplicates().dropFirst().receive(on: RunLoop.main).sink { [weak self] on in
            guard let self else { return }
            if on { Task { await self.handoff() } } else { self.send(["type": "handoff", "token": NSNull()]) }
            self.sendState()
        }.store(in: &bag)
    }

    // MARK: web -> native

    func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let s = message.body as? String, let data = s.data(using: .utf8),
              let m = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
              let type = m["type"] as? String else { return }
        let a = AudioPlayerManager.shared
        switch type {
        case "ready":
            timeout?.cancel()
            phase = .ready
            sendState(); sendNowPlaying()
        case "play":
            a.play()
        case "pause":
            a.stop()   // a paused live stream goes stale, same as the site
        case "skip":
            haptic("medium")
            Task { _ = try? await BackendAPI.post("/api/skip", [:]) as SkipResponseLoose }
        case "volume":
            break      // iPhone volume is the hardware buttons; the knob on iOS only shows the level (see notes)
        case "haptic":
            haptic(m["kind"] as? String ?? "light")
        case "handoff":
            Task { await handoff() }
        case "open":
            open(m["screen"] as? String ?? "", url: m["url"] as? String)
        default:
            break
        }
    }

    private func haptic(_ kind: String) {
        switch kind {
        case "medium": UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        case "click": UISelectionFeedbackGenerator().selectionChanged()
        default: UIImpactFeedbackGenerator(style: .light).impactOccurred()
        }
    }

    private func handoff() async {
        guard AuthManager.shared.isSignedIn else { send(["type": "handoff", "token": NSNull()]); return }
        let r: HandoffResponse? = try? await BackendAPI.post("/api/auth/app-handoff", [:])
        send(["type": "handoff", "token": r?.token ?? NSNull()])
    }

    private func open(_ screen: String, url: String?) {
        switch screen {
        case "live": TabRouter.shared.request = 0
        case "schedule": TabRouter.shared.request = 1
        case "library": TabRouter.shared.request = 2
        case "members", "booking-native": TabRouter.shared.request = 3
        case "signin", "signup", "profile", "settings": TabRouter.shared.request = 4
        case "url": if let u = url.flatMap(URL.init(string:)) { present(u) }
        default: break
        }
    }

    private func present(_ url: URL) {
        guard ["http", "https"].contains(url.scheme?.lowercased() ?? "") else { return }
        let top = UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow }.first?.rootViewController
        var vc = top
        while let p = vc?.presentedViewController { vc = p }
        vc?.present(SFSafariViewController(url: url), animated: true)
    }

    // MARK: navigation: room tabs switch tabs, everything else opens in the in-app browser

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = action.request.url else { return .cancel }
        if action.targetFrame?.isMainFrame == false { return .allow }
        let site = URL(string: BackendConfig.baseURLString)?.host
        if url.host == site {
            let p = url.path
            if p.hasPrefix("/app/") {
                let name = String(p.dropFirst(5)).split(separator: "/").first.map(String.init) ?? ""
                if let t = RoomWebTab(rawValue: name), t != tab, action.navigationType == .linkActivated {
                    TabRouter.shared.request = t.index
                    return .cancel
                }
                return .allow
            }
            let map: [String: Int] = ["/": 0, "/schedule": 1, "/library": 2, "/members": 3]
            if let i = map[p] { TabRouter.shared.request = i; return .cancel }
            if action.navigationType == .other { return .allow }   // the page's own redirects and reloads
        }
        present(url)
        return .cancel
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { phase = .failed }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { phase = .failed }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { webView.reload() }
}

/// WKUserContentController keeps its handlers strongly; this breaks the cycle.
private final class WeakHandler: NSObject, WKScriptMessageHandler {
    weak var target: (any WKScriptMessageHandler)?
    init(_ t: any WKScriptMessageHandler) { target = t }
    func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage) {
        target?.userContentController(ucc, didReceive: message)
    }
}

nonisolated private struct HandoffResponse: Decodable { let token: String? }
nonisolated private struct SkipResponseLoose: Decodable {}

/// The now-playing fields the page reads, in the site's own names.
nonisolated private struct RoomWebNP: Encodable {
    let configured: Bool; let title: String; let artist: String; let album: String; let art: String
    let elapsed: Double; let duration: Double; let isLive: Bool; let isShow: Bool?; let showOnly: Bool?
    let showTitle: String?; let blockTitle: String?; let streamer: String; let onAirManual: Bool?
    init(_ n: NowPlayingInfo) {
        configured = n.configured; title = n.title; artist = n.artist; album = n.album; art = n.art
        elapsed = n.elapsed; duration = n.duration; isLive = n.isLive; isShow = n.isShow; showOnly = n.showOnly
        showTitle = n.showTitle; blockTitle = n.blockTitle; streamer = n.streamer; onAirManual = n.onAirManual
    }
}

private struct RoomWebRepresentable: UIViewRepresentable {
    let host: RoomWebHost
    func makeUIView(context: Context) -> WKWebView { host.webView }
    func updateUIView(_ v: WKWebView, context: Context) {}
}

/// A room tab: the site's page when the switch is on and it loads, the native screen otherwise.
struct RoomWebTabView<Fallback: View>: View {
    let tab: RoomWebTab
    @ViewBuilder var fallback: () -> Fallback
    @ObservedObject private var host: RoomWebHost
    @Environment(\.colorScheme) private var scheme
    @Environment(\.horizontalSizeClass) private var hSize

    init(tab: RoomWebTab, @ViewBuilder fallback: @escaping () -> Fallback) {
        self.tab = tab
        self.fallback = fallback
        _host = ObservedObject(wrappedValue: RoomWebStore.shared.host(tab))
    }

    var body: some View {
        GeometryReader { geo in
            ZStack {
                if host.phase == .failed {
                    fallback()
                } else {
                    RoomWebRepresentable(host: host).ignoresSafeArea(edges: .top)
                    if host.phase == .loading {
                        Color(red: 0.29, green: 0.18, blue: 0.11).ignoresSafeArea()
                            .overlay(ProgressView().tint(.white))
                            .allowsHitTesting(false)
                    }
                }
            }
            .onAppear {
                if host.webView.url == nil { host.load(theme: scheme == .dark ? "dark" : "light", wide: geo.size.width >= 800) }
            }
        }
        .onChange(of: scheme) { _, s in host.setTheme(s == .dark ? "dark" : "light") }
    }
}

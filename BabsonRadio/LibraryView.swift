import SwiftUI
import Combine
import WebKit

// MARK: - Library tab (Shows and Episodes)
// Shows (the station's shows) sit above the episodes. The old Shows tab was merged in here.
// Episodes the person saved, plus "Based on your interests" (worked out on the server from what they saved and liked).
// Episodes are YouTube videos the station added; they play in a sheet inside the app. Students only.

nonisolated struct LibEpisode: Identifiable, Decodable, Hashable {
    let id: String
    let title: String
    let showName: String
    let showSlug: String
    let category: String
    let description: String
    let youtubeID: String
    let thumbnailURL: String
    let duration: Double
    let publishedAt: Double   // milliseconds
    let isNew: Bool
    /// True for archived live shows (audio from AzuraCast); those never have a video.
    var audio: Bool? = nil

    var subtitle: String {
        var parts = [showName]
        if !category.isEmpty { parts.append(category) }
        if publishedAt > 0 { parts.append(Date(timeIntervalSince1970: publishedAt / 1000).formatted(.dateTime.month(.abbreviated).day())) }
        return parts.filter { !$0.isEmpty }.joined(separator: " · ")
    }
}

nonisolated private struct LibraryReply: Decodable {
    struct ForYou: Decodable { let basedOnInterests: Bool; let items: [LibEpisode] }
    let saved: [LibEpisode]
    let savedIds: [String]
    let forYou: ForYou
}
nonisolated private struct EpisodesReply: Decodable { let items: [LibEpisode]; let savedIds: [String] }

@MainActor
final class LibraryManager: ObservableObject {
    static let shared = LibraryManager()

    @Published var saved: [LibEpisode] = []
    @Published var savedIds: Set<String> = []
    @Published var forYou: [LibEpisode] = []
    @Published var basedOnInterests = false
    @Published var all: [LibEpisode] = []
    @Published var loaded = false
    @Published var error: String?

    func loadLibrary() async {
        do {
            let r: LibraryReply = try await BackendAPI.get("/api/library")
            saved = r.saved; savedIds = Set(r.savedIds)
            forYou = r.forYou.items; basedOnInterests = r.forYou.basedOnInterests
            error = nil
        } catch { self.error = (error as? BackendError)?.message ?? error.localizedDescription }
        loaded = true
    }

    func loadAll() async {
        do {
            let r: EpisodesReply = try await BackendAPI.get("/api/episodes")
            all = r.items; savedIds = Set(r.savedIds)
            error = nil
        } catch { self.error = (error as? BackendError)?.message ?? error.localizedDescription }
        loaded = true
    }

    /// Save or un-save. The star changes right away and goes back if the server says no.
    func toggle(_ ep: LibEpisode) async {
        let was = savedIds.contains(ep.id)
        if was { savedIds.remove(ep.id); saved.removeAll { $0.id == ep.id } }
        else { savedIds.insert(ep.id); saved.insert(ep, at: 0) }
        do { let _: EmptyResponse = try await BackendAPI.post("/api/library", ["episodeId": ep.id, "saved": !was]) }
        catch {
            if was { savedIds.insert(ep.id); saved.insert(ep, at: 0) } else { savedIds.remove(ep.id); saved.removeAll { $0.id == ep.id } }
            self.error = (error as? BackendError)?.message ?? error.localizedDescription
        }
    }
}

struct LibraryView: View {
    @ObservedObject private var lib = LibraryManager.shared
    @ObservedObject private var auth = AuthManager.shared
    @Environment(\.colorScheme) private var scheme
    @State private var query = ""
    @State private var isSearching = false

    /// Episodes whose title, show or category contains what was typed (search used to be its own tab).
    private var results: [LibEpisode] {
        let q = query.trimmingCharacters(in: .whitespaces).lowercased()
        guard !q.isEmpty else { return [] }
        return lib.all.filter { $0.title.lowercased().contains(q) || $0.showName.lowercased().contains(q) || $0.category.lowercased().contains(q) }
    }
    private var searchingNow: Bool { !query.trimmingCharacters(in: .whitespaces).isEmpty }

    private var text: Color { RoomInk.ink }
    private var sub: Color { RoomInk.sub }
    private var canUse: Bool { auth.canAccessLibrary }

    @ObservedObject private var showsMgr = ShowsManager.shared
    @State private var cat = ""
    @State private var openShow: ShowItem?
    @FocusState private var searchFocused: Bool

    /// Shows that match the search and the picked kind (the site's LibraryColumn `match`).
    private var shelfShows: [ShowItem] {
        let q = query.trimmingCharacters(in: .whitespaces).lowercased()
        return showsMgr.shows.filter { s in
            (cat.isEmpty || s.category.lowercased() == cat.lowercased())
            && (q.isEmpty || s.name.lowercased().contains(q) || s.category.lowercased().contains(q) || s.hosts.lowercased().contains(q) || s.description.lowercased().contains(q))
        }
    }

    var body: some View {
        NavigationStack {
            GeometryReader { geo in
                let inner = roomInnerWidth(geo.size.width)
                RoomPage {
                    // 1. the search card and the kinds of show as thin divider tabs
                    RoomBay {
                        VStack(alignment: .leading, spacing: 14) {
                            searchCard
                            categoryTabs
                        }
                    }
                    if searchingNow {
                        RoomSheet {
                            VStack(alignment: .leading, spacing: 0) {
                                if shelfShows.isEmpty { Text("No shows match. Try another word.").font(BRFont.body(16, .regular)) }
                                ForEach(shelfShows) { s in
                                    Button { UISelectionFeedbackGenerator().selectionChanged(); openShow = s } label: {
                                        (Text(s.name).foregroundColor(RInk.link).fontWeight(.semibold)
                                         + Text(s.category.isEmpty ? "" : " · \(s.category)").foregroundColor(RInk.sub))
                                            .font(BRFont.body(17, .regular)).frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                                    }
                                    .buttonStyle(.plain)
                                }
                            }
                        }
                    } else {
                        // 2. the shelf of records, six to a shelf, filled out with blank sleeves and a white label
                        // every record stands on a shelf: one row of two (three from 648 pt) per shelf (Ryan, Dec 23)
                        let rows = shelfRows(cols: inner >= 648 ? 3 : 2)
                        ForEach(rows.indices, id: \.self) { ri in
                            RoomBay(label: ri == 0 ? (cat.isEmpty ? "All shows" : "\(cat) shows") : nil, bottom: 0) {
                                shelf(rows[ri], last: rows.last?.last?.0 ?? -1, inner: inner).padding(.top, 8)
                            }
                        }
                    }
                    if canUse {
                        if let e = lib.error { RoomSheet { Text(e).font(BRFont.body(14, .regular)).foregroundColor(RInk.live) } }
                        RoomSheet {
                            VStack(alignment: .leading, spacing: 12) {
                                Text("Saved").font(BRFont.display(24)).foregroundColor(RInk.green)
                                if lib.saved.isEmpty {
                                    LoadingText(done: lib.loaded, "Nothing saved yet.").font(BRFont.body(15, .regular)).foregroundColor(sub)
                                }
                                ForEach(lib.saved) { EpisodeListRow(ep: $0) }
                            }
                        }
                        // Anything you save moves up to Saved right away, so it leaves this list.
                        let fresh = lib.forYou.filter { !lib.savedIds.contains($0.id) }
                        if !fresh.isEmpty {
                            RoomSheet {
                                VStack(alignment: .leading, spacing: 12) {
                                    Text(lib.basedOnInterests ? "Based on your interests" : "New episodes").font(BRFont.display(24)).foregroundColor(RInk.green)
                                    ForEach(fresh) { EpisodeListRow(ep: $0) }
                                }
                            }
                        }
                        RoomSheet { HostShowCard(compact: false) }
                    } else {
                        RoomSheet {
                            Text(auth.isSignedIn ? "Ask a Babson student to sponsor you to play episodes." : "Sign in with your school email to play and save episodes.")
                                .font(BRFont.body(16, .regular))
                        }
                    }
                }
            }
            .animation(.easeInOut(duration: 0.25), value: lib.savedIds)
            .navigationTitle("")
            .navigationBarTitleDisplayMode(.inline)
            .profileButton()
            .onChange(of: searchFocused) { _, now in SearchState.shared.active = now }
            .onDisappear { SearchState.shared.active = false }
            .navigationDestination(for: ShowItem.self) { ShowDetailView(show: $0) }
            .sheet(item: $openShow) { s in NavigationStack { ShowDetailView(show: s) } }
            .refreshable { await showsMgr.load(); if canUse { await lib.loadLibrary(); await lib.loadAll() } }
        }
        .task { if showsMgr.shows.isEmpty { await showsMgr.load() } }
        .task(id: canUse) { if canUse { await lib.loadLibrary(); await lib.loadAll() } }
    }

    // MARK: the site's search card (`.searchcard`, `.sbar`)

    private var searchCard: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(canUse ? "Find a show or episode" : "Find a show").font(BRFont.body(16, .bold))
            HStack(spacing: 8) {
                Image(systemName: "magnifyingglass").font(.system(size: 16, weight: .semibold)).foregroundColor(Color(hex: "57524A"))
                TextField("", text: $query, prompt: Text("Search").foregroundColor(Color(hex: "57524A")))
                    .font(BRFont.body(19, .semibold)).foregroundColor(RInk.ink)
                    .focused($searchFocused).submitLabel(.search).autocorrectionDisabled()
                if !query.isEmpty {
                    Button { query = "" } label: {
                        Image(systemName: "xmark").font(.system(size: 11, weight: .bold)).foregroundColor(Color(hex: "F6F1E4"))
                            .frame(width: 26, height: 26).background(Circle().fill(Color.rgba("1B1914", 0.35)))
                            .frame(width: 44, height: 44)
                    }
                    .buttonStyle(.plain).accessibilityLabel("Clear the search")
                }
            }
            .padding(.leading, 12).padding(.trailing, query.isEmpty ? 8 : 0)
            .frame(height: 44)
            .background(RoundedRectangle(cornerRadius: 12).fill(Color.rgba("1B1914", searchFocused ? 0.14 : 0.1)))
            .overlay(RoundedRectangle(cornerRadius: 12).stroke(Color.rgba("1B1914", 0.25), lineWidth: 1).blur(radius: 1).offset(y: 1).clipShape(RoundedRectangle(cornerRadius: 12)))
            .overlay(RoundedRectangle(cornerRadius: 12).stroke(Color(hex: "0B4A30"), lineWidth: searchFocused ? 2 : 0).padding(-1))
            Text("\(shelfShows.count) \(shelfShows.count == 1 ? "show" : "shows")\(cat.isEmpty ? "" : " in \(cat)")")
                .font(BRFont.body(14, .semibold)).foregroundColor(RInk.sub).padding(.top, 4)
            if searchingNow && canUse {
                VStack(alignment: .leading, spacing: 0) {
                    Rectangle().fill(Color.rgba("1B1914", 0.2)).frame(height: 1)
                    if results.isEmpty { Text("No episodes match.").font(BRFont.body(14, .regular)).foregroundColor(RInk.sub).padding(.top, 6) }
                    ForEach(results.prefix(12)) { EpisodeListRow(ep: $0).padding(.vertical, 4) }
                }
                .padding(.top, 8)
            }
        }
        .roomSheet(padding: EdgeInsets(top: 18, leading: 20, bottom: 18, trailing: 20))
    }

    // MARK: kinds of show: thin tabs in the category colors (Ryan's mockup ruling), the brushed tile look

    private var categoryTabs: some View {
        let cats = ShowCategory.allCases.filter { AppConfigManager.shared.config.categoryVisible($0.rawValue.lowercased()) }
        return WrapLayout(h: 8, v: 8) {
            ForEach(cats, id: \.self) { c in
                let on = cat == c.rawValue
                Button { UISelectionFeedbackGenerator().selectionChanged(); cat = on ? "" : c.rawValue } label: {
                    Text(c.rawValue).font(BRFont.body(19, .bold)).foregroundColor(.white)
                        .shadow(color: .rgba("000000", 0.35), radius: 0.5, y: 1)
                        .padding(.horizontal, 14).frame(height: 40)
                        .background { CatTileFill(color: c.color) }
                        .clipShape(UnevenRoundedRectangle(topLeadingRadius: 6, topTrailingRadius: 6))
                        .overlay(UnevenRoundedRectangle(topLeadingRadius: 6, topTrailingRadius: 6).stroke(Color(hex: "F2C94C"), lineWidth: on ? 3 : 0).padding(-1.5))
                        .cssShadow(.rgba("000000", on ? 0 : 0.35), y: 2, blur: 3)
                        .opacity(!cat.isEmpty && !on ? 0.6 : 1)
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(on ? .isSelected : [])
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    // MARK: shelves: real shows first, then blank sleeves and the white label, at least two shelves of six

    private func shelfRows(cols: Int) -> [[(Int, ShowItem?)]] {
        let list = shelfShows
        let total = max(cols * 2, Int(ceil(Double(list.count + 1) / Double(cols))) * cols)
        let items: [(Int, ShowItem?)] = (0..<total).map { i in (i, i < list.count ? list[i] : nil) }
        return stride(from: 0, to: items.count, by: cols).map { Array(items[$0..<min($0 + cols, items.count)]) }
    }

    private func shelf(_ row: [(Int, ShowItem?)], last lastIndex: Int, inner: CGFloat) -> some View {
        let cols = inner >= 648 ? 3 : 2
        let side = (inner - CGFloat(cols - 1) * 14) / CGFloat(cols)
        let leans: [Double] = [6, 4, 7, 5, 4, 6]
        return HStack(alignment: .bottom, spacing: 14) {
            ForEach(row, id: \.0) { item in
                let (i, show) = item
                Group {
                    if let s = show {
                        Button { UISelectionFeedbackGenerator().selectionChanged(); openShow = s } label: {
                            RoomSleeve(lean: leans[i % 6], perspective: 900, name: s.name, nameSize: 16,
                                       tag: s.category.isEmpty ? nil : (s.category, ShowCategory(rawValue: s.category.capitalized)?.color ?? Color(hex: "46463F"))) {
                                ZStack {
                                    (ShowCategory(rawValue: s.category.capitalized)?.color ?? Color(hex: "1D6B4A"))
                                    AsyncImage(url: URL(string: s.artworkURL)) { img in img.resizable().scaledToFill() } placeholder: { ProgressView().controlSize(.small) }
                                }
                            }
                        }
                        .buttonStyle(SleeveLiftStyle())
                        .accessibilityLabel("\(s.name): episodes")
                    } else if i == lastIndex {
                        Button { TabRouter.shared.request = 3 } label: { RoomSleeve(lean: leans[i % 6], perspective: 900) { WhiteLabel() } }
                            .buttonStyle(SleeveLiftStyle())
                            .accessibilityLabel("Your show here: how to host a show")
                    } else {
                        RoomSleeve(lean: leans[i % 6], perspective: 900) { SleeveBG.gradient(i) }.accessibilityHidden(true)
                    }
                }
                .frame(width: side, height: side)
            }
            Spacer(minLength: 0)
        }
    }
}

/// A Library category fill: the flat color, a dark gradient toward the label, and a light brushed grain (spec §14 `.cat-tile`).
struct CatTileFill: View {
    let color: Color
    var body: some View {
        ZStack {
            color
            LinearGradient(stops: [.init(color: .rgba("000000", 0.45), location: 0), .init(color: .rgba("000000", 0.28), location: 0.38), .init(color: .clear, location: 0.85)], startPoint: .bottom, endPoint: .top)
            Canvas { c, s in
                let cols: [Color] = [.rgba("FFFFFF", 0.55), .rgba("BEBEBE", 0.9), .rgba("EBEBEB", 0.8), .rgba("AAAAAA", 0.9)]
                var y: CGFloat = 0; var k = 0
                while y < s.height { c.fill(Path(CGRect(x: 0, y: y, width: s.width, height: 1)), with: .color(cols[k % 4])); y += 1; k += 1 }
            }
            .blendMode(.multiply).opacity(0.5)
        }
    }
}

extension ShowCategory {
    /// Dec 13 Library colors (site CATEGORY_COLORS).
    var color: Color {
        switch self {
        case .news: Color(hex: "DA4882"); case .talk: Color(hex: "DD6849"); case .music: Color(hex: "C4BD3D")
        case .interview: Color(hex: "4A97D4"); case .podcast: Color(hex: "AC68D1")
        }
    }
}

// MARK: - One episode: picture, title, play and save

struct EpisodeListRow: View {
    let ep: LibEpisode
    @ObservedObject private var lib = LibraryManager.shared
    @Environment(\.colorScheme) private var scheme
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        HStack(spacing: 12) {
            Button { dismiss(); EpisodeTape.shared.play(ep) } label: {
                ZStack {
                    Color.black.opacity(0.55)
                    AsyncImage(url: URL(string: ep.thumbnailURL)) { img in img.resizable().scaledToFill() } placeholder: { ProgressView().controlSize(.small) }
                    Color.black.opacity(0.25)
                    Image(systemName: "play.fill").foregroundColor(.white)
                }
                .frame(width: 96, height: 54)
                .clipShape(RoundedRectangle(cornerRadius: 8))
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Play \(ep.title)")

            VStack(alignment: .leading, spacing: 3) {
                Text(ep.title).font(BRFont.body(14, .semibold)).lineLimit(2)
                    .foregroundColor(scheme == .dark ? .brDkText : .brLtText)
                Text(ep.subtitle).font(BRFont.body(12, .regular)).lineLimit(1)
                    .foregroundColor(scheme == .dark ? .brDkSub : .brLtSub)
            }
            Spacer(minLength: 0)

            Button { Task { await lib.toggle(ep) } } label: {
                Group {
                    if lib.savedIds.contains(ep.id) { HWStar(filled: true, size: 20) }
                    else { Image(systemName: "star").font(.system(size: 18)).foregroundColor(scheme == .dark ? .brDkSub : .brLtSub) }
                }
                    .frame(width: 36, height: 36)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(lib.savedIds.contains(ep.id) ? "Remove from library" : "Save to library")
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .brCard()
    }
}

// MARK: - The video sheet

struct EpisodePlayerSheet: View {
    let ep: LibEpisode
    @Environment(\.dismiss) private var dismiss
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            YouTubeBox(videoID: ep.youtubeID)
                .aspectRatio(16.0 / 9.0, contentMode: .fit)
                .frame(maxWidth: .infinity)
                .background(Color.black)
            VStack(alignment: .leading, spacing: 8) {
                Text(ep.title).font(BRFont.body(18, .semibold))
                    .foregroundColor(scheme == .dark ? .brDkText : .brLtText)
                Text(ep.subtitle).font(BRFont.body(13, .regular))
                    .foregroundColor(scheme == .dark ? .brDkSub : .brLtSub)
                if !ep.description.isEmpty {
                    Text(ep.description).font(BRFont.body(14, .regular))
                        .foregroundColor(scheme == .dark ? .brDkSub : .brLtSub)
                }
                Button("Done") { dismiss() }
                    .font(BRFont.body(15, .semibold))
                    .padding(.top, 8)
            }
            .padding(20)
            Spacer()
        }
        .hwPage()
        .presentationDragIndicator(.visible)
        // The live stream would play over the video, so pause it.
        .onAppear { if AudioPlayerManager.shared.isPlaying { AudioPlayerManager.shared.stop() } }
    }
}

/// A YouTube player with a spinner behind it while it loads (slow connections).
struct YouTubeBox: View {
    let videoID: String
    var body: some View {
        ZStack {
            Color.black
            ProgressView().tint(.white).controlSize(.large)
            YouTubeView(videoID: videoID)
        }
    }
}

struct YouTubeView: UIViewRepresentable {
    let videoID: String

    func makeUIView(context: Context) -> WKWebView {
        let cfg = WKWebViewConfiguration()
        cfg.allowsInlineMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = []
        let v = WKWebView(frame: .zero, configuration: cfg)
        v.scrollView.isScrollEnabled = false
        v.isOpaque = false
        v.backgroundColor = .clear            // see-through until the player draws, so the spinner behind it shows
        v.scrollView.backgroundColor = .clear
        let html = """
        <html><head><meta name="viewport" content="width=device-width,initial-scale=1">
        <style>html,body{margin:0;height:100%;background:transparent}iframe{border:0;width:100%;height:100%}</style></head>
        <body><iframe src="https://www.youtube-nocookie.com/embed/\(videoID)?playsinline=1&autoplay=1&rel=0"
        allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe></body></html>
        """
        v.loadHTMLString(html, baseURL: URL(string: "https://www.youtube-nocookie.com"))
        return v
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}
}

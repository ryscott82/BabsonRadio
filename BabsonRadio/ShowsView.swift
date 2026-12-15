import SwiftUI
import Combine

// MARK: - Shows (a section of the Library tab)
// The station's shows with their description and hosts, the same list as the website's Shows page. Tap one to see its episodes.

nonisolated struct ShowItem: Identifiable, Decodable, Hashable {
    let id: String
    let slug: String
    let name: String
    let category: String
    let description: String
    let longDescription: String
    let artworkURL: String
    let isFeatured: Bool
    let hostNames: [String]
    let totalEpisodes: Int

    var hosts: String { hostNames.joined(separator: ", ") }
}

nonisolated private struct ShowsReply: Decodable { let items: [ShowItem] }

@MainActor
final class ShowsManager: ObservableObject {
    static let shared = ShowsManager()
    @Published var shows: [ShowItem] = []
    @Published var loaded = false
    @Published var error: String?

    func load() async {
        do {
            let r: ShowsReply = try await BackendAPI.get("/api/shows")
            shows = r.items; error = nil
        } catch { self.error = (error as? BackendError)?.message ?? error.localizedDescription }
        loaded = true
    }
}

/// The Shows section of the Library tab (it used to be its own tab). Rows push a ShowDetailView, so the Library's NavigationStack
/// must declare `.navigationDestination(for: ShowItem.self)`. Loads when it appears; the Library's pull to refresh calls `mgr.load()`.
struct ShowsSection: View {
    @ObservedObject private var mgr = ShowsManager.shared
    @ObservedObject private var auth = AuthManager.shared
    @Environment(\.colorScheme) private var scheme

    private var sub: Color { scheme == .dark ? .brDkSub : .brLtSub }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            BRSectionHeader(title: "Shows")
            if let e = mgr.error { Text(e).font(BRFont.body(13, .regular)).foregroundColor(.brRed) }
            if mgr.loaded && mgr.shows.isEmpty && mgr.error == nil {
                Text("New shows will show up here as they are added.").font(BRFont.body(14, .regular)).foregroundColor(sub)
            } else if !mgr.loaded {
                Text("Loading…").font(BRFont.body(14, .regular)).foregroundColor(sub)
            }
            ForEach(mgr.shows) { show in
                NavigationLink(value: show) { ShowRow(show: show) }.buttonStyle(.plain)
            }
        }
        .task(id: auth.canAccessLibrary) { if auth.canAccessLibrary { await mgr.load() } }
    }
}

private struct ShowRow: View {
    let show: ShowItem
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        HStack(spacing: 14) {
            ShowArt(show: show).frame(width: 72, height: 72)
            VStack(alignment: .leading, spacing: 3) {
                Text(show.name).font(BRFont.body(16, .semibold)).lineLimit(1)
                    .foregroundColor(scheme == .dark ? .brDkText : .brLtText)
                if !show.category.isEmpty {
                    Text(show.category).font(BRFont.body(12, .regular)).foregroundColor(scheme == .dark ? .brDkSub : .brLtSub)
                }
                Text(show.description).font(BRFont.body(13, .regular)).lineLimit(2)
                    .foregroundColor(scheme == .dark ? .brDkSub : .brLtSub)
                if !show.hosts.isEmpty {
                    Text(show.hosts).font(BRFont.body(12, .regular)).lineLimit(1)
                        .foregroundColor(scheme == .dark ? .brDkSub : .brLtSub)
                }
            }
            Spacer(minLength: 0)
            Image(systemName: "chevron.right").font(.system(size: 13, weight: .semibold))
                .foregroundColor(scheme == .dark ? .brDkSub : .brLtSub)
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .brCard()
    }
}

/// The show's picture, or its first letter on a plain plate. No green gradient.
private struct ShowArt: View {
    let show: ShowItem
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        ZStack {
            (scheme == .dark ? Color.white.opacity(0.08) : Color.black.opacity(0.07))
            Text(String(show.name.prefix(1))).font(BRFont.display(30)).foregroundColor(scheme == .dark ? .brDkSub : .brLtSub)
            if let u = URL(string: show.artworkURL), !show.artworkURL.isEmpty {
                AsyncImage(url: u) { $0.resizable().scaledToFill() } placeholder: { Color.clear }
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: 10))
    }
}

/// Mockup D4: the show as the site's gatefold, on paper. Cover, kind and host, Share; then its episodes as "tracks" with a
/// round play key and a save star. Playing one puts the YouTube player at the top of this same sheet and pauses the live
/// stream; closing the video picks the stream back up.
struct ShowDetailView: View {
    let show: ShowItem
    @ObservedObject private var lib = LibraryManager.shared
    @State private var playing: LibEpisode? = nil
    @State private var resumeLive = false
    private var episodes: [LibEpisode] { lib.all.filter { $0.showSlug == show.slug } }
    private var meta: String {
        var p: [String] = []
        if !show.category.isEmpty { p.append(show.category.capitalized) }
        if !show.hosts.isEmpty { p.append("Hosted by \(show.hosts)") }
        return p.joined(separator: " · ")
    }

    var body: some View {
        ScrollView(showsIndicators: false) {
            VStack(alignment: .leading, spacing: 0) {
                if let ep = playing {
                    ZStack(alignment: .topTrailing) {
                        YouTubeView(videoID: ep.youtubeID).aspectRatio(16.0 / 9.0, contentMode: .fit).frame(maxWidth: .infinity).background(Color.black)
                        Button { closeVideo() } label: {
                            Image(systemName: "xmark").font(.system(size: 13, weight: .bold)).foregroundColor(.white)
                                .frame(width: 30, height: 30).background(Circle().fill(Color.black.opacity(0.6)))
                                .frame(width: 44, height: 44)
                        }
                        .accessibilityLabel("Close video")
                    }
                }
                VStack(alignment: .leading, spacing: 14) {
                    HStack(alignment: .top, spacing: 14) {
                        ShowArt(show: show).frame(width: playing == nil ? 84 : 52, height: playing == nil ? 84 : 52)
                            .cssShadow(.rgba("000000", 0.35), x: 1, y: 2, blur: 4)
                        VStack(alignment: .leading, spacing: 4) {
                            Text(show.name).font(BRFont.display(26)).foregroundColor(RInk.ink)
                            if !meta.isEmpty { Text(meta).font(BRFont.body(14, .regular)).foregroundColor(RInk.sub) }
                            if playing == nil {
                                ShareLink(item: URL(string: "https://babsonradio.com/shows/\(show.slug)")!, message: Text(show.name + " on Babson Radio")) { Text("Share") }
                                    .buttonStyle(RoomSteelKeyStyle()).padding(.top, 4)
                            }
                        }
                    }
                    if playing != nil {
                        // The site's note box: green rule on the left, light green wash.
                        Text("Live radio paused while you watch. It picks up again when you close the video.")
                            .font(BRFont.body(14, .regular)).foregroundColor(RInk.ink)
                            .padding(.horizontal, 12).padding(.vertical, 9)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(Color.rgba("0B5236", 0.1))
                            .overlay(alignment: .leading) { Rectangle().fill(RInk.green).frame(width: 3) }
                    } else {
                        let d = show.longDescription.isEmpty ? show.description : show.longDescription
                        if !d.isEmpty { Text(d).font(BRFont.body(16, .regular)).foregroundColor(RInk.ink).fixedSize(horizontal: false, vertical: true) }
                    }
                    Text("Episodes").font(BRFont.display(20)).foregroundColor(RInk.green)
                    VStack(spacing: 0) {
                        if episodes.isEmpty {
                            Text(lib.loaded ? "No episodes yet." : "Loading…").font(BRFont.body(14, .regular)).foregroundColor(RInk.sub)
                                .frame(maxWidth: .infinity, alignment: .leading)
                        }
                        ForEach(episodes) { ep in
                            TrackRow(ep: ep, playing: playing?.id == ep.id) { play(ep) }
                        }
                    }
                    if AuthManager.shared.isSignedIn {
                        ReportContentButton(what: "Show page: \(show.name)", text: show.longDescription.isEmpty ? show.description : show.longDescription)
                            .foregroundColor(RInk.sub)
                    }
                }
                .padding(.horizontal, 20).padding(.top, 20).padding(.bottom, 30)
            }
        }
        .background(PaperFill().ignoresSafeArea())
        .environment(\.colorScheme, .light)
        .navigationBarTitleDisplayMode(.inline)
        .presentationDragIndicator(.visible)
        .presentationBackground { PaperFill() }
        .task { if !lib.loaded { await lib.loadAll() } }
        .onDisappear { if playing != nil { closeVideo() } }
    }

    private func play(_ ep: LibEpisode) {
        let audio = AudioPlayerManager.shared
        if audio.isPlaying { resumeLive = true; audio.stop() }
        withAnimation(.easeInOut(duration: 0.2)) { playing = ep }
    }
    private func closeVideo() {
        withAnimation(.easeInOut(duration: 0.2)) { playing = nil }
        if resumeLive { resumeLive = false; AudioPlayerManager.shared.play() }
    }
}

/// One episode as a gatefold track: round steel play key, title (green with "· Playing" while it plays), date and length, star.
struct TrackRow: View {
    let ep: LibEpisode
    var playing = false
    let onPlay: () -> Void
    @ObservedObject private var lib = LibraryManager.shared
    private var line: String {
        var p: [String] = []
        if ep.publishedAt > 0 { p.append(Date(timeIntervalSince1970: ep.publishedAt / 1000).formatted(.dateTime.month(.abbreviated).day())) }
        if ep.duration > 0 { p.append("\(Int((ep.duration / 60).rounded())) min") }
        return p.joined(separator: " · ")
    }
    var body: some View {
        let saved = lib.savedIds.contains(ep.id)
        HStack(spacing: 12) {
            Button(action: onPlay) {
                Image(systemName: "play.fill").font(.system(size: 12)).foregroundColor(Color(hex: "24272A")).offset(x: 1)
                    .frame(width: 34, height: 34)
                    .background(Circle().fill(LinearGradient(colors: [Color(hex: "E6E8EA"), Color(hex: "A2A7AC")], startPoint: .top, endPoint: .bottom)))
                    .background(Circle().fill(Color(hex: "3B3E42")).offset(y: 2))
                    .frame(width: 44, height: 44)
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Play \(ep.title)")
            VStack(alignment: .leading, spacing: 2) {
                Text(ep.title + (playing ? " · Playing" : "")).font(BRFont.body(15, .semibold)).foregroundColor(playing ? RInk.green : RInk.ink).lineLimit(2)
                if !line.isEmpty { Text(line).font(BRFont.body(12, .regular)).foregroundColor(RInk.sub) }
            }
            Spacer(minLength: 0)
            Button { Task { await lib.toggle(ep) } } label: {
                Image(systemName: "star.fill").font(.system(size: 18))
                    .foregroundColor(saved ? Color(hex: "C9A227") : Color.rgba("1B1914", 0.3))
                    .frame(width: 44, height: 44)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(saved ? "Remove from library" : "Save to library")
        }
        .overlay(alignment: .bottom) { Rectangle().fill(Color.rgba("1B1914", 0.18)).frame(height: 1) }
    }
}

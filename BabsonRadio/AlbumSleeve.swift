import SwiftUI

// The sleeve that opens when you tap the album cover on Live (site: components/room/AlbumSleeve.tsx; Ryan, Dec 24 for the app):
// left page = album, facts, Apple Music / Spotify, track list with the playing track marked; right page = the credits, always
// showing (no tabs), because credits are a standout feature. Pages sit side by side from 600 pt wide and stack on phones.
// The sleeve grows with the screen (each page up to 520 pt) and never scrolls: if the text doesn't fit it shrinks, down to 55%.
// Same as Android (spec: room-native-spec.md, "Album sleeve").

nonisolated struct AlbumCredit: Decodable, Equatable { var name: String; var roles: [String] }
nonisolated struct AlbumTrack: Decodable, Equatable { var n: Int; var title: String; var length: Int }
nonisolated struct AlbumInfo: Decodable, Equatable {
    var artist = "", album = "", year = "", genre = "", label = "", art = ""
    var appleMusic = "", spotify = ""
    var tracks: [AlbumTrack] = []
    var producers: [String] = [], writers: [String] = [], engineers: [String] = []
    var musicians: [AlbumCredit] = []
    var source = ""
    enum K: String, CodingKey { case artist, album, year, genre, label, art, appleMusic, spotify, tracks, producers, writers, engineers, musicians, source }
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: K.self)
        func s(_ k: K) -> String { (try? c.decode(String.self, forKey: k)) ?? "" }
        func a(_ k: K) -> [String] { (try? c.decode([String].self, forKey: k)) ?? [] }
        artist = s(.artist); album = s(.album); year = s(.year); genre = s(.genre); label = s(.label); art = s(.art)
        appleMusic = s(.appleMusic); spotify = s(.spotify); source = s(.source)
        tracks = (try? c.decode([AlbumTrack].self, forKey: .tracks)) ?? []
        producers = a(.producers); writers = a(.writers); engineers = a(.engineers)
        musicians = (try? c.decode([AlbumCredit].self, forKey: .musicians)) ?? []
    }
}
private nonisolated struct AlbumReply: Decodable { let info: AlbumInfo? }

/// Same matching as the site's sameTrack: ignore case, accents and anything in brackets.
private func sameTrack(_ a: String, _ b: String) -> Bool {
    func clean(_ s: String) -> String {
        s.replacingOccurrences(of: "\\s*[(\\[][^)\\]]*[)\\]]", with: "", options: .regularExpression)
            .folding(options: [.caseInsensitive, .diacriticInsensitive], locale: nil)
            .components(separatedBy: CharacterSet.alphanumerics.inverted).filter { !$0.isEmpty }.joined(separator: " ")
    }
    let x = clean(a), y = clean(b)
    return !x.isEmpty && x == y
}

private func lengthText(_ s: Int) -> String { s > 0 ? String(format: "%d:%02d", s / 60, s % 60) : "" }

/// Shown until the person opens the sleeve once.
enum SleeveHint {
    static let key = "br.sleeveOpened"
    static var seen: Bool { UserDefaults.standard.bool(forKey: key) }
    static func markSeen() { UserDefaults.standard.set(true, forKey: key) }
}

struct AlbumSleeveView: View {
    let np: NowPlayingInfo?
    let cover: UIImage?
    var onClose: () -> Void
    @ObservedObject private var theme = ArtTheme.shared
    @State private var info: AlbumInfo?
    @State private var done = false
    @Environment(\.openURL) private var openURL

    // the inside is painted from the cover: its main color blended toward the next two, like a printed gatefold
    private var paint: (a: Color, b: Color, c: Color, light: Bool) {
        let p = theme.palette.isEmpty ? [ArtRGB.babson] : theme.palette
        let base = p[0], c1 = p.count > 1 ? p[1] : base, c2 = p.count > 2 ? p[2] : c1
        let lum = 0.2126 * base.r + 0.7152 * base.g + 0.0722 * base.b
        return (base.color, c1.color.mix(with: base.color, by: 0.62), c2.color.mix(with: base.color, by: 0.66), lum > 0.58)
    }
    private var ink: Color { paint.light ? Color(hex: "1D1B17") : .white }
    private var inkSoft: Color { paint.light ? .rgba("1D1B17", 0.72) : .rgba("FFFFFF", 0.78) }
    private var inkLine: Color { paint.light ? .rgba("1D1B17", 0.2) : .rgba("FFFFFF", 0.22) }
    private var inkHi: Color { paint.light ? .rgba("1D1B17", 0.1) : .rgba("FFFFFF", 0.14) }

    private var artist: String {
        if let a = info?.artist, !a.isEmpty { return a }
        return np?.artist ?? ""
    }
    private var album: String {
        if let a = info?.album, !a.isEmpty { return a }
        if let a = np?.album, !a.isEmpty { return a }
        return np?.title.isEmpty == false ? np!.title : "Babson Radio"
    }
    private var facts: String {
        [artist, info?.year ?? "", info?.genre ?? "", (info?.tracks.isEmpty == false) ? "\(info!.tracks.count) tracks" : ""]
            .filter { !$0.isEmpty }.joined(separator: " · ")
    }
    private func enc(_ s: String) -> String { s.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? s }
    private var appleURL: URL? { URL(string: info?.appleMusic.isEmpty == false ? info!.appleMusic : "https://music.apple.com/us/search?term=\(enc("\(artist) \(album)"))") }
    private var spotifyURL: URL? { URL(string: info?.spotify.isEmpty == false ? info!.spotify : "https://open.spotify.com/search/\(enc("\(artist) \(album)"))") }

    var body: some View {
        GeometryReader { g in
            let wide = g.size.width >= 600
            let top: CGFloat = wide ? 70 : 64
            let availH = g.size.height - top - 16
            // each page: as big as the screen allows, capped at 520
            let page = wide ? min(520, (g.size.width - 60) / 2, availH) : min(520, g.size.width - 24)
            ZStack {
                // the room dims behind it; tap outside to put it back
                RadialGradient(colors: [.rgba("0A0C0C", 0.82), .rgba("030404", 0.95)], center: UnitPoint(x: 0.5, y: 0.4), startRadius: 0, endRadius: max(g.size.width, g.size.height))
                    .ignoresSafeArea()
                    .onTapGesture(perform: onClose)
                if wide {
                    HStack(spacing: 4) {
                        pageBox(side: .left, w: page, h: page) { leftPage }
                        pageBox(side: .right, w: page, h: page) { creditsPage }
                    }
                    .background(alignment: .trailing) { disc(page * 0.95).offset(x: page * 0.55) }
                    .offset(x: -page * 0.12, y: top / 2)
                } else {
                    // phones: the record peeks out above the stacked gatefold
                    VStack(spacing: 0) {
                        Spacer(minLength: 0)
                        ZStack(alignment: .top) {
                            disc(g.size.width * 0.5).offset(y: -g.size.width * 0.3)
                            VStack(spacing: 0) {
                                FitToHeight(minScale: 0.55) {
                                    VStack(alignment: .leading, spacing: 18) { leftPage; Rectangle().fill(inkLine).frame(height: 1); creditsPage }
                                }
                            }
                            .padding(.horizontal, 20).padding(.vertical, 18)
                            .frame(width: page, height: min(availH - g.size.width * 0.22, availH))
                            .background(LinearGradient(colors: [paint.a, paint.b, paint.c], startPoint: UnitPoint(x: 0.25, y: 0), endPoint: UnitPoint(x: 0.75, y: 1)))
                            .cssShadow(.rgba("000000", 0.6), y: -10, blur: 34)
                        }
                    }
                    .frame(maxWidth: .infinity)
                }
                Button(action: onClose) {
                    Text("Put it back ×").font(BRFont.body(15, .bold)).foregroundColor(.white)
                        .padding(.horizontal, 14).frame(minHeight: 44)
                        .background(RoundedRectangle(cornerRadius: 6).fill(Color.rgba("000000", 0.6)))
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topTrailing)
                .padding(.trailing, 16).padding(.top, 8)
            }
        }
        .environment(\.colorScheme, paint.light ? .light : .dark)
        .task(id: "\(np?.artist ?? "")|\(np?.album ?? "")") { await load() }
        .onAppear { SleeveHint.markSeen() }
        .accessibilityElement(children: .contain)
        .accessibilityLabel("\(album) by \(artist)")
    }

    private func load() async {
        guard let np, !np.album.isEmpty else { done = true; return }
        done = false
        let r: AlbumReply? = try? await BackendAPI.getPublic("/api/album?artist=\(enc(np.artist))&album=\(enc(np.album))&title=\(enc(np.title))")
        info = r?.info; done = true
    }

    private enum Side { case left, right }
    private func pageBox<C: View>(side: Side, w: CGFloat, h: CGFloat, @ViewBuilder _ c: () -> C) -> some View {
        let content = c()
        return FitToHeight(minScale: 0.55) { content }
            .padding(26)
            .frame(width: w, height: h)
            .background(LinearGradient(colors: [paint.a, paint.b, paint.c], startPoint: UnitPoint(x: 0.25, y: 0), endPoint: UnitPoint(x: 0.75, y: 1)))
            // the fold: a soft shadow along the spine side of each page
            .overlay(alignment: side == .left ? .trailing : .leading) {
                LinearGradient(colors: [.rgba("000000", 0.35), .clear], startPoint: side == .left ? .trailing : .leading, endPoint: side == .left ? .leading : .trailing)
                    .frame(width: 26).allowsHitTesting(false)
            }
            .cssShadow(.rgba("000000", 0.55), y: 18, blur: 44)
    }

    private func disc(_ d: CGFloat) -> some View {
        ZStack {
            Image("room_record_photo").resizable().scaledToFill()
            Group {
                if let cover { Image(uiImage: cover).resizable().scaledToFill() } else { Image("room_cover").resizable().scaledToFill() }
            }
            .frame(width: d * 0.51, height: d * 0.51).clipShape(Circle())
            .overlay(Circle().strokeBorder(Color.rgba("000000", 0.5), lineWidth: 1))
            Image("room_record_sheen").resizable().scaledToFill().padding(d * 0.015).allowsHitTesting(false)
        }
        .frame(width: d, height: d).clipShape(Circle())
        .cssShadow(.rgba("000000", 0.65), y: 8, blur: 20)
        .accessibilityHidden(true)
    }

    // MARK: pages

    private var leftPage: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(album).font(BRFont.display(32)).foregroundColor(ink).lineLimit(3)
            if !facts.isEmpty { Text(facts).font(BRFont.body(16, .regular)).foregroundColor(inkSoft) }
            HStack(spacing: 10) {
                if let appleURL { Button("Apple Music") { openURL(appleURL) }.buttonStyle(RoomSteelKeyStyle()) }
                if let spotifyURL { Button("Spotify") { openURL(spotifyURL) }.buttonStyle(RoomSteelKeyStyle()) }
            }
            .padding(.vertical, 8)
            tracks
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var tracks: some View {
        VStack(spacing: 0) {
            if let info, !info.tracks.isEmpty {
                ForEach(info.tracks, id: \.n) { t in
                    let on = np.map { sameTrack($0.title, t.title) } ?? false
                    HStack(spacing: 8) {
                        Group { if on { Image(systemName: "waveform").symbolEffect(.variableColor.iterative) } else { Text("\(t.n)") } }
                            .frame(width: 26, alignment: .leading).opacity(on ? 1 : 0.7)
                        Text(t.title).lineLimit(1)
                        Spacer(minLength: 6)
                        Text(lengthText(t.length)).opacity(0.75)
                    }
                    .font(BRFont.body(16, on ? .bold : .regular)).foregroundColor(ink)
                    .padding(.vertical, 7).padding(.horizontal, 6)
                    .background(on ? RoundedRectangle(cornerRadius: 4).fill(inkHi) : nil)
                    .overlay(alignment: .leading) { if on { Rectangle().fill(ink).frame(width: 3) } }
                    .overlay(alignment: .bottom) { Rectangle().fill(inkLine).frame(height: 1) }
                    .accessibilityAddTraits(on ? .isSelected : [])
                }
            } else {
                LoadingText(done: done, "The track list for this album isn't available right now.", loading: "Looking up the track list…")
                    .font(BRFont.body(15, .regular)).foregroundColor(inkSoft).frame(maxWidth: .infinity, alignment: .leading)
            }
        }
    }

    private var creditsPage: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Credits").font(BRFont.display(24)).foregroundColor(ink)
            if let info {
                let rows: [(String, String)] = [("Produced by", info.producers.joined(separator: ", ")), ("Written by", info.writers.joined(separator: ", ")),
                                                ("Engineered by", info.engineers.joined(separator: ", ")), ("Label", info.label)].filter { !$0.1.isEmpty }
                if rows.isEmpty && info.musicians.isEmpty {
                    Text("Full credits for this album are coming soon.").font(BRFont.body(15, .regular)).foregroundColor(inkSoft)
                }
                ForEach(rows, id: \.0) { row in
                    VStack(alignment: .leading, spacing: 1) {
                        Text(row.0).font(BRFont.body(13, .bold)).foregroundColor(inkSoft)
                        Text(row.1).font(BRFont.body(16, .regular)).foregroundColor(ink)
                    }
                }
                if !info.musicians.isEmpty {
                    Text("Musicians").font(BRFont.body(13, .bold)).foregroundColor(inkSoft).padding(.top, 4)
                    ForEach(info.musicians, id: \.name) { m in
                        HStack(alignment: .firstTextBaseline, spacing: 10) {
                            Text(m.name).foregroundColor(ink)
                            Spacer(minLength: 4)
                            Text(m.roles.joined(separator: ", ")).foregroundColor(inkSoft).multilineTextAlignment(.trailing)
                        }
                        .font(BRFont.body(16, .regular)).padding(.vertical, 4)
                        .overlay(alignment: .bottom) { Rectangle().fill(inkLine).frame(height: 1) }
                    }
                }
                if !info.source.isEmpty { Text("Source: \(info.source)").font(BRFont.body(12, .regular)).foregroundColor(inkSoft).padding(.top, 6) }
            } else {
                LoadingText(done: done, "Credits aren't available yet.", loading: "Looking up credits…").font(BRFont.body(15, .regular)).foregroundColor(inkSoft)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// Lays its content out at full size, then shrinks it (never below `minScale`) so it fits the height: no scrolling.
struct FitToHeight<C: View>: View {
    var minScale: CGFloat = 0.55
    @ViewBuilder var content: () -> C
    @State private var natural: CGFloat = 0
    var body: some View {
        GeometryReader { g in
            let s = natural > 0 ? max(minScale, min(1, g.size.height / natural)) : 1
            content()
                .frame(width: g.size.width / s, alignment: .topLeading)
                .fixedSize(horizontal: false, vertical: true)
                .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { natural = $0 }
                .scaleEffect(s, anchor: .topLeading)
                .frame(width: g.size.width, height: g.size.height, alignment: .topLeading)
                .clipped()
        }
    }
}

/// The small paper tag on the hero cover that says the cover opens: shows until the sleeve has been opened once.
struct SleeveHintTag: View {
    var body: some View {
        HStack(spacing: 4) {
            Image(systemName: "hand.tap").font(.system(size: 12, weight: .bold))
            Text("Tap for album info").font(BRFont.body(13, .bold))
        }
        .foregroundColor(Color(hex: "0B6B47"))
        .padding(.horizontal, 9).padding(.vertical, 5)
        .background(PaperFill(tile: 300))
        .cssShadow(.rgba("000000", 0.35), x: 1, y: 2, blur: 3)
        .rotationEffect(.degrees(-3))
        .accessibilityHidden(true)
    }
}

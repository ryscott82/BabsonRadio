import SwiftUI

// MARK: - Live tab, bookshelf column (mockup group B, Dec 15)
// The site's phone page as one scrolling wall: green back panel between two walnut rails, walnut shelves, the big sleeve with the
// record player and the receiver on top, then the Now playing poster, the Up next clipboard, the wall calendar with a lamp and the
// featured shows two to a shelf. Paper keeps its brightness at night; only the wall and wood go dark.
// The old desk screen (PhoneLiveDesk) is still in LiveDesk.swift and is used when the admin switch `roomLive` is off.

enum RoomTex {
    static let green = "room_greenwall"
    static let walnutH = "room_walnut_h"
    static let walnutV = "room_walnut_v"
    static let paper = "room_paper"
}

/// The green back panel. A dark layer sits on top at night, so paper and controls above it keep their brightness.
struct RoomWall: View {
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        ZStack {
            Color(hex: "0F5A3C")
            Image(RoomTex.green).resizable(resizingMode: .tile)
            Color.black.opacity(scheme == .dark ? 0.5 : 0)
        }
    }
}

/// A walnut shelf board across the column, with a light edge on top and a shadow underneath.
struct RoomShelf: View {
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        ZStack {
            Image(RoomTex.walnutH).resizable(resizingMode: .tile)
            Color.black.opacity(scheme == .dark ? 0.35 : 0)
        }
        .frame(height: 18)
        .overlay(alignment: .top) { Rectangle().fill(Color.white.opacity(0.22)).frame(height: 1) }
        .shadow(color: .black.opacity(0.5), radius: 5, x: 0, y: 4)
    }
}

/// Paper sheet that keeps its brightness at night.
struct RoomPaper: ViewModifier {
    func body(content: Content) -> some View {
        content
            .background(Image(RoomTex.paper).resizable(resizingMode: .tile))
            .clipShape(RoundedRectangle(cornerRadius: 3))
            .shadow(color: .black.opacity(0.35), radius: 4, x: 0, y: 3)
    }
}
extension View { func roomPaper() -> some View { modifier(RoomPaper()) } }

struct LiveRoomView<Drawer: View>: View {
    let canPlay: Bool
    var lockedNote: String?
    @ViewBuilder var drawer: () -> Drawer

    @ObservedObject private var audio = AudioPlayerManager.shared
    @ObservedObject private var theme = ArtTheme.shared
    @ObservedObject private var vol = SystemVolume.shared
    @ObservedObject private var shows = ShowsManager.shared
    @StateObject private var slots = SlotsManager()
    @Environment(\.colorScheme) private var scheme
    @State private var showDrawer = false
    @State private var openShow: ShowItem?

    private var np: NowPlayingInfo? { audio.nowPlaying }
    private var album: Bool { theme.albumOn }
    private var ink: Color { Color(hex: "1A1710") }

    private var titleText: String {
        guard let np, !np.title.isEmpty else { return "Babson Radio" }
        return np.title
    }
    private var artistText: String {
        guard let np, !np.title.isEmpty else { return "Live from campus" }
        if np.onAir, let show = np.showTitle, !show.isEmpty, np.showOnly != true {
            return np.streamer.isEmpty ? show : "\(show) with \(np.streamer)"
        }
        return np.artist.isEmpty ? "Babson Radio" : np.artist
    }
    private var albumLine: String {
        guard let a = np?.album, !a.isEmpty else { return "" }
        return "From \(a)"
    }
    private func clock(_ s: Double) -> String {
        let t = max(0, Int(s))
        return "\(t / 60):" + String(format: "%02d", t % 60)
    }

    var body: some View {
        GeometryReader { geo in
            let rail: CGFloat = 10
            let cw = geo.size.width - rail * 2
            ScrollView(showsIndicators: false) {
                VStack(spacing: 0) {
                    hero(cw)
                    RoomShelf()
                    posterBay(cw)
                    RoomShelf()
                    clipboardBay(cw)
                    RoomShelf()
                    calendarBay(cw)
                    RoomShelf()
                    featured(cw)
                    Color.clear.frame(height: 24)
                }
                .frame(width: cw)
                .padding(.horizontal, rail)
                .background(alignment: .leading) { railView.frame(width: rail) }
                .background(alignment: .trailing) { railView.frame(width: rail) }
            }
            .background(RoomWall())
            .ignoresSafeArea(edges: .top)
        }
        .background(VolumeHost().frame(width: 1, height: 1).allowsHitTesting(false), alignment: .topLeading)
        .task { await slots.loadFeed(); if shows.shows.isEmpty { await shows.load() } }
        .sheet(isPresented: $showDrawer) {
            ZStack {
                Color(hex: "1F2A24").ignoresSafeArea()
                ScrollView { drawer().padding(.vertical, 20) }
            }
            .presentationDetents([.medium, .large])
            .presentationDragIndicator(.visible)
        }
        .sheet(item: $openShow) { s in NavigationStack { ShowDetailView(show: s) } }
    }

    private var railView: some View {
        ZStack {
            Image(RoomTex.walnutV).resizable(resizingMode: .tile)
            Color.black.opacity(scheme == .dark ? 0.35 : 0)
        }
        .ignoresSafeArea()
    }

    // MARK: hero: sleeve, record player, receiver

    private func hero(_ cw: CGFloat) -> some View {
        VStack(spacing: 0) {
            VStack(spacing: 0) {
                if let a = np?.announcement, !a.text.isEmpty {
                    Text(a.text).font(BRFont.body(13, .semibold)).foregroundColor(ink).multilineTextAlignment(.center)
                        .padding(10).frame(maxWidth: cw * 0.9).roomPaper().padding(.bottom, 8)
                } else if let note = lockedNote {
                    Text(note).font(BRFont.body(13, .semibold)).foregroundColor(ink).multilineTextAlignment(.center)
                        .padding(10).frame(maxWidth: cw * 0.9).roomPaper().padding(.bottom, 8)
                }
                DeskSleeve(image: audio.coverImage, size: cw * 0.74)
                    .rotationEffect(.degrees(-1.5))
                turntable(cw).padding(.top, -cw * 0.1)
                receiver(cw).padding(.top, -2)
                Color.clear.frame(height: 18)
            }
            .padding(.top, 64)
        }
        .frame(maxWidth: .infinity)
        .background(RoomWall())
        .overlay(alignment: .top) {
            HStack {
                if np?.onAir ?? false { HWOnAirLamp(playing: audio.isPlaying, beat: audio.beatClock) }
                Spacer()
                ProfileCircleButton()
            }
            .padding(.horizontal, 12).padding(.top, 52)
        }
    }

    /// The record player, tilted back so only a thin ellipse of the record shows on the plinth.
    private func turntable(_ cw: CGFloat) -> some View {
        let s = cw * 0.62
        return ZStack {
            RoundedRectangle(cornerRadius: 4).fill(Color(hex: "2B2118"))
                .overlay(Image(RoomTex.walnutH).resizable(resizingMode: .tile).opacity(0.6).clipShape(RoundedRectangle(cornerRadius: 4)))
                .frame(width: cw * 0.86, height: cw * 0.2)
            DeskRecord(size: s, label: album ? theme.main.color : Color(hex: "3A3A36"))
                .scaleEffect(x: 1, y: 0.24)
                .frame(width: s, height: s * 0.24)
        }
        .accessibilityHidden(true)
    }

    /// The black receiver on the shelf: volume knob, level meter, pause and skip.
    private func receiver(_ cw: CGFloat) -> some View {
        HStack(spacing: 10) {
            VStack(spacing: 2) {
                HWDial(size: 40, value: Binding(get: { vol.level }, set: { vol.level = $0 }), onChange: { vol.set($0) })
                Text("Volume").font(BRFont.body(9, .medium)).foregroundColor(.white.opacity(0.75))
            }
            HWEQWell(color: .hwLED, playing: audio.isPlaying, beat: audio.beatClock)
                .frame(height: 46)
            VStack(spacing: 2) {
                Button { if canPlay { audio.toggle() } } label: {
                    Group {
                        if audio.isBuffering { ProgressView().tint(.white) }
                        else { Image(systemName: audio.isPlaying ? "pause.fill" : "play.fill").font(.system(size: 16, weight: .bold)) }
                    }
                    .foregroundColor(.white).frame(width: 44, height: 36)
                    .background(RoundedRectangle(cornerRadius: 6).fill(LinearGradient(colors: [Color(hex: "4A4A4A"), Color(hex: "2A2A2A")], startPoint: .top, endPoint: .bottom)))
                }
                .buttonStyle(.plain).opacity(canPlay ? 1 : 0.4)
                .accessibilityLabel(audio.isPlaying ? "Pause" : "Play")
                Text(audio.isPlaying ? "Pause" : "Play").font(BRFont.body(9, .medium)).foregroundColor(.white.opacity(0.75))
            }
            VStack(spacing: 2) {
                SkipControl().frame(width: 40, height: 40)
                Text("Skip").font(BRFont.body(9, .medium)).foregroundColor(.white.opacity(0.75))
            }
        }
        .padding(.horizontal, 12).padding(.vertical, 10)
        .frame(width: cw * 0.92)
        .background(
            RoundedRectangle(cornerRadius: 8)
                .fill(LinearGradient(colors: [Color(hex: "2C2C2C"), Color(hex: "121212")], startPoint: .top, endPoint: .bottom))
                .overlay(RoundedRectangle(cornerRadius: 8).strokeBorder(Color.white.opacity(0.12), lineWidth: 1))
        )
        .shadow(color: .black.opacity(0.5), radius: 6, x: 0, y: 5)
    }

    // MARK: poster: Now playing

    private func posterBay(_ cw: CGFloat) -> some View {
        VStack(spacing: 0) {
            VStack(spacing: 0) {
                VStack(alignment: .leading, spacing: 4) {
                    HStack {
                        Text("Now playing").font(BRFont.body(12, .semibold))
                        Spacer()
                        Text("Babson Radio").font(BRFont.body(12, .semibold))
                    }
                    .foregroundColor(.white.opacity(0.85))
                    Text(titleText).font(BRFont.display(34)).foregroundColor(.white).lineLimit(2).minimumScaleFactor(0.7)
                }
                .padding(14).frame(maxWidth: .infinity, alignment: .leading)
                .background(Color(hex: "125F40"))

                VStack(alignment: .leading, spacing: 8) {
                    Text(artistText).font(BRFont.body(18, .bold)).foregroundColor(ink)
                    if !albumLine.isEmpty { Text(albumLine).font(BRFont.body(14, .regular)).foregroundColor(Color(hex: "6A6258")) }
                    if let np, np.duration > 0 {
                        ProgressView(value: min(max(np.elapsed, 0), np.duration), total: np.duration).tint(Color(hex: "0B6B47"))
                        HStack { Text(clock(np.elapsed)); Spacer(); Text(clock(np.duration)) }
                            .font(BRFont.body(11, .regular)).foregroundColor(Color(hex: "6A6258"))
                    }
                    if let n = np?.next, !n.title.isEmpty {
                        Text("Next: \(n.title)\(n.artist.isEmpty ? "" : " - \(n.artist)")")
                            .font(BRFont.body(12, .regular)).foregroundColor(Color(hex: "6A6258")).lineLimit(1)
                    }
                    if AppConfigManager.shared.config.feature("reactions") {
                        LiveExtrasView(mode: .reactions)
                    }
                    Button { showDrawer = true } label: {
                        Label("Ratings, set list and pinned message", systemImage: "chevron.up.circle")
                            .font(BRFont.body(13, .semibold)).foregroundColor(Color(hex: "0B6B47"))
                            .frame(minHeight: 44)
                    }
                    .buttonStyle(.plain)
                }
                .padding(14).frame(maxWidth: .infinity, alignment: .leading)
                .roomPaper()
            }
            .frame(width: cw * 0.92)
            .shadow(color: .black.opacity(0.4), radius: 5, x: 0, y: 4)
            .padding(.vertical, 20)
        }
        .frame(maxWidth: .infinity)
        .background(RoomWall())
    }

    // MARK: clipboard: Up next

    private var upNext: [ScheduleEntry] {
        slots.feed.filter { $0.source != "auto" && $0.endAt > Date() }.sorted { $0.startAt < $1.startAt }.prefix(3).map { $0 }
    }

    private func clipboardBay(_ cw: CGFloat) -> some View {
        VStack(spacing: 0) {
            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    Text("Up next").font(BRFont.display(22)).foregroundColor(ink)
                    Spacer()
                    Button("See the week") { TabRouter.shared.request = 1 }
                        .font(BRFont.body(12, .semibold)).foregroundColor(Color(hex: "0B6B47"))
                }
                if upNext.isEmpty {
                    Text(slots.isLoading ? "Loading…" : AppConfigManager.shared.config.textValue("emptySchedule", default: "No live shows coming up. Music is playing."))
                        .font(BRFont.body(14, .regular)).foregroundColor(Color(hex: "6A6258"))
                }
                ForEach(upNext) { e in
                    HStack(alignment: .firstTextBaseline, spacing: 10) {
                        Text(e.startAt.formatted(date: .omitted, time: .shortened)).font(BRFont.body(13, .bold)).foregroundColor(.brRed)
                        Text(e.title).font(BRFont.body(14, .regular)).foregroundColor(ink).lineLimit(1)
                    }
                }
            }
            .padding(16).frame(width: cw * 0.92, alignment: .leading)
            .roomPaper()
            .padding(.vertical, 24)
        }
        .frame(maxWidth: .infinity)
        .background(RoomWall())
    }

    // MARK: calendar and lamp

    private func calendarBay(_ cw: CGFloat) -> some View {
        let cal = Calendar.current
        let now = Date()
        let monthStart = cal.date(from: cal.dateComponents([.year, .month], from: now)) ?? now
        let days = cal.range(of: .day, in: .month, for: monthStart)?.count ?? 30
        let lead = (cal.component(.weekday, from: monthStart) - cal.firstWeekday + 7) % 7
        let today = cal.component(.day, from: now)
        let cols = Array(repeating: GridItem(.flexible(), spacing: 0), count: 7)
        let todayShows = slots.feed.filter { $0.source != "auto" && cal.isDate($0.startAt, inSameDayAs: now) }
        return VStack(spacing: 0) {
            HStack(alignment: .top, spacing: 8) {
                VStack(alignment: .leading, spacing: 6) {
                    HStack {
                        Text(now.formatted(.dateTime.month(.wide))).font(BRFont.display(20)).foregroundColor(Color(hex: "0B6B47"))
                        Spacer()
                        Text(now.formatted(.dateTime.year())).font(BRFont.body(12, .regular)).foregroundColor(Color(hex: "6A6258"))
                    }
                    LazyVGrid(columns: cols, spacing: 4) {
                        ForEach(Array(0..<lead), id: \.self) { _ in Color.clear.frame(height: 20) }
                        ForEach(1...days, id: \.self) { d in
                            Text("\(d)").font(BRFont.body(11, d == today ? .bold : .regular)).foregroundColor(ink)
                                .frame(maxWidth: .infinity, minHeight: 20)
                                .overlay { if d == today { Circle().stroke(Color.brRed, lineWidth: 1.5) } }
                        }
                    }
                    Text(todayShows.isEmpty
                         ? "\(now.formatted(.dateTime.month(.abbreviated).day())): No live shows. Music all day."
                         : todayShows.map { "\($0.startAt.formatted(date: .omitted, time: .shortened)) \($0.title)" }.joined(separator: " · "))
                        .font(BRFont.body(11, .regular)).foregroundColor(Color(hex: "6A6258"))
                }
                .padding(12).frame(width: cw * 0.66).roomPaper()
                Image(systemName: "lamp.desk.fill").font(.system(size: 54)).foregroundColor(Color(hex: "B7B7B0"))
                    .shadow(color: Color(hex: "FFD58A").opacity(0.5), radius: 14)
                    .accessibilityHidden(true)
            }
            .padding(.vertical, 22)
        }
        .frame(maxWidth: .infinity)
        .background(RoomWall())
    }

    // MARK: featured shows, two to a shelf

    private func featured(_ cw: CGFloat) -> some View {
        let list = (shows.shows.filter(\.isFeatured).isEmpty ? shows.shows : shows.shows.filter(\.isFeatured))
        let rows = stride(from: 0, to: list.count, by: 2).map { Array(list[$0..<min($0 + 2, list.count)]) }
        let side = (cw - 36) / 2
        return VStack(spacing: 0) {
            ForEach(Array(rows.enumerated()), id: \.offset) { i, row in
                HStack(spacing: 12) {
                    ForEach(row) { s in showSleeve(s, side) }
                    if row.count == 1 { Color.clear.frame(width: side, height: side) }
                }
                .padding(.top, 16)
                .frame(maxWidth: .infinity)
                .background(RoomWall())
                RoomShelf()
            }
        }
    }

    private func showSleeve(_ s: ShowItem, _ side: CGFloat) -> some View {
        Button { openShow = s } label: {
            ZStack(alignment: .bottomLeading) {
                AsyncImage(url: URL(string: s.artworkURL)) { img in img.resizable().scaledToFill() } placeholder: { Color(hex: "125F40") }
                    .frame(width: side, height: side).clipped()
                LinearGradient(colors: [.clear, .black.opacity(0.6)], startPoint: .center, endPoint: .bottom)
                Text(s.name).font(BRFont.body(13, .bold)).foregroundColor(.white).lineLimit(2).padding(8)
            }
            .frame(width: side, height: side)
            .shadow(color: .black.opacity(0.5), radius: 4, x: 0, y: 3)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(s.name)
    }
}

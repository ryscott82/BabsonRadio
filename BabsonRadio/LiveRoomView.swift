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
    var body: some View { BayWall() }
}

/// A walnut shelf board across the column (spec §2).
struct RoomShelf: View {
    var body: some View { RoomShelfBoard() }
}

/// Paper sheet that keeps its brightness at night.
struct RoomPaper: ViewModifier {
    func body(content: Content) -> some View {
        content
            .background(PaperFill(tile: 300))
            .cssShadow(.rgba("000000", 0.4), x: 1, y: 3, blur: 6)
    }
}
extension View { func roomPaper() -> some View { modifier(RoomPaper()) } }

struct LiveRoomView<Drawer: View>: View {
    let canPlay: Bool
    var lockedNote: String?
    @ViewBuilder var drawer: () -> Drawer

    @ObservedObject private var audio = AudioPlayerManager.shared
    @ObservedObject private var tape = EpisodeTape.shared
    @ObservedObject private var shows = ShowsManager.shared
    @ObservedObject private var auth = AuthManager.shared
    @StateObject private var slots = SlotsManager()
    @StateObject private var skipModel = SkipModel()
    @State private var openShow: ShowItem?
    @State private var pickedDay: Int?
    @State private var sleeveOpen = false
    @State private var hintSeen = SleeveHint.seen

    private var np: NowPlayingInfo? { audio.nowPlaying }
    private var art: Image {
        if tape.ep != nil, let t = tape.thumb { return Image(uiImage: t) }   // the episode's thumbnail while it plays
        return audio.coverImage.map { Image(uiImage: $0) } ?? Image("room_cover")
    }

    private var readout: String {
        if let ep = tape.ep { return "Episode · \(ep.title)" }
        if let np, np.isLive, let s = np.showTitle ?? (np.streamer.isEmpty ? nil : np.streamer) { return "Live · \(s)" }
        return "Babson Radio · live"
    }

    private var autoPlay: Bool { (np?.title.isEmpty == false) && np?.isLive != true && np?.isShow != true }

    private var rigSkip: RigSkip {
        // while an episode plays, the Skip key goes back to live radio
        if tape.ep != nil { return RigSkip(label: "Live", enabled: true) { tape.backToLive() } }
        let guest = !auth.isSignedIn || auth.currentUser?.isGuest == true
        if guest { return RigSkip(label: "Skip", mine: false, enabled: true) { auth.goToSignIn() } }
        guard let sk = skipModel.skip, sk.eligible, autoPlay else { return RigSkip(label: "Skip", enabled: false) }
        let label = sk.votes >= sk.needed ? "Skipping" : sk.votes > 0 ? "Skip \(sk.votes)/\(sk.needed)" : "Skip"
        return RigSkip(label: label, mine: sk.mine, enabled: true) { Task { await skipModel.ask() } }
    }

    var body: some View {
        GeometryReader { geo in
            let inner = min(geo.size.width, 900) - 24 - 28
            RoomColumn(crown: false) {
                // 1. the hero shelf: sleeve, record player and receiver; the receiver stands right on the shelf (Ryan, Dec 23)
                RoomBay(top: 22, bottom: 0) {
                    VStack(spacing: 10) {
                        TapeCard()
                        if tape.ep != nil { EmptyView() }
                        else if let a = np?.announcement, !a.text.isEmpty { noteCard(a.text) }
                        else if let note = lockedNote { noteCard(note) }
                        HeroRig(width: inner, art: art, playing: tape.ep != nil ? tape.isPlaying : audio.isPlaying,
                                buffering: tape.ep != nil ? tape.loading : audio.isBuffering, canPlay: canPlay || tape.ep != nil,
                                readout: readout, onPlay: { if tape.ep != nil { tape.toggle() } else if canPlay { audio.toggle() } }, skip: rigSkip,
                                onSleeve: { sleeveOpen = true }, hint: !hintSeen, liftKey: np?.title ?? "")
                    }
                    .padding(.top, geo.safeAreaInsets.top)
                }
                // 2. the poster
                RoomBay {
                    RoomPoster()   // no drawer (Ryan, Dec 16): stars for the song sit on the poster
                }
                // 3. Up next and the wall calendar on one shelf: the clipboard sits right above the calendar, so picking a day
                //    visibly changes the list (Ryan, Dec 23)
                RoomBay {
                    VStack(spacing: 18) {
                        RoomClipboard(feed: slots.feed, loading: slots.isLoading, pickedDay: pickedDay)
                        RoomWallCalendar(feed: slots.feed, picked: $pickedDay)
                    }
                }
                // 4. featured shows
                FeaturedShelves(inner: inner, label: "Featured shows") { openShow = $0 }
                // 5. the plant and the leaning records
                // 5. the plant, the lamp (the light switch: tap for evening, double-tap for club lights) and the leaning records,
                //    all standing on the shelf
                RoomBay(height: 230, bottom: 0) {
                    HStack(alignment: .bottom, spacing: 0) {
                        BluePotPlant(height: 230 - 18)
                        Spacer(minLength: 8)
                        RoomLamp()
                        Spacer(minLength: 8)
                        LeaningRecords()
                    }
                    .frame(maxHeight: .infinity, alignment: .bottom)
                }
            }
            .ignoresSafeArea(edges: .top)
        }
        .background(VolumeHost().frame(width: 1, height: 1).allowsHitTesting(false), alignment: .topLeading)
        .task { await slots.loadFeed(); if shows.shows.isEmpty { await shows.load() } }
        .task(id: "\(np?.title ?? "")|\(auth.isSignedIn)|\(autoPlay)") {
            guard auth.isSignedIn, auth.currentUser?.isGuest != true, autoPlay else { skipModel.skip = nil; return }
            while !Task.isCancelled { await skipModel.load(); try? await Task.sleep(nanoseconds: 10_000_000_000) }
        }
        .sheet(item: $openShow) { s in NavigationStack { ShowDetailView(show: s) } }
        .fullScreenCover(isPresented: $sleeveOpen, onDismiss: { hintSeen = SleeveHint.seen }) {
            AlbumSleeveView(np: np, cover: audio.coverImage) { sleeveOpen = false }
                .presentationBackground(.clear)
        }
    }

    private func noteCard(_ text: String) -> some View {
        Text(text).font(BRFont.body(14, .semibold)).foregroundColor(Color(hex: "2B2720")).lineSpacing(1)
            .multilineTextAlignment(.leading)
            .padding(.horizontal, 12).padding(.vertical, 10)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(PaperFill(tile: 300))
            .cssShadow(.rgba("000000", 0.35), x: 1, y: 2, blur: 3)
            .rotationEffect(.degrees(-0.6))
    }

}

/// Sleeves lift 8 pt while pressed (the site lifts them on hover).
struct SleeveLiftStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label.offset(y: configuration.isPressed ? -8 : 0)
            .animation(.easeOut(duration: 0.2), value: configuration.isPressed)
    }
}

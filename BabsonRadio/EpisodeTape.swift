import SwiftUI
import AVFoundation
import WebKit
import Combine

// Episodes play on the Live page (Ryan, Dec 24), like the website's "tape" mode on the home page: pressing play on any episode
// goes back to Live, pauses the live stream and runs the episode there. Audio episodes (live-show archives, `audio` true) play
// through a short-lived link from /api/episodes/{id}/audio; YouTube episodes show their video on the hero shelf. Only an episode
// that really has a video ever shows one. "Back to live" ends it and picks the stream back up.

@MainActor
final class EpisodeTape: ObservableObject {
    static let shared = EpisodeTape()
    static let backSec = 15.0, forwardSec = 30.0

    @Published private(set) var ep: LibEpisode?
    @Published private(set) var loading = false
    @Published private(set) var isPlaying = false
    @Published private(set) var cur: Double = 0
    @Published private(set) var len: Double = 0
    @Published private(set) var error: String?
    /// The episode's thumbnail, shown on the hero sleeve while it plays.
    @Published private(set) var thumb: UIImage?
    /// Bumped on every play, so the app can switch to the Live tab and close any open sheet.
    @Published private(set) var openLive = 0

    private var player: AVPlayer?
    private var timeObs: Any?
    private var statusObs: NSKeyValueObservation?
    private var waitObs: NSKeyValueObservation?
    private var resumeLive = false

    var isVideo: Bool { ep.map { !$0.isAudio && !$0.youtubeID.isEmpty } ?? false }

    private struct AudioReply: Decodable { let url: String }

    func play(_ e: LibEpisode) {
        let live = AudioPlayerManager.shared
        if ep == nil { resumeLive = live.isPlaying }
        if live.isPlaying { live.stop() }
        teardown()
        ep = e; error = nil; cur = 0; len = e.duration; thumb = nil
        openLive += 1
        if let tu = URL(string: e.thumbnailURL), !e.thumbnailURL.isEmpty {
            Task {
                if let (d, _) = try? await URLSession.shared.data(from: tu), self.ep?.id == e.id { self.thumb = UIImage(data: d) }
            }
        }
        guard e.isAudio else { isPlaying = !e.youtubeID.isEmpty; if e.youtubeID.isEmpty { error = "This episode isn't available to play yet." }; return }
        loading = true
        Task {
            do {
                let r: AudioReply = try await BackendAPI.get("/api/episodes/\(e.id.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? e.id)/audio")
                guard self.ep?.id == e.id else { return }
                let full = r.url.hasPrefix("http") ? r.url : BackendConfig.baseURLString + r.url
                guard let u = URL(string: full) else { throw URLError(.badURL) }
                start(u)
            } catch {
                guard self.ep?.id == e.id else { return }
                loading = false
                self.error = "Couldn't load this episode. Check your connection and try again."
            }
        }
    }

    private func start(_ u: URL) {
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .default)
        try? AVAudioSession.sharedInstance().setActive(true)
        let item = AVPlayerItem(url: u)
        let p = AVPlayer(playerItem: item)
        player = p
        statusObs = item.observe(\.status) { [weak self] it, _ in
            Task { @MainActor in
                guard let self else { return }
                if it.status == .readyToPlay, it.duration.seconds.isFinite { self.len = it.duration.seconds }
                if it.status == .failed { self.loading = false; self.error = "Couldn't play this episode." }
            }
        }
        // the spinner shows whenever the player is waiting on the network
        waitObs = p.observe(\.timeControlStatus) { [weak self] pl, _ in
            Task { @MainActor in self?.loading = pl.timeControlStatus == .waitingToPlayAtSpecifiedRate }
        }
        timeObs = p.addPeriodicTimeObserver(forInterval: CMTime(seconds: 0.5, preferredTimescale: 600), queue: .main) { [weak self] t in
            Task { @MainActor in self?.cur = t.seconds }
        }
        p.play(); isPlaying = true
    }

    func toggle() {
        guard let player else { return }
        if isPlaying { player.pause() } else { player.play() }
        isPlaying.toggle()
    }
    func seek(_ t: Double) {
        let x = max(0, len > 0 ? min(t, len - 1) : t)
        player?.seek(to: CMTime(seconds: x, preferredTimescale: 600)); cur = x
    }
    func back() { seek(cur - Self.backSec) }
    func forward() { seek(cur + Self.forwardSec) }

    /// Ends the episode; the live stream comes back if it was playing before.
    func backToLive() {
        teardown(); ep = nil; error = nil; thumb = nil
        AudioPlayerManager.shared.play()   // "Back to live" means listen live now
        resumeLive = false
    }

    private func teardown() {
        if let timeObs { player?.removeTimeObserver(timeObs) }
        timeObs = nil; statusObs = nil; waitObs = nil
        player?.pause(); player = nil
        isPlaying = false; loading = false
    }
}

extension LibEpisode {
    /// An archived live show (audio only). Never shows a video.
    var isAudio: Bool { audio == true }
}

func tapeTime(_ sec: Double) -> String {
    let s = sec.isFinite && sec > 0 ? Int(sec) : 0
    let h = s / 3600, m = (s % 3600) / 60, r = s % 60
    return h > 0 ? String(format: "%d:%02d:%02d", h, m, r) : String(format: "%d:%02d", m, r)
}

/// The paper card on the Live hero shelf while an episode plays: the video (YouTube episodes only), title and show,
/// a seekable progress bar, Back 15, Play/Pause, Forward 30, and Back to live.
struct TapeCard: View {
    @ObservedObject var tape = EpisodeTape.shared
    var body: some View {
        if let ep = tape.ep {
            VStack(alignment: .leading, spacing: 10) {
                if tape.isVideo {
                    YouTubeBox(videoID: ep.youtubeID).aspectRatio(16.0 / 9.0, contentMode: .fit).frame(maxWidth: .infinity)
                }
                Text("Recorded show").font(BRFont.body(13, .bold)).foregroundColor(RInk.green)
                Text(ep.title).font(BRFont.display(22)).foregroundColor(RInk.ink).lineLimit(2)
                if !ep.showName.isEmpty { Text(ep.showName).font(BRFont.body(14, .regular)).foregroundColor(RInk.sub) }
                if let err = tape.error {
                    Text(err).font(BRFont.body(14, .regular)).foregroundColor(RInk.ink)
                } else if !tape.isVideo {
                    TapeBar(cur: tape.cur, len: tape.len) { tape.seek($0) }
                    HStack(spacing: 10) {
                        Button("Back \(Int(EpisodeTape.backSec))") { tape.back() }.buttonStyle(RoomSteelKeyStyle())
                        Button { tape.toggle() } label: {
                            HStack(spacing: 6) {
                                if tape.loading { ProgressView().controlSize(.small) }
                                else { Image(systemName: tape.isPlaying ? "pause.fill" : "play.fill") }
                                Text(tape.loading ? "Loading" : tape.isPlaying ? "Pause" : "Play")
                            }
                        }
                        .buttonStyle(RoomSteelKeyStyle(lit: true))
                        Button("Forward \(Int(EpisodeTape.forwardSec))") { tape.forward() }.buttonStyle(RoomSteelKeyStyle())
                    }
                    Text("\(tapeTime(tape.cur)) of \(tapeTime(tape.len))").font(BRFont.body(12, .regular)).foregroundColor(RInk.sub)
                }
                Button("Back to live") { tape.backToLive() }.buttonStyle(RoomSteelKeyStyle()).padding(.top, 2)
            }
            .padding(14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(PaperFill(tile: 300))
            .cssShadow(.rgba("000000", 0.35), x: 1, y: 2, blur: 3)
        }
    }
}

private struct TapeBar: View {
    let cur: Double, len: Double
    var onSeek: (Double) -> Void
    var body: some View {
        GeometryReader { g in
            let pct = len > 0 ? min(1, cur / len) : 0
            ZStack(alignment: .leading) {
                Capsule().fill(Color.rgba("1B1914", 0.15))
                Capsule().fill(RInk.green).frame(width: g.size.width * pct)
            }
            .contentShape(Rectangle())
            .gesture(DragGesture(minimumDistance: 0).onEnded { v in if len > 0 { onSeek(Double(v.location.x / g.size.width) * len) } })
        }
        .frame(height: 12)
        .accessibilityElement()
        .accessibilityLabel("Episode position")
        .accessibilityValue("\(tapeTime(cur)) of \(tapeTime(len))")
        .accessibilityAdjustableAction { d in
            switch d { case .increment: onSeek(cur + EpisodeTape.forwardSec); case .decrement: onSeek(cur - EpisodeTape.backSec); default: break }
        }
    }
}

/// While something loads from the network: a small green spinner and "Loading…" (or `loadingText`); once done, the text.
/// Font and color set on it apply to the text, like a plain Text (Ryan, Dec 24: show the app is still working on slow connections).
struct LoadingText: View {
    let done: Bool
    let text: String
    var loadingText = "Loading…"
    init(done: Bool, _ text: String, loading: String = "Loading…") { self.done = done; self.text = text; self.loadingText = loading }
    var body: some View {
        if done { Text(text) }
        else {
            HStack(spacing: 8) {
                ProgressView().controlSize(.small).tint(Color(hex: "0B6B47"))
                Text(loadingText)
            }
            .accessibilityElement(children: .combine)
        }
    }
}

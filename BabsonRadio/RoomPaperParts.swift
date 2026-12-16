import SwiftUI

// MARK: - Paper on the wall: the Now playing poster, the Up next clipboard and the wall calendar (spec §5, §6, §7)

// MARK: §5 poster

struct PosterLines {
    var label: String
    var title: String
    var artist: String
    var album: String
    var hasSong: Bool
    var onAir: Bool

    /// Same rules as the site's nowLines(): the song, or the show and its host.
    init(_ np: NowPlayingInfo?) {
        let hasSong = (np?.configured ?? false) && !(np?.title.isEmpty ?? true)
        let onAir = np?.onAir ?? false
        let musicShow = (np?.isLive ?? false) && np?.showOnly != true && !(np?.title.isEmpty ?? true) && np?.showTitle == nil
        let showName = np?.showTitle ?? np?.blockTitle ?? ""
        if !hasSong { artist = "Babson College internet radio" }
        else if musicShow { artist = np?.artist ?? "" }
        else if onAir, let st = np?.showTitle, !st.isEmpty, np?.showOnly != true { artist = st + ((np?.streamer.isEmpty ?? true) ? "" : " with \(np!.streamer)") }
        else { artist = (np?.artist.isEmpty ?? true) ? "Babson Radio" : np!.artist }
        let block: String = {
            guard !onAir, !showName.isEmpty else { return "" }
            return showName.range(of: #"\s|music$"#, options: [.regularExpression, .caseInsensitive]) != nil ? showName : "\(showName) music"
        }()
        label = onAir ? (showName.isEmpty ? "On air" : "On air: \(showName)") : block.isEmpty ? "Now playing" : "Now playing: \(block)"
        title = hasSong ? np!.title : "Babson Radio"
        album = hasSong && !(np?.album.isEmpty ?? true) && np?.showOnly != true ? "From \(np!.album)" : ""
        self.hasSong = hasSong
        self.onAir = onAir
    }
}

struct RoomPoster: View {
    @ObservedObject private var lights = RoomLighting.shared
    @ObservedObject private var audio = AudioPlayerManager.shared
    @ObservedObject private var extras = LiveExtrasModel.shared
    @ObservedObject private var auth = AuthManager.shared
    @Environment(\.openURL) private var openURL
    var note: String? = nil
    var onDrawer: (() -> Void)? = nil

    private var np: NowPlayingInfo? { audio.nowPlaying }

    var body: some View {
        let t = PosterLines(np)
        VStack(alignment: .leading, spacing: 0) {
            head(t)
            VStack(alignment: .leading, spacing: 0) {
                Text(t.artist).font(BRFont.body(21, .bold)).lineSpacing(0)
                if !t.album.isEmpty { Text(t.album).font(BRFont.body(15, .regular)).foregroundColor(RInk.sub).padding(.top, 2) }
                progress.padding(.top, 12)
                if t.hasSong && np?.showOnly != true && np?.isLive != true { links }
                if let n = np?.next, t.hasSong, !n.title.isEmpty {
                    Text("Next: \(n.title)\(n.artist.isEmpty ? "" : " · \(n.artist)")").font(BRFont.body(14, .regular)).foregroundColor(Color(hex: "2B2721"))
                        .lineLimit(1).padding(.top, 6)
                }
                if let note { Text(note).font(BRFont.body(14, .regular)).foregroundColor(Color(hex: "2B2721")).padding(.top, 6) }
                if AppConfigManager.shared.config.feature("reactions") {
                    if auth.isInvisible {
                        Text("Reactions are off in Invisible mode.").font(BRFont.body(14, .regular)).foregroundColor(Color(hex: "2B2721")).padding(.top, 6)
                    } else {
                        TearStrip(emojis: Array(extras.topEmojis.prefix(4))) { e in Task { await extras.react(e) } }.padding(.top, 14)
                    }
                }
                if !extras.message.isEmpty { Text(extras.message).font(BRFont.body(14, .regular)).foregroundColor(Color(hex: "2B2721")).padding(.top, 6) }
                // The host's pinned note (it lived in the drawer): a pencil-ruled box above the stars, like Android.
                if let hn = np?.note, !(hn.headline.isEmpty && hn.message.isEmpty) {
                    VStack(alignment: .leading, spacing: 2) {
                        if !hn.headline.isEmpty { Text(hn.headline).font(BRFont.body(15, .bold)) }
                        if !hn.message.isEmpty { Text(hn.message).font(BRFont.body(14, .regular)) }
                    }
                    .foregroundColor(RInk.ink)
                    .padding(.horizontal, 10).padding(.vertical, 8)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(RoundedRectangle(cornerRadius: 6).fill(Color.rgba("FFFFFF", 0.35)))
                    .overlay(RoundedRectangle(cornerRadius: 6).strokeBorder(Color.rgba("1B1914", 0.2), lineWidth: 1))
                    .padding(.top, 12)
                }
                // Ryan, Dec 16: no drawer, just stars for the song. Show ratings are the average of their songs (server side).
                if auth.isSignedIn, auth.currentUser?.isGuest != true, AppConfigManager.shared.config.feature("rateSong"),
                   let np, np.ratingsOn != false, !np.title.isEmpty, np.showOnly != true {
                    PosterStars(title: np.title, artist: np.artist).padding(.top, 12)
                }
            }
            .padding(.horizontal, 18).padding(.top, 12)
        }
        .padding(.bottom, 18)
        .foregroundColor(RInk.ink)
        .environment(\.colorScheme, .light)
        .background(PaperFill(tile: 400, base: Color(hex: "EFE8D4")))
        .overlay(folds.allowsHitTesting(false))
        .overlay(alignment: .topLeading) { Tack().padding(8) }
        .overlay(alignment: .topTrailing) { Tack().padding(8) }
        .modifier(ClubTint(index: 1, opacity: 0.45))   // site .room.club .poster: the poster takes the club tint
        .clipShape(RoundedRectangle(cornerRadius: 1))
        .cssShadow(.rgba("000000", 0.25), y: 1, blur: 1)
        .cssShadow(.rgba("000000", 0.2), x: 1, y: 2, blur: 4)
        .rotationEffect(.degrees(0.4))
        .accessibilityElement(children: .contain)
    }

    private func head(_ t: PosterLines) -> some View {
        let size: CGFloat = t.title.count <= 12 ? 46 : t.title.count <= 22 ? 36 : 28
        return VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text(t.label).lineLimit(1)
                Spacer(minLength: 8)
                if t.label.count <= 16 { Text("Babson Radio") }
            }
            .font(BRFont.body(14, .bold))
            .padding(.horizontal, 10)
            Text(t.title).font(BRFont.display(size)).lineLimit(3).lineSpacing(-size * 0.05)
        }
        .foregroundColor(Color(hex: "FFFAF0"))
        .padding(.horizontal, 18).padding(.top, 14).padding(.bottom, 12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background {
            ZStack {
                Color(hex: "124A31")
                Canvas { c, s in
                    var y: CGFloat = 3
                    while y < s.height { var x: CGFloat = 3; while x < s.width { c.fill(Path(ellipseIn: CGRect(x: x - 1.2, y: y - 1.2, width: 2.4, height: 2.4)), with: .color(.black)); x += 6 }; y += 6 }
                }
                .opacity(0.22)
            }
        }
    }

    private var progress: some View {
        TimelineView(.periodic(from: .now, by: 1)) { tl in
            let dur = np?.duration ?? 0
            let el = dur > 0 ? min(dur, (np?.elapsed ?? 0) + tl.date.timeIntervalSince(audio.nowPlayingFetchedAt)) : 0
            VStack(spacing: 3) {
                GeometryReader { g in
                    ZStack(alignment: .leading) {
                        Capsule().fill(Color(hex: "121210"))
                            .overlay(Capsule().stroke(Color.rgba("000000", 0.8), lineWidth: 1).blur(radius: 1).offset(y: 1).clipShape(Capsule()))
                        Capsule().fill(LinearGradient(colors: lights.clubOn ? [lights.led(0).mix(with: .white, by: 0.38), lights.led(0)] : [Color(hex: "69E3A0"), Color(hex: "23A86A")], startPoint: .top, endPoint: .bottom))
                            .shadow(color: lights.clubOn ? lights.led(0).opacity(0.7) : .clear, radius: 4)
                            .frame(width: dur > 0 ? g.size.width * el / dur : 0)
                    }
                }
                .frame(height: 7)
                .background(Capsule().fill(Color.rgba("FFFFFF", 0.5)).offset(y: 1))
                HStack { Text(mmss(el)); Spacer(); Text(mmss(dur)) }
                    .font(BRFont.body(12, .semibold)).foregroundColor(RInk.sub).monospacedDigit()
            }
            .opacity(dur > 0 ? 1 : 0)
            .accessibilityHidden(dur <= 0)
        }
    }

    private var links: some View {
        let q = [np?.title, np?.artist].compactMap { $0 }.joined(separator: " ").addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? ""
        return HStack(spacing: 12) {
            InkLink(title: "Apple Music") { if let u = URL(string: "https://music.apple.com/us/search?term=\(q)") { openURL(u) } }
            InkLink(title: "Spotify") { if let u = URL(string: "https://open.spotify.com/search/\(q)") { openURL(u) } }
        }
        .padding(.top, 2)
    }

    /// The poster's fold lines (it was folded in quarters).
    private var folds: some View {
        ZStack {
            LinearGradient(stops: [
                .init(color: .rgba("000000", 0.06), location: 0), .init(color: .clear, location: 0.06), .init(color: .clear, location: 0.48),
                .init(color: .rgba("000000", 0.05), location: 0.5), .init(color: .rgba("FFFFFF", 0.05), location: 0.515), .init(color: .clear, location: 0.54), .init(color: .clear, location: 1),
            ], startPoint: .top, endPoint: .bottom)
            LinearGradient(stops: [
                .init(color: .clear, location: 0), .init(color: .clear, location: 0.49), .init(color: .rgba("000000", 0.05), location: 0.5),
                .init(color: .rgba("FFFFFF", 0.06), location: 0.506), .init(color: .clear, location: 0.52), .init(color: .clear, location: 1),
            ], startPoint: .leading, endPoint: .trailing)
        }
    }

    private func mmss(_ s: Double) -> String { let t = max(0, Int(s)); return "\(t / 60):" + String(format: "%02d", t % 60) }
}

/// The tear-off reaction strip at the bottom of the poster: a tab tears off along its left perforation, then a fresh one slides in.
struct TearStrip: View {
    let emojis: [String]
    let react: (String) -> Void
    @State private var tears: [Int: Int] = [:]
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    private static let labels: [String: String] = ["🔥": "Fire", "❤️": "Love", "🦫": "Beaver", "🤘": "Rock", "👏": "Clap", "😂": "Funny", "🎉": "Party", "💯": "100"]

    var body: some View {
        HStack(spacing: 0) {
            ForEach(Array(emojis.enumerated()), id: \.offset) { i, e in
                Button {
                    UIImpactFeedbackGenerator(style: .light).impactOccurred()
                    react(e)
                    tears[i, default: 0] += 1
                } label: {
                    VStack(spacing: 2) {
                        Text(e).font(.system(size: 22))
                        Text(Self.labels[e] ?? "React").font(BRFont.body(14, .semibold)).foregroundColor(Color(hex: "2E2A25"))
                    }
                    .frame(maxWidth: .infinity, minHeight: 44)
                    .padding(.top, 8).padding(.bottom, 2)
                    .contentShape(Rectangle())
                    .keyframeAnimator(initialValue: TearKF(), trigger: tears[i, default: 0]) { v, k in
                        v.offset(y: k.y).rotationEffect(.degrees(k.r), anchor: .bottomLeading).opacity(k.o)
                    } keyframes: { _ in
                        // 0.6 s: rise 10 and turn -7° while fading (to 40%), hidden, then slide up 8 pt into place (66% to 100%)
                        KeyframeTrack(\.y) { LinearKeyframe(reduceMotion ? 0 : -10, duration: 0.24); LinearKeyframe(reduceMotion ? 0 : 8, duration: 0.01); LinearKeyframe(reduceMotion ? 0 : 8, duration: 0.146); LinearKeyframe(0, duration: 0.204) }
                        KeyframeTrack(\.r) { LinearKeyframe(reduceMotion ? 0 : -7, duration: 0.24); LinearKeyframe(0, duration: 0.01) }
                        KeyframeTrack(\.o) { LinearKeyframe(reduceMotion ? 0.4 : 0, duration: reduceMotion ? 0.01 : 0.24); LinearKeyframe(reduceMotion ? 1 : 0, duration: reduceMotion ? 0.14 : 0.156); LinearKeyframe(1, duration: 0.204) }
                    }
                }
                .buttonStyle(.plain)
                .accessibilityLabel("React \(Self.labels[e] ?? e)")
                if i < emojis.count - 1 { DashedLine(vertical: true).stroke(Color.rgba("1B1914", 0.35), style: StrokeStyle(lineWidth: 1, dash: [4, 3])).frame(width: 1) }
            }
        }
        .overlay(alignment: .top) { DashedLine(vertical: false).stroke(Color.rgba("1B1914", 0.45), style: StrokeStyle(lineWidth: 1, dash: [4, 3])).frame(height: 1) }
    }
}

struct TearKF { var y = 0.0; var r = 0.0; var o = 1.0 }

struct DashedLine: Shape {
    var vertical: Bool
    func path(in r: CGRect) -> Path {
        Path { p in
            if vertical { p.move(to: CGPoint(x: r.midX, y: r.minY)); p.addLine(to: CGPoint(x: r.midX, y: r.maxY)) }
            else { p.move(to: CGPoint(x: r.minX, y: r.midY)); p.addLine(to: CGPoint(x: r.maxX, y: r.midY)) }
        }
    }
}

// MARK: §6 clipboard

struct RoomClipboard: View {
    let feed: [ScheduleEntry]
    let loading: Bool
    /// The day picked on the calendar (day of this month), nil = today.
    let pickedDay: Int?
    @ObservedObject private var vote = VoteStore.shared
    @ObservedObject private var auth = AuthManager.shared
    @State private var busy = false
    @State private var msg = ""

    private var other: Bool { pickedDay != nil && pickedDay != Calendar.current.component(.day, from: Date()) }

    private var rows: [ScheduleEntry] {
        let now = Date(), cal = Calendar.current
        if other, let d = pickedDay {
            return feed.filter { cal.component(.day, from: $0.startAt) == d && cal.isDate($0.startAt, equalTo: now, toGranularity: .month) }
                .sorted { $0.startAt < $1.startAt }.prefix(6).map { $0 }
        }
        return feed.filter { $0.endAt > now && $0.startAt > now.addingTimeInterval(-60) && $0.startAt < now.addingTimeInterval(3 * 3600) }
            .sorted { $0.startAt < $1.startAt }.prefix(3).map { $0 }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .firstTextBaseline) {
                Text(heading).font(BRFont.display(24))
                Spacer()
                Button("Events") { TabRouter.shared.request = 1 }.font(BRFont.body(14, .semibold)).foregroundColor(RInk.link).frame(minHeight: 44)
            }
            if loading && feed.isEmpty { row(nil, "Loading…", last: true) }
            else if rows.isEmpty { row(("All day", RInk.link), "Music all day", last: true) }
            ForEach(Array(rows.enumerated()), id: \.element.id) { i, e in
                row((clock(e.startAt), e.source == "auto" ? RInk.link : RInk.live),
                    e.title + (e.source != "auto" && !e.hosts.isEmpty ? " with \(e.hosts[0])" : ""), last: i == rows.count - 1)
            }
            if !other { voteBlock }
            if !msg.isEmpty { Text(msg).font(BRFont.body(13, .regular)).foregroundColor(Color(hex: "8A1D14")).padding(.top, 4) }
        }
        .foregroundColor(RInk.ink)
        .environment(\.colorScheme, .light)
        .padding(.horizontal, 14).padding(.top, 24).padding(.bottom, 10)
        .background(PaperFill(tile: 300))
        .clipShape(RoundedRectangle(cornerRadius: 1))
        .cssShadow(.rgba("000000", 0.3), y: 1, blur: 2)
        .padding(.horizontal, 12).padding(.top, 42).padding(.bottom, 12)
        .background(board)
        .overlay(alignment: .top) { clip }
        .task { if vote.current == nil { await vote.refresh() } }
    }

    private var heading: String {
        guard other, let d = pickedDay else { return "Up next" }
        let c = Calendar.current
        var comps = c.dateComponents([.year, .month], from: Date()); comps.day = d
        return (c.date(from: comps) ?? Date()).formatted(.dateTime.weekday(.abbreviated).month(.abbreviated).day())
    }

    private func row(_ time: (String, Color)?, _ text: String, last: Bool) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 6) {
            Text(time?.0 ?? "").font(BRFont.body(15, .bold)).foregroundColor(time?.1 ?? RInk.ink).frame(width: 66, alignment: .leading)
            Text(text).font(BRFont.body(15, .regular)).frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(.vertical, 6).padding(.horizontal, 1)
        .overlay(alignment: .bottom) { if !last { Rectangle().fill(Color.rgba("1B1914", 0.18)).frame(height: 1) } }
    }

    @ViewBuilder private var voteBlock: some View {
        if !auth.isSignedIn {
            HStack(spacing: 4) {
                InkLink(title: "Sign in") { auth.goToSignIn() }
                Text("to pick the next hour of music.").font(BRFont.body(14, .semibold))
            }
            .padding(.top, 8)
        } else if let v = vote.current {
            Text("Pick the \(clock(Date(timeIntervalSince1970: v.blockStart / 1000))) music").font(BRFont.body(14, .bold)).padding(.top, 6)
            ForEach(v.options) { o in
                Button { cast(o.label, v) } label: {
                    HStack(spacing: 10) {
                        PaperCheck(on: v.myVote == o.label)
                        Text(o.label).font(BRFont.body(15, .regular)).frame(maxWidth: .infinity, alignment: .leading)
                        Text("\(o.count) \(o.count == 1 ? "vote" : "votes")").font(BRFont.body(13, .regular)).foregroundColor(RInk.sub2)
                    }
                    .frame(minHeight: 44).contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .disabled(busy || v.canVote == false)
                .accessibilityAddTraits(v.myVote == o.label ? .isSelected : [])
            }
            if let u = v.upNext { Text("\(u.label) won \(clock(Date(timeIntervalSince1970: u.blockStart / 1000))).").font(BRFont.body(13, .regular)).foregroundColor(RInk.sub).padding(.top, 4) }
            if v.canVote == false { Text("Voting opens once a Babson student sponsors you.").font(BRFont.body(13, .regular)).foregroundColor(RInk.sub).padding(.top, 4) }
        }
    }

    private func cast(_ label: String, _ v: VoteState) {
        UISelectionFeedbackGenerator().selectionChanged()
        busy = true; msg = ""
        Task {
            defer { busy = false }
            do { vote.set(try await BackendAPI.post("/api/vote", ["genre": label])) }
            catch { msg = (error as? BackendError)?.message ?? "Try again." }
        }
    }

    private var board: some View {
        ZStack {
            Color(hex: "7D5C3C")
            TexFill(tex: .concrete, tile: 260).blendMode(.multiply)
            LinearGradient(colors: [.rgba("FFFFFF", 0.08), .rgba("000000", 0.14)], startPoint: .topLeading, endPoint: .bottomTrailing)
        }
        .insetEdges(top: .rgba("FFDCB4", 0.2), left: .rgba("FFDCB4", 0.2), radius: 9)
        .insetRing(.rgba("000000", 0.4), radius: 9)
        .clipShape(RoundedRectangle(cornerRadius: 9))
        .cssShadow(.rgba("000000", 0.4), x: 1, y: 2, blur: 3)
    }

    private var clip: some View {
        ZStack(alignment: .top) {
            UnevenRoundedRectangle(topLeadingRadius: 10, topTrailingRadius: 10)
                .stroke(Color(hex: "9EA1A5"), lineWidth: 4)
                .frame(width: 30, height: 15)
                .clipShape(Rectangle().offset(y: -2))
                .offset(y: -9)
            UnevenRoundedRectangle(topLeadingRadius: 6, bottomLeadingRadius: 3, bottomTrailingRadius: 3, topTrailingRadius: 6)
                .fill(LinearGradient(stops: [.init(color: Color(hex: "B9BCBF"), location: 0), .init(color: Color(hex: "6E7175"), location: 0.45), .init(color: Color(hex: "9A9DA1"), location: 0.6), .init(color: Color(hex: "55585C"), location: 1)], startPoint: .top, endPoint: .bottom))
                .insetEdges(top: .rgba("FFFFFF", 0.5), radius: 6)
                .frame(width: 118, height: 38)
                .cssShadow(.rgba("000000", 0.45), y: 3, blur: 4)
        }
        .padding(.top, 8)
        .accessibilityHidden(true)
    }

    private func clock(_ d: Date) -> String { d.formatted(date: .omitted, time: .shortened) }
}

// MARK: §7 wall calendar

struct RoomWallCalendar: View {
    let feed: [ScheduleEntry]
    @Binding var picked: Int?

    var body: some View {
        let cal = Calendar.current, now = Date()
        let monthStart = cal.date(from: cal.dateComponents([.year, .month], from: now)) ?? now
        let days = cal.range(of: .day, in: .month, for: monthStart)?.count ?? 30
        let first = cal.component(.weekday, from: monthStart) - 1   // Sunday first, like the site
        let prevDays = cal.range(of: .day, in: .month, for: cal.date(byAdding: .month, value: -1, to: monthStart) ?? now)?.count ?? 30
        let today = cal.component(.day, from: now)
        let sel = picked ?? today
        var live: [Int: [ScheduleEntry]] = [:]
        for e in feed where e.source != "auto" && cal.isDate(e.startAt, equalTo: now, toGranularity: .month) {
            live[cal.component(.day, from: e.startAt), default: []].append(e)
        }
        var cells: [(Int, Bool)] = []
        for i in stride(from: first - 1, through: 0, by: -1) { cells.append((prevDays - i, true)) }
        for n in 1...days { cells.append((n, false)) }
        var n = 1; while cells.count % 7 != 0 { cells.append((n, true)); n += 1 }
        let dows = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
        var comps = cal.dateComponents([.year, .month], from: now); comps.day = sel
        let selDate = cal.date(from: comps) ?? now
        let list = (live[sel] ?? []).sorted { $0.startAt < $1.startAt }
        let note = "\(selDate.formatted(.dateTime.month(.abbreviated).day())) (\(dows[cal.component(.weekday, from: selDate) - 1])): " +
            (list.isEmpty ? "Music all day." : list.map { "\($0.title), \($0.startAt.formatted(date: .omitted, time: .shortened))" }.joined(separator: "; ") + ". Music the rest of the day.")

        return VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .firstTextBaseline) {
                Text(now.formatted(.dateTime.month(.wide))).font(BRFont.display(24)).foregroundColor(RInk.link)
                Spacer()
                Text(now.formatted(.dateTime.year())).font(BRFont.body(15, .semibold)).foregroundColor(RInk.sub)
            }
            .padding(.bottom, 6)
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 0), count: 7), spacing: 0) {
                ForEach(dows, id: \.self) { d in
                    Text(d).font(BRFont.body(12, .semibold)).foregroundColor(Color(hex: "3F3B34"))
                        .frame(maxWidth: .infinity, minHeight: 20, alignment: .topLeading).padding(.horizontal, 4)
                        .overlay(alignment: .bottom) { Rectangle().fill(Color.rgba("1B1914", 0.45)).frame(height: 1) }
                }
                ForEach(Array(cells.enumerated()), id: \.offset) { _, c in
                    let (d, mute) = c
                    Button {
                        guard !mute else { return }
                        UISelectionFeedbackGenerator().selectionChanged()
                        picked = d == today ? nil : d
                    } label: {
                        Text("\(d)").font(BRFont.body(13, live[d] != nil && !mute ? .bold : .semibold))
                            .foregroundColor(mute ? Color(hex: "6D6553") : live[d] != nil ? RInk.green : RInk.ink)
                            .padding(.horizontal, 4).padding(.vertical, 3)
                            .frame(maxWidth: .infinity, minHeight: 28, alignment: .topLeading)
                            .background(!mute && d == sel ? Color.rgba("17573A", 0.12) : .clear)
                            .overlay(alignment: .topLeading) {
                                if !mute && live[d] != nil {
                                    Ellipse().stroke(Color(hex: "C22F22"), lineWidth: 2).frame(width: 30, height: 26)
                                        .rotationEffect(.degrees(-8)).opacity(0.85).offset(x: -2, y: -2)
                                }
                            }
                            .overlay(alignment: .trailing) { Rectangle().fill(Color.rgba("1B1914", 0.2)).frame(width: 1) }
                            .overlay(alignment: .bottom) { Rectangle().fill(Color.rgba("1B1914", 0.2)).frame(height: 1) }
                            .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .disabled(mute)
                    .accessibilityLabel("\(now.formatted(.dateTime.month(.wide))) \(d)\(live[d] != nil ? ": a live show" : "")")
                }
            }
            .overlay(alignment: .top) { Rectangle().fill(RInk.ink).frame(height: 2) }
            Text(note).font(BRFont.body(13, .semibold)).foregroundColor(Color(hex: "3D3A32")).padding(.top, 7)
        }
        .foregroundColor(RInk.ink)
        .environment(\.colorScheme, .light)
        .padding(.horizontal, 16).padding(.top, 20).padding(.bottom, 12)
        .background(PaperFill(tile: 360, base: Color(hex: "F6F1E4")))
        .overlay(alignment: .top) { rings.padding(.horizontal, 20).offset(y: -6) }
        .cssShadow(.rgba("000000", 0.25), y: 1, blur: 1)
        .cssShadow(.rgba("000000", 0.25), x: 1, y: 2, blur: 4)
        .overlay(alignment: .top) { Circle().fill(RadialGradient(colors: [Color(hex: "F0F1F2"), Color(hex: "6A6D71")], center: UnitPoint(x: 0.35, y: 0.3), startRadius: 0, endRadius: 6)).frame(width: 8, height: 8).cssShadow(.rgba("000000", 0.5), x: 1, y: 2, blur: 2).offset(y: -22) }
        .rotationEffect(.degrees(-0.5))
        .frame(maxWidth: 420)
    }

    /// Spiral binding: wire loops every 14 pt and the punched holes under them.
    private var rings: some View {
        Canvas { c, s in
            var x: CGFloat = 0
            while x + 8 <= s.width {
                c.fill(Path(CGRect(x: x + 4, y: 0, width: 2, height: 12)), with: .color(Color(hex: "C9CCD0")))
                c.fill(Path(CGRect(x: x + 6, y: 0, width: 2, height: 12)), with: .color(Color(hex: "6C6F73")))
                c.fill(Path(ellipseIn: CGRect(x: x + 7 - 2.5, y: 13 - 2.5, width: 5, height: 5)), with: .color(Color(hex: "2A2A28")))
                x += 14
            }
        }
        .frame(height: 16)
        .accessibilityHidden(true)
    }
}


/// Five stars on the poster for the song that is playing (site: the poster's rating row). Tap a star to rate; tap the same one again
/// to keep it. Loads your earlier rating whenever the song changes.
struct PosterStars: View {
    let title: String
    let artist: String
    @ObservedObject private var extras = LiveExtrasModel.shared
    var body: some View {
        HStack(spacing: 10) {
            Text("Rate this song").font(BRFont.body(15, .semibold)).foregroundColor(RInk.ink)
            HStack(spacing: 2) {
                ForEach(1...5, id: \.self) { n in
                    Button {
                        UISelectionFeedbackGenerator().selectionChanged()
                        Task { await extras.rateSong(n, title: title, artist: artist) }
                    } label: {
                        Image(systemName: n <= extras.songStars ? "star.fill" : "star")
                            .font(.system(size: 22, weight: .semibold))
                            .foregroundColor(n <= extras.songStars ? Color(hex: "C9A227") : Color.rgba("1B1914", 0.35))
                            .frame(width: 34, height: 44)
                    }
                    .buttonStyle(.plain)
                }
            }
        }
        .task(id: title + "|" + artist) { await extras.loadSongStars(title: title, artist: artist) }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Rate this song")
        .accessibilityValue(extras.songStars == 0 ? "Not rated" : "\(extras.songStars) of 5 stars")
        .accessibilityAdjustableAction { d in
            let n = d == .increment ? min(5, extras.songStars + 1) : max(1, extras.songStars - 1)
            Task { await extras.rateSong(n, title: title, artist: artist) }
        }
    }
}

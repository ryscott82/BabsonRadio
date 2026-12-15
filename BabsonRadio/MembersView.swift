import SwiftUI

// MARK: - Members tab
// Top to bottom: Next up for me, Host a show, Studio, Standing, Training, Club events, Info (and E-board tools for E-board and Admin).
// Everyone can read it. Signed-out people and guests see Club events and Info, plus a sign-in prompt.
// Loads when the tab opens and on pull to refresh. Nothing polls.

struct MembersView: View {
    @ObservedObject private var auth = AuthManager.shared
    @ObservedObject private var store = MembersStore.shared
    @StateObject private var slots = SlotsManager()
    @Environment(\.colorScheme) private var scheme
    @State private var confirmCancel: StudioBooking?
    @State private var busyCancel = false

    // The booth PC's colors (desk-native-spec.md). They follow the light/dark of where they are drawn: the monitor's screen
    // is light steel by day and dark at night, and the paper sheets on the wall always read as day.
    private var text: Color { DeskInk.text }
    private var sub: Color { DeskInk.sub }
    private var accent: Color { DeskInk.accent }
    @Environment(\.horizontalSizeClass) private var hSize
    private var isGuest: Bool { auth.currentUser?.isGuest == true }
    private var member: Bool { auth.isSignedIn && !isGuest }

    @State private var segment = 0
    @ObservedObject private var audio = AudioPlayerManager.shared
    @ObservedObject private var hostStore = ProfileStore.shared

    var body: some View {
        NavigationStack {
            ScrollViewReader { proxy in
                RoomPage {
                    // Everything on this tab is drawn dark (a monitor and dark cards on the green wall).
                    // The booth PC on its shelf, then papers pinned on the wall under it (the site's .dk.dkcol and .dk.dkwall).
                    if let e = store.error { RoomSheet { Text(e).font(BRFont.body(16, .bold)).foregroundColor(DeskInk.err) } }
                    if !member { RoomSheet { signInPrompt } }
                    if member {
                        monitor(proxy)
                        if hSize == .regular { passBay }   // the studio pass is for tablets; phones leave it out
                    }
                    if AppConfigManager.shared.config.membersSectionVisible("events") { RoomSheet { clubEvents } }
                    RoomSheet { info }
                    if member && store.access?.isEBoard == true { RoomSheet { eboard } }
                }
                .refreshable { await reload() }
            }
            .navigationTitle("")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .topBarLeading) { Text("Members").font(BRFont.display(24)).foregroundColor(scheme == .dark ? .brDkText : .brLtText) } }
            .profileButton()
        }
        .task(id: auth.currentUser?.id) { await reload() }
        .confirmationDialog("Cancel this booking?", isPresented: Binding(get: { confirmCancel != nil }, set: { if !$0 { confirmCancel = nil } }), titleVisibility: .visible) {
            Button("Cancel booking", role: .destructive) { if let b = confirmCancel { Task { await cancel(b) } } }
            Button("Keep it", role: .cancel) {}
        } message: {
            if let b = confirmCancel {
                Text(StudioBlocks.canCancelFree(b.startAt, now: Date(), cancelHours: 2) ? "You can cancel until 2 hours before." : "Less than 2 hours away. You can still cancel, and the E-board may be told.")
            }
        }
    }


    // MARK: the booth-PC monitor (mockup E1)

    private var cfg: AppConfigData { AppConfigManager.shared.config }

    @ViewBuilder private func monitor(_ proxy: ScrollViewProxy) -> some View {
        let names = ["Bookings", "Shows", UIScreen.main.bounds.width < 480 ? "Account" : "Training"]
        RoomBay {
            VStack(spacing: 0) {
                // the screen
                VStack(spacing: 0) {
                    DeskAppBar(onAir: audio.nowPlaying?.onAir ?? false, playing: audio.isPlaying)
                    VStack(alignment: .leading, spacing: 10) {
                        DeskSegments(names: names, selected: $segment)
                        switch segment {
                        case 0:
                            DeskWell { nextUp }
                            if cfg.feature("studioBooking") && cfg.membersSectionVisible("book") { DeskWell { studio(proxy) } }
                        case 1:
                            DeskWell {
                                if cfg.feature("slotRequests") && cfg.membersSectionVisible("slots") { HostShowCard(compact: false) }
                                else { Text("Show requests are off for now.").font(BRFont.body(14, .regular)).foregroundColor(sub) }
                            }
                        default:
                            DeskWell { standing }
                            if cfg.membersSectionVisible("training") { DeskWell { training } }
                        }
                    }
                    .padding(10)
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                .background(DeskScreenFill())
                .clipShape(RoundedRectangle(cornerRadius: 3))
                .insetRing(.black, radius: 3)
                // the bezel: logo and power light under the screen
                ZStack {
                    Text("Babson Radio").font(BRFont.body(14, .bold)).foregroundColor(Color(hex: "9A9DA1"))
                    HStack { Spacer(); Circle().fill(Color(hex: "4DFF9E")).frame(width: 6, height: 6).shadow(color: Color(hex: "4DFF9E"), radius: 3).padding(.trailing, 12) }
                }
                .frame(height: 30)
            }
            .padding(.horizontal, 10).padding(.top, 10)
            .background(
                RoundedRectangle(cornerRadius: 14)
                    .fill(LinearGradient(stops: [.init(color: Color(hex: "3A3C40"), location: 0), .init(color: Color(hex: "16171A"), location: 0.6)], startPoint: UnitPoint(x: 0.33, y: 0), endPoint: UnitPoint(x: 0.67, y: 1)))
                    .insetEdges(top: Color.rgba("FFFFFF", 0.18), radius: 14)
                    .overlay(RoundedRectangle(cornerRadius: 14).strokeBorder(Color(hex: "050506"), lineWidth: 1))
            )
            .cssShadow(.rgba("000000", 0.5), x: 10, y: 18, blur: 30)
        }
    }

    /// The printed studio pass on its lanyard.
    private var passBay: some View {
        let name = auth.currentUser?.displayName ?? ""
        let initials = name.split(separator: " ").prefix(2).compactMap { $0.first }.map(String.init).joined().uppercased()
        let role = store.access?.isEBoard == true ? "E-board" : (hostStore.hosting ? "Host" : "Member")
        return VStack(spacing: 0) {
            VStack(spacing: 0) {
                HStack(spacing: 8) {
                    Image("LaunchLogo").resizable().scaledToFit().frame(width: 28, height: 28).background(Color.white).clipShape(RoundedRectangle(cornerRadius: 6))
                    VStack(alignment: .leading, spacing: 0) {
                        Text("Babson Radio").font(BRFont.body(12, .regular))
                        Text("Studio pass").font(BRFont.display(20))
                    }
                    Spacer()
                }
                .foregroundColor(.white).padding(12).background(Color(hex: "0F5A3C"))
                HStack(alignment: .top, spacing: 12) {
                    Text(initials.isEmpty ? "BR" : initials).font(BRFont.display(28)).foregroundColor(.white)
                        .frame(width: 64, height: 64).background(RoundedRectangle(cornerRadius: 6).fill(Color(hex: "4A97D4")))
                    VStack(alignment: .leading, spacing: 2) {
                        Text(name.isEmpty ? "Babson Radio" : name).font(BRFont.display(22)).foregroundColor(RoomInk.ink)
                        Text(role).font(BRFont.body(13, .regular)).foregroundColor(RoomInk.sub)
                        if store.studioBadge {
                            Text("Trained").font(BRFont.body(12, .bold)).foregroundColor(RoomInk.green)
                                .padding(.horizontal, 8).padding(.vertical, 2)
                                .overlay(RoundedRectangle(cornerRadius: 3).stroke(RoomInk.green, lineWidth: 1.5)).padding(.top, 6)
                        }
                    }
                    Spacer()
                }
                .padding(12).frame(maxWidth: .infinity, alignment: .leading)
                .background(Color(hex: "F4EFE4"))
            }
            .frame(width: 250)
            .clipShape(RoundedRectangle(cornerRadius: 8))
            .shadow(color: .black.opacity(0.4), radius: 6, x: 0, y: 5)
            .rotationEffect(.degrees(-3))
            .padding(.vertical, 30)
            .frame(maxWidth: .infinity)
            .background(RoomWall())
            RoomShelf()
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel("Studio pass for \(name), \(role)")
    }

    private func reload() async {
        await store.load(signedIn: auth.isSignedIn, guest: isGuest)
        if member { await slots.loadMine() }
    }

    // MARK: sign in

    private var signInPrompt: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(isGuest ? "The rest of Members is for Babson, Olin and Wellesley students." : "Sign in with your school email to book the studio, host a show and see your standing.")
                .font(BRFont.body(16, .regular)).foregroundColor(sub)
            if !isGuest {
                Button { auth.goToSignIn() } label: { Text("Sign in").font(BRFont.display(16)).frame(maxWidth: .infinity).padding(.vertical, 14) }
                    .buttonStyle(HWKeyStyle(corner: 12, lit: false, height: nil))
            }
        }
    }

    // MARK: Next up for me

    private var nextUp: some View {
        let lines = nextUpLines
        return VStack(alignment: .leading, spacing: 10) {
            BRSectionHeader(title: "Next up for me")
            if lines.isEmpty {
                Text(store.loaded ? "Nothing coming up. Host a show or book the studio below." : "Loading…").font(BRFont.body(16, .regular)).foregroundColor(sub)
            }
            ForEach(lines, id: \.self) { Text($0).font(BRFont.body(16, .regular)).foregroundColor(text) }
        }
    }

    private var nextUpLines: [String] {
        var out: [String] = []
        if let b = store.bookings?.upcoming.first { out.append("Studio: \(StationTime.range(b.startAt, b.endAt))") }
        if let r = slots.myRequests.filter({ ($0.status == "approved" || $0.status == "pending") && $0.endAt > Date() }).min(by: { $0.startAt < $1.startAt }) {
            out.append("Show: \(r.title), \(StationTime.when(r.startAt))\(r.status == "pending" ? " (waiting for approval)" : "")")
        }
        if let s = store.sessions.first(where: { $0.me.rsvp }) { out.append("Training: \(s.title), \(StationTime.when(s.startsAt))") }
        if let t = store.access?.training {
            let soon = Date().addingTimeInterval(30 * 86_400)
            // One training gives both badges, so they show as one line.
            if t.studioExpired || t.radioExpired { out.append("Your training has ended. Retake it on babsonradio.com/training.") }
            else if let d = [t.studioExpiresAt, t.radioExpiresAt].compactMap({ $0 }).min(), d < soon { out.append("Your training ends \(StationTime.day(d)). Retake it before then.") }
        }
        return out
    }

    // MARK: Studio

    @ViewBuilder private func studio(_ proxy: ScrollViewProxy) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            BRSectionHeader(title: "Studio")
            Text(MembersText.walkIn).font(BRFont.body(16, .regular)).foregroundColor(sub)

            if store.studioBadge {
                if let b = store.bookings {
                    Text(StudioBlocks.holdLine(held: b.held, max: b.maxHolds)).font(BRFont.body(16, .semibold)).foregroundColor(b.held >= b.maxHolds ? .brRed : text)
                    ForEach(b.upcoming) { bk in bookingRow(bk) }
                }
                if let s = store.standing, s.level >= 3 {
                    Text(s.bannedLine).font(BRFont.body(16, .regular)).foregroundColor(.brRed)
                } else {
                    NavigationLink { StudioBookView(standing: store.standing) } label: { rowLabel("Book the studio", systemImage: "calendar.badge.plus") }
                        .buttonStyle(.plain)
                }

                if !store.recordings.isEmpty {
                    Text("My recordings").font(BRFont.body(16, .semibold)).foregroundColor(text).padding(.top, 6)
                    ForEach(store.recordings) { r in recordingRow(r) }
                }
            } else {
                Text("Booking the studio needs the training.").font(BRFont.body(16, .regular)).foregroundColor(sub)
                Button { withAnimation { segment = 2 } } label: {
                    Text("Get trained").font(BRFont.display(16)).frame(maxWidth: .infinity).padding(.vertical, 14)
                }
                .buttonStyle(HWKeyStyle(corner: 12, lit: false, height: nil))
            }
        }
    }

    private func bookingRow(_ b: StudioBooking) -> some View {
        let guestLine = b.justMe ? "Just me" : (b.guests.isEmpty ? "" : b.guests.map(\.name).joined(separator: ", "))
        return VStack(alignment: .leading, spacing: 6) {
            Text(StationTime.range(b.startAt, b.endAt)).font(BRFont.body(16, .semibold)).foregroundColor(text)
            if !guestLine.isEmpty { Text(guestLine).font(BRFont.body(14, .regular)).foregroundColor(sub) }
            if b.quiet { Text(MembersText.quiet).font(BRFont.body(14, .regular)).foregroundColor(.brAccent) }
            Text(StudioBlocks.canCancelFree(b.startAt, now: Date(), cancelHours: 2) ? "You can cancel until 2 hours before." : "Less than 2 hours away. You can still cancel, and the E-board may be told.")
                .font(BRFont.body(14, .regular)).foregroundColor(sub)
            Button("Cancel booking", role: .destructive) { confirmCancel = b }.font(BRFont.body(16, .regular)).frame(minHeight: 44)
        }
        .padding(14).frame(maxWidth: .infinity, alignment: .leading).brCard()
    }

    private func recordingRow(_ r: RecordingRow) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(r.title.isEmpty ? "Recording" : r.title).font(BRFont.body(16, .semibold)).foregroundColor(text)
            Text("\(mmss(r.durationSec)) · \(recordingWord(r))").font(BRFont.body(14, .regular)).foregroundColor(sub)
            HStack(spacing: 16) {
                if r.requestId.isEmpty && (r.status == "uploaded" || r.status == "attached") {
                    NavigationLink { HostShowView(preType: "prerecorded", preRecording: r.id) } label: {
                        Text("Schedule this to air").font(BRFont.body(16, .semibold)).foregroundColor(accent).frame(minHeight: 44)
                    }
                }
                Button("Delete", role: .destructive) { Task { await store.deleteRecording(r) } }.font(BRFont.body(16, .regular)).frame(minHeight: 44)
            }
        }
        .padding(14).frame(maxWidth: .infinity, alignment: .leading).brCard()
    }

    private func mmss(_ sec: Int) -> String { String(format: "%d:%02d", sec / 60, sec % 60) }
    private func recordingWord(_ r: RecordingRow) -> String {
        switch r.status {
        case "recording": return "recording"
        case "uploading": return "uploading"
        case "attached": return r.scheduled ? "scheduled to air" : "attached to a show"
        case "aired": return "aired"
        default: return "ready"
        }
    }

    private func cancel(_ b: StudioBooking) async {
        confirmCancel = nil
        do {
            let _: EmptyResponse = try await BackendAPI.post("/api/studio/cancel", ["id": b.id])
            await store.loadBookings()
        } catch { store.error = (error as? BackendError)?.message ?? error.localizedDescription }
    }

    // MARK: Standing

    @ViewBuilder private var standing: some View {
        VStack(alignment: .leading, spacing: 10) {
            BRSectionHeader(title: "Standing")
            if let s = store.standing {
                Text(s.label).font(BRFont.body(20, .semibold)).foregroundColor(s.level >= 2 ? .brRed : text)
                if s.strikes.isEmpty {
                    Text("No missed shows or bookings. Keep it up.").font(BRFont.body(16, .regular)).foregroundColor(sub)
                } else {
                    ForEach(s.strikes) { l in Text("\(l.date): \(l.reason)").font(BRFont.body(16, .regular)).foregroundColor(text) }
                }
                Text("A missed show or booking gets a mistake, then a warning, then a ban from hosting and booking until the semester ends. The E-board can excuse a mistake. Mistakes clear at the end of the semester.")
                    .font(BRFont.body(14, .regular)).foregroundColor(sub)
            } else {
                Text(store.loaded ? "Good standing" : "Loading…").font(BRFont.body(16, .regular)).foregroundColor(sub)
            }
        }
    }

    // MARK: Training

    @ViewBuilder private var training: some View {
        VStack(alignment: .leading, spacing: 10) {
            BRSectionHeader(title: "Training")
            let staff = store.access?.isEBoard == true
            let has = staff || (store.access?.studioTrained == true && store.access?.radioTrained == true)
            let expired = !staff && (store.access?.training?.studioExpired == true || store.access?.training?.radioExpired == true)
            let ends = staff ? nil : [store.access?.training?.studioExpiresAt, store.access?.training?.radioExpiresAt].compactMap { $0 }.min()
            badgeLine("Training", has: has, ends: ends, expired: expired)

            if !has || expired {
                Text("One training covers the studio, the radio and going live: a 6-minute video, a short quiz and the agreement.").font(BRFont.body(16, .regular)).foregroundColor(sub)
                Link(destination: BabsonLinks.training) {
                    Text(expired ? "Retake the training" : "Take the training").font(BRFont.display(16)).frame(maxWidth: .infinity).padding(.vertical, 14)
                }
                .buttonStyle(HWKeyStyle(corner: 12, lit: false, height: nil))
                Button { Task { await reload() } } label: { Text("I finished it, check again").font(BRFont.body(16, .semibold)).foregroundColor(accent).frame(minHeight: 44) }
            }
        }
    }

    private func badgeLine(_ name: String, has: Bool, ends: Date?, expired: Bool) -> some View {
        let state = expired ? "ended, retake it" : (has ? (ends.map { "done, good until \(StationTime.day($0))" } ?? "done") : "not yet")
        return Text("\(name): \(state)").font(BRFont.body(16, .regular)).foregroundColor(has && !expired ? text : sub)
    }

    // MARK: Club events

    @ViewBuilder private var clubEvents: some View {
        VStack(alignment: .leading, spacing: 10) {
            BRSectionHeader(title: "Club events")
            if store.events.isEmpty {
                Text(store.loaded ? "No club events are planned yet." : "Loading…").font(BRFont.body(16, .regular)).foregroundColor(sub)
            }
            ForEach(store.events) { e in
                VStack(alignment: .leading, spacing: 4) {
                    Text(e.title).font(BRFont.body(16, .semibold)).foregroundColor(text)
                    Text("\(StationTime.range(e.startAt, e.endAt))\(e.place.isEmpty ? "" : " · \(e.place)")").font(BRFont.body(14, .regular)).foregroundColor(sub)
                    if !e.details.isEmpty { Text(e.details).font(BRFont.body(14, .regular)).foregroundColor(sub) }
                }
                .padding(14).frame(maxWidth: .infinity, alignment: .leading).brCard()
            }
        }
    }

    // MARK: Info

    private var info: some View {
        VStack(alignment: .leading, spacing: 8) {
            BRSectionHeader(title: "Info")
            ForEach([MembersText.infoRules, MembersText.infoClean, MembersText.infoQuiet, MembersText.infoContacts], id: \.self) {
                Text($0).font(BRFont.body(16, .regular)).foregroundColor(text)
            }
        }
    }

    // MARK: E-board

    private var eboard: some View {
        VStack(alignment: .leading, spacing: 10) {
            BRSectionHeader(title: "E-board")
            NavigationLink { StrikesView() } label: { rowLabel("Strikes", systemImage: "exclamationmark.triangle") }.buttonStyle(.plain)
            NavigationLink { StudioListView() } label: { rowLabel("Studio and guest list", systemImage: "list.bullet.rectangle") }.buttonStyle(.plain)
        }
    }

    private func rowLabel(_ title: String, systemImage: String) -> some View {
        HStack(spacing: 14) {
            Image(systemName: systemImage).font(.system(size: 18)).foregroundColor(accent).frame(width: 28)
            Text(title).font(BRFont.body(18, .semibold)).foregroundColor(text)
            Spacer()
            Image(systemName: "chevron.right").font(.system(size: 13, weight: .semibold)).foregroundColor(sub)
        }
        .padding(16).frame(maxWidth: .infinity, alignment: .leading).brCard()
    }
}


// MARK: - The booth PC (desk-native-spec.md)

/// Colors that follow the light/dark of where they're drawn: dark ink by day and on paper, light text on the night screen.
enum DeskInk {
    static func dyn(_ day: String, _ night: String) -> Color {
        Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(Color(hex: night)) : UIColor(Color(hex: day)) })
    }
    static let text = dyn("2A2C2F", "DFE1E4")
    static let sub = dyn("45403A", "C9CCD1")
    static let accent = dyn("083D28", "70EE86")
    static let err = dyn("8A1D14", "FF8A73")
    static let ok = dyn("0B5236", "70EE86")
}

/// The screen: brushed steel, light by day and dark at night, with a glare across it.
struct DeskScreenFill: View {
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        ZStack {
            if scheme == .dark {
                Color(hex: "24262A"); TexFill(tex: .steel, tile: 640).blendMode(.multiply)
            } else {
                Color(hex: "C6C9CD"); TexFill(tex: .steel, tile: 640).blendMode(.multiply).opacity(0.6)
            }
            LinearGradient(colors: [.rgba("FFFFFF", scheme == .dark ? 0.05 : 0.12), .clear], startPoint: .topLeading, endPoint: UnitPoint(x: 0.35, y: 0.25))
        }
    }
}

/// The app bar across the top of the screen: the beaver, "Members" and the ON AIR lamp.
struct DeskAppBar: View {
    let onAir: Bool
    let playing: Bool
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        let night = scheme == .dark
        HStack(spacing: 8) {
            Image("LaunchLogo").resizable().scaledToFit().padding(3)
                .frame(width: 26, height: 26)
                .background(RoundedRectangle(cornerRadius: 6).fill(Color(hex: "0B5236")))
                .overlay(RoundedRectangle(cornerRadius: 6).stroke(Color.rgba("000000", 0.4), lineWidth: 1).blur(radius: 1).clipShape(RoundedRectangle(cornerRadius: 6)))
            Text("Members").font(BRFont.body(15, .bold))
                .foregroundColor(night ? Color(hex: "DFE1E4") : Color(hex: "2A2C2F"))
                .shadow(color: night ? .clear : .rgba("FFFFFF", 0.7), radius: 0, y: 1)
            Spacer()
            Text("ON AIR").font(BRFont.body(14, .bold))
                .foregroundColor(onAir ? .white : Color(hex: "3A1410"))
                .padding(.horizontal, 8).frame(height: 26)
                .background(RoundedRectangle(cornerRadius: 4).fill(onAir ? Color(hex: "E8462B") : Color(hex: "5A2A22")))
                .shadow(color: onAir ? .rgba("E8462B", 0.7) : .clear, radius: 5)
                .accessibilityLabel(onAir ? "On air" : "Off air")
        }
        .padding(.horizontal, 10).frame(height: 46)
        .background {
            ZStack {
                LinearGradient(colors: night ? [Color(hex: "3A3C41"), Color(hex: "25272B")] : [Color(hex: "E4E6E9"), Color(hex: "B6B9BD")], startPoint: .top, endPoint: .bottom)
                if !night {
                    Canvas { c, s in var x: CGFloat = 0; while x < s.width { c.fill(Path(CGRect(x: x, y: 0, width: 1, height: s.height)), with: .color(.rgba("FFFFFF", 0.05))); x += 3 } }
                }
            }
        }
        .insetEdges(top: night ? Color.rgba("FFFFFF", 0.12) : Color.white, bottom: Color.rgba("000000", night ? 0.6 : 0.35))
    }
}

/// Segmented tabs (`k-seg`): steel buttons in a sunken track, the picked one lit LCD green.
struct DeskSegments: View {
    let names: [String]
    @Binding var selected: Int
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        let night = scheme == .dark
        HStack(spacing: 3) {
            ForEach(names.indices, id: \.self) { i in
                let on = selected == i
                Button { UISelectionFeedbackGenerator().selectionChanged(); withAnimation(.easeInOut(duration: 0.15)) { selected = i } } label: {
                    Text(names[i]).font(BRFont.body(14, .bold))
                        .foregroundColor(on ? Color(hex: "0A2A12") : night ? Color(hex: "EEF0F2") : Color(hex: "24272A"))
                        .frame(maxWidth: .infinity).frame(height: 34)
                        .background(
                            RoundedRectangle(cornerRadius: 7).fill(on
                                ? AnyShapeStyle(Color(hex: "70EE86"))
                                : AnyShapeStyle(LinearGradient(colors: night ? [Color(hex: "4A4D53"), Color(hex: "2C2E33")] : [Color(hex: "E9EBEE"), Color(hex: "C4C7CB")], startPoint: .top, endPoint: .bottom)))
                        )
                        .shadow(color: on ? .rgba("70EE86", 0.7) : .clear, radius: 4)
                        .frame(minHeight: 44).contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(on ? .isSelected : [])
            }
        }
        .padding(3)
        .background(RoundedRectangle(cornerRadius: 9).fill(night ? Color(hex: "1A1B1E") : Color(hex: "9A9DA1"))
            .overlay(RoundedRectangle(cornerRadius: 9).stroke(Color.rgba("000000", 0.4), lineWidth: 2).blur(radius: 1.5).offset(y: 1).clipShape(RoundedRectangle(cornerRadius: 9))))
    }
}

/// A sunken well on the screen (`k-well`).
struct DeskWell<Content: View>: View {
    @ViewBuilder var content: () -> Content
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        let night = scheme == .dark
        VStack(alignment: .leading, spacing: 12) { content() }
            .padding(.horizontal, 14).padding(.vertical, 12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(
                RoundedRectangle(cornerRadius: 10).fill(Color.rgba("000000", night ? 0.22 : 0.05))
                    .overlay(RoundedRectangle(cornerRadius: 10).stroke(Color.rgba("000000", night ? 0.6 : 0.3), lineWidth: 4).blur(radius: 4).offset(x: 2, y: 3).clipShape(RoundedRectangle(cornerRadius: 10)))
                    .overlay(RoundedRectangle(cornerRadius: 10).stroke(Color.rgba("FFFFFF", night ? 0.07 : 0.55), lineWidth: 2).blur(radius: 1.5).offset(x: -1, y: -1).clipShape(RoundedRectangle(cornerRadius: 10)))
            )
    }
}

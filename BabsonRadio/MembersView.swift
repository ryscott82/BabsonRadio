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

    // Always the dark set: the monitor and the cards sit on the green wall whatever the phone's mode.
    private var text: Color { .brDkText }
    private var sub: Color { .brDkSub }
    private var accent: Color { .brAccent }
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
                    if let e = store.error { RoomDarkBay { Text(e).font(BRFont.body(16, .regular)).foregroundColor(.brRed) } }
                    if !member { RoomDarkBay { signInPrompt } }
                    if member {
                        monitor(proxy)
                        passBay
                    }
                    if AppConfigManager.shared.config.membersSectionVisible("events") { RoomDarkBay { clubEvents } }
                    RoomDarkBay { info }
                    if member && store.access?.isEBoard == true { RoomDarkBay { eboard } }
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
        let names = ["Bookings", "Shows", "Training"]
        VStack(spacing: 0) {
            VStack(spacing: 10) {
                HStack(spacing: 8) {
                    Image("LaunchLogo").resizable().scaledToFit().frame(width: 26, height: 26)
                    HStack(spacing: 0) {
                        ForEach(Array(names.enumerated()), id: \.offset) { i, n in
                            Button { withAnimation(.easeInOut(duration: 0.15)) { segment = i } } label: {
                                Text(n).font(BRFont.body(13, .semibold))
                                    .foregroundColor(segment == i ? Color(hex: "70EE86") : Color.white.opacity(0.75))
                                    .frame(maxWidth: .infinity, minHeight: 36)
                                    .background(segment == i ? Color.black.opacity(0.55) : Color.clear)
                            }
                            .buttonStyle(.plain)
                            .accessibilityAddTraits(segment == i ? .isSelected : [])
                        }
                    }
                    .background(Color.white.opacity(0.1)).clipShape(RoundedRectangle(cornerRadius: 6))
                    let live = audio.nowPlaying?.onAir ?? false
                    Text("On air").font(BRFont.body(11, .bold))
                        .foregroundColor(live ? .white : Color.white.opacity(0.4))
                        .padding(.horizontal, 8).frame(minHeight: 32)
                        .background(RoundedRectangle(cornerRadius: 4).fill(live ? Color.brRed : Color(hex: "4A2420")))
                }
                VStack(alignment: .leading, spacing: 20) {
                    switch segment {
                    case 0:
                        nextUp
                        if cfg.feature("studioBooking") && cfg.membersSectionVisible("book") { studio(proxy) }
                    case 1:
                        if cfg.feature("slotRequests") && cfg.membersSectionVisible("slots") { HostShowCard(compact: false) }
                        else { Text("Show requests are off for now.").font(BRFont.body(14, .regular)).foregroundColor(sub) }
                    default:
                        standing
                        if cfg.membersSectionVisible("training") { training }
                    }
                }
                .padding(12).frame(maxWidth: .infinity, alignment: .leading)
                .background(RoundedRectangle(cornerRadius: 8).fill(LinearGradient(colors: [Color(hex: "3A3A38"), Color(hex: "262624")], startPoint: .top, endPoint: .bottom)))
                HStack {
                    Spacer()
                    Text("Babson Sound").font(BRFont.body(11, .semibold)).foregroundColor(.white.opacity(0.7))
                    Spacer()
                    Circle().fill(Color(hex: "70EE86")).frame(width: 6, height: 6)
                }
            }
            .padding(12)
            .background(RoundedRectangle(cornerRadius: 14).fill(Color(hex: "141414")).overlay(RoundedRectangle(cornerRadius: 14).strokeBorder(Color.white.opacity(0.12), lineWidth: 1)))
            .environment(\.colorScheme, .dark)
            .padding(.horizontal, 14).padding(.vertical, 22)
            .frame(maxWidth: .infinity)
            .background(RoomWall())
            RoomShelf()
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

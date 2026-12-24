import SwiftUI
import Combine

// MARK: - Room pages (mockup groups C, D, E), built from the site's room parts (RoomParts.swift, spec room-native-spec.md)
// Every tab is the site's phone column: walnut rails, a green bay per shelf with a walnut shelf under it, paper sheets on the bays,
// and the aluminum footer plate at the end. RoomPage is the scrolling column, RoomSheet is one bay with a paper sheet.

enum RoomInk {
    /// Paper keeps its brightness at night, so text on paper uses the site's ink colors, not the light/dark ones.
    static let ink = RInk.ink        // #1B1914
    static let sub = RInk.sub        // #45403A
    static let green = RInk.green    // #0B5236 (site headings and accents on paper)
    static let red = RInk.live       // #A3241A (live shows)
}

/// The scrolling column with the footer plate at the end.
struct RoomPage<Content: View>: View {
    var footer = true
    @ViewBuilder var content: () -> Content
    var body: some View { RoomColumn(footer: footer) { content() } }
}

/// One bay with a paper sheet (`.paper`) and the shelf under it.
struct RoomSheet<Content: View>: View {
    var label: String? = nil
    @ViewBuilder var content: () -> Content
    var body: some View {
        RoomBay(label: label) { content().roomSheet() }
    }
}

/// The wall between two walnut rails, for full-screen flows (sign-in, welcome, setup): the site's column with one tall bay.
struct RoomBackdrop: View {
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        // Full-screen flows sit on the painted drywall wall (Ryan, Dec 17), no wood rails.
        DrywallWall().ignoresSafeArea()
    }
}

/// One bay whose content sits straight on the wall (no paper), drawn with the dark colors.
struct RoomDarkBay<Content: View>: View {
    var label: String? = nil
    @ViewBuilder var content: () -> Content
    var body: some View {
        RoomBay(label: label) {
            content()
                .environment(\.colorScheme, .dark)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

/// The site's paper checkbox (`.cbx2`) with its label.
struct RoomCheck: View {
    let title: String
    @Binding var isOn: Bool
    var body: some View {
        Button { UISelectionFeedbackGenerator().selectionChanged(); isOn.toggle() } label: {
            HStack(spacing: 10) {
                PaperCheck(on: isOn)
                Text(title).font(BRFont.body(16, .regular))
            }
            .foregroundColor(RoomInk.ink).frame(minHeight: 44).contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(.isToggle)
        .accessibilityValue(isOn ? "On" : "Off")
    }
}

/// The site's green "Subscribe" key (`.subscribe`), for main actions on paper.
struct RoomGreenKeyStyle: ButtonStyle {
    var big = false
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(BRFont.body(big ? 19 : 17, .bold)).foregroundColor(.white)
            .padding(.horizontal, big ? 22 : 18).frame(minHeight: big ? 54 : 46)
            .background(RoundedRectangle(cornerRadius: 8).fill(LinearGradient(colors: configuration.isPressed ? [Color(hex: "1B8159"), Color(hex: "0D5C3D")] : [Color(hex: "17734F"), Color(hex: "0B5236")], startPoint: .top, endPoint: .bottom)))
            .insetEdges(top: .rgba("FFFFFF", 0.25), radius: 8)
            .background(RoundedRectangle(cornerRadius: 8).fill(Color(hex: "063421")).offset(y: configuration.isPressed ? 1 : 2))
            .cssShadow(.rgba("000000", 0.35), y: configuration.isPressed ? 2 : 4, blur: configuration.isPressed ? 4 : 8)
            .offset(y: configuration.isPressed ? 1 : 0)
    }
}

/// Featured shows: every record stands on a shelf, two to a shelf (three from 648 pt), the white label last (spec §8; Ryan, Dec 23).
struct FeaturedShelves: View {
    let inner: CGFloat
    var label: String? = nil
    var onOpen: (ShowItem) -> Void
    @ObservedObject private var shows = ShowsManager.shared

    var body: some View {
        let cols = inner >= 648 ? 3 : 2
        let n = cols * 2
        let pool = shows.shows.filter(\.isFeatured).isEmpty ? shows.shows : shows.shows.filter(\.isFeatured)
        let real = Array(pool.prefix(n - 1))
        let leans: [Double] = [6, 4, 7, 5, 4, 6]
        let side = (inner - CGFloat(cols - 1) * 14) / CGFloat(cols)
        ForEach(0..<2, id: \.self) { r in
            RoomBay(label: r == 0 ? label : nil, bottom: 0) {
                HStack(alignment: .bottom, spacing: 14) {
                    ForEach(r * cols..<(r + 1) * cols, id: \.self) { i in
                        Group {
                            if i < real.count {
                                let s = real[i]
                                Button { onOpen(s) } label: {
                                    RoomSleeve(lean: leans[i % 6], perspective: 900, name: s.name, nameSize: 16) {
                                        ZStack {
                                            SleeveBG.gradient(i)
                                            AsyncImage(url: URL(string: s.artworkURL)) { img in img.resizable().scaledToFill() } placeholder: { ProgressView().controlSize(.small) }
                                        }
                                    }
                                }
                                .buttonStyle(SleeveLiftStyle())
                                .accessibilityLabel(s.name)
                            } else if i == n - 1 {
                                Button { TabRouter.shared.request = 3 } label: {
                                    RoomSleeve(lean: leans[i % 6], perspective: 900) { WhiteLabel() }
                                }
                                .buttonStyle(SleeveLiftStyle())
                                .accessibilityLabel("Your show here: how to host a show")
                            } else {
                                RoomSleeve(lean: leans[i % 6], perspective: 900) { SleeveBG.gradient(i) }.accessibilityHidden(true)
                            }
                        }
                        .frame(width: side, height: side)
                    }
                }
                .padding(.top, 8)
            }
        }
        .task { if shows.shows.isEmpty { await shows.load() } }
    }
}

/// Inside width of a bay on this screen (column max 900, rails 12, bay padding 14).
func roomInnerWidth(_ screen: CGFloat) -> CGFloat { min(screen, 900) - 24 - 28 }


/// The site's steel key (`.key`): light brushed steel, dark lettering, a hard drop under it. `lit` adds a green lamp tint.
struct RoomSteelKeyStyle: ButtonStyle {
    var lit = false
    func makeBody(configuration: Configuration) -> some View {
        let p = configuration.isPressed
        configuration.label
            .font(BRFont.body(16, .bold)).foregroundColor(lit ? RInk.green : Color(hex: "24272A"))
            .padding(.horizontal, 16).frame(minHeight: 46)
            .background(RoundedRectangle(cornerRadius: 8).fill(LinearGradient(colors: p ? [Color(hex: "C9CDD1"), Color(hex: "989DA2")] : [Color(hex: "E6E8EA"), Color(hex: "A2A7AC")], startPoint: .top, endPoint: .bottom)))
            .insetEdges(top: Color.rgba("FFFFFF", 0.7), radius: 8)
            .background(RoundedRectangle(cornerRadius: 8).fill(Color(hex: "3B3E42")).offset(y: p ? 1 : 3))
            .cssShadow(.rgba("000000", 0.3), y: p ? 2 : 4, blur: p ? 3 : 6)
            .offset(y: p ? 2 : 0)
    }
}


// MARK: - Events (mockup C5)

/// The Events paper on the Schedule tab: Campus Groups and Babson Sound events with a flyer square, bell, and
/// "Add to my calendar" (the site's events.ics feed). Tapping one opens the event sheet.
struct RoomEventsPaper: View {
    @ObservedObject private var store = MembersStore.shared
    @ObservedObject private var auth = AuthManager.shared
    @State private var open: ClubEvent? = nil
    @Environment(\.openURL) private var openURL

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("Events").font(BRFont.display(30)).foregroundColor(RInk.green)
            Text("From Campus Groups and Babson Sound.").font(BRFont.body(14, .regular)).foregroundColor(RInk.sub).padding(.bottom, 8)
            let list = store.events.filter { $0.endAt > Date() }.sorted { $0.startAt < $1.startAt }
            if list.isEmpty {
                LoadingText(done: store.loaded, "No events are planned yet.").font(BRFont.body(14, .regular)).foregroundColor(RInk.sub).padding(.vertical, 8)
            }
            ForEach(Array(list.prefix(8).enumerated()), id: \.element.id) { i, e in
                Button { open = e } label: { RoomEventRow(event: e, index: i) }.buttonStyle(.plain)
            }
            InkLink(title: "Add to my calendar") {
                if let u = URL(string: "webcal://babsonradio.com/api/events.ics") { openURL(u) }
            }
            .padding(.top, 6)
        }
        .task { if store.events.isEmpty { await store.load(signedIn: auth.isSignedIn, guest: auth.currentUser?.isGuest == true) } }
        .sheet(item: $open) { RoomEventSheet(event: $0) }
    }
}

/// Flyer colors in order, from the Library set so the column stays in the brand's palette.
enum EventFlyer {
    static let colors = ["4A97D4", "0B5236", "AC68D1", "DD6849", "DA4882"]
    static func color(_ i: Int) -> Color { Color(hex: colors[i % colors.count]) }
    static func when(_ d: Date) -> String {
        let cal = Calendar.current
        let t = d.formatted(date: .omitted, time: .shortened)
        if cal.isDateInToday(d) { return "Tonight \(t)" }
        if cal.isDateInTomorrow(d) { return "Tomorrow \(t)" }
        let days = cal.dateComponents([.day], from: cal.startOfDay(for: Date()), to: cal.startOfDay(for: d)).day ?? 0
        return days < 7 ? "\(d.formatted(.dateTime.weekday(.abbreviated))) \(t)" : "\(d.formatted(.dateTime.month(.abbreviated).day())) \(t)"
    }
}

struct RoomEventRow: View {
    let event: ClubEvent
    let index: Int
    var body: some View {
        HStack(alignment: .center, spacing: 12) {
            Text("Flyer").font(BRFont.body(12, .bold)).foregroundColor(.white)
                .frame(width: 50, height: 62).background(EventFlyer.color(index))
                .cssShadow(.rgba("000000", 0.3), x: 1, y: 2, blur: 3)
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) {
                Text(EventFlyer.when(event.startAt)).font(BRFont.body(12, .bold)).foregroundColor(RInk.green)
                Text(event.title).font(BRFont.body(16, .bold)).foregroundColor(RInk.ink).multilineTextAlignment(.leading)
                if !event.place.isEmpty { Text(event.place).font(BRFont.body(13, .regular)).foregroundColor(RInk.sub) }
            }
            Spacer(minLength: 4)
            Image(systemName: "chevron.right").font(.system(size: 13, weight: .semibold)).foregroundColor(RInk.sub)
        }
        .padding(.vertical, 10)
        .contentShape(Rectangle())
        .overlay(alignment: .bottom) { Rectangle().fill(Color.rgba("1B1914", 0.18)).frame(height: 1) }
    }
}

/// Event detail: a paper sheet with the flyer on top, title, time and place, details, and keys.
struct RoomEventSheet: View {
    let event: ClubEvent
    @ObservedObject private var audio = AudioPlayerManager.shared
    @Environment(\.openURL) private var openURL
    @Environment(\.dismiss) private var dismiss
    private var onNow: Bool { event.startAt <= Date() && event.endAt > Date() }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                ZStack {
                    LinearGradient(colors: [Color(hex: "4A97D4"), Color(hex: "0B5236")], startPoint: .topLeading, endPoint: .bottomTrailing)
                    Text(event.title.components(separatedBy: ":").first ?? event.title)
                        .font(BRFont.display(32)).foregroundColor(.white).multilineTextAlignment(.center).padding(.horizontal, 20)
                }
                .frame(height: 156)
                VStack(alignment: .leading, spacing: 10) {
                    Text(event.title).font(BRFont.display(26)).foregroundColor(RInk.ink)
                    Text("\(StationTime.range(event.startAt, event.endAt))\(event.place.isEmpty ? "" : " · \(event.place)")")
                        .font(BRFont.body(14, .regular)).foregroundColor(RInk.sub)
                    if !event.details.isEmpty {
                        Text(event.details).font(BRFont.body(16, .regular)).foregroundColor(RInk.ink).fixedSize(horizontal: false, vertical: true)
                    }
                    HStack(spacing: 10) {
                        if onNow {
                            Button { audio.play(); dismiss() } label: { Label("Listen live", systemImage: "play.fill") }
                                .buttonStyle(RoomGreenKeyStyle())
                        }
                        if !event.place.isEmpty, let q = event.place.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed),
                           let u = URL(string: "https://maps.apple.com/?q=\(q)%20Babson%20College") {
                            Button("Directions") { openURL(u) }.buttonStyle(RoomSteelKeyStyle())
                        }
                    }
                    InkLink(title: "Open in Campus Groups") {
                        if let u = URL(string: "https://belong.babson.edu/BCR/events") { openURL(u) }
                    }
                }
                .padding(.horizontal, 20).padding(.bottom, 30)
            }
        }
        .background(PaperFill().ignoresSafeArea())
        .environment(\.colorScheme, .light)
        .presentationDetents([.medium, .large])
        .presentationDragIndicator(.visible)
        .presentationBackground { PaperFill() }
    }
}


// MARK: - Room lighting: the lamp is the light switch (site's .lamp2), double-tap for club lights


/// The room's lighting, like the site: the lamp flips day and evening (remembered), and a double-tap on the lamp turns the club
/// lights on (this run of the app only, like the site's per-tab easter egg). Club lights only exist in the evening, so turning
/// them on also dims the room.
@MainActor
final class RoomLighting: ObservableObject {
    static let shared = RoomLighting()
    /// nil follows the phone's light/dark setting.
    @Published var evening: Bool? = {
        switch UserDefaults.standard.string(forKey: "br.lights") { case "evening": return true; case "day": return false; default: return nil }
    }()
    @Published var club = false
    private var bag: AnyCancellable?
    private init() {
        // the club colors come from the cover, so redraw when the cover's palette changes
        bag = ArtTheme.shared.objectWillChange.sink { [weak self] _ in self?.objectWillChange.send() }
    }

    var clubOn: Bool { club }
    /// What the app's color scheme is forced to (nil = the phone's setting).
    var scheme: ColorScheme? { club ? .dark : evening.map { $0 ? .dark : .light } }

    func flip(current: ColorScheme) {
        let toEvening = current != .dark
        if !toEvening { club = false }
        evening = toEvening
        UserDefaults.standard.set(toEvening ? "evening" : "day", forKey: "br.lights")
    }
    func toggleClub() {
        club.toggle()
        if club { evening = true; UserDefaults.standard.set("evening", forKey: "br.lights") }
    }

    /// Three LED colors from the cover (site club.ts ledColor): the cover's exact hue, saturation at least 72%, lightness 50 to 62%;
    /// greys and near-blacks dropped; pink, violet and cyan while the cover is unreadable.
    var leds: [Color] {
        var out: [Color] = []
        for c in ArtTheme.shared.palette + [ArtTheme.shared.main, ArtTheme.shared.second] {
            let (h, sat, l) = c.hsl
            guard sat >= 0.18, l >= 0.06 else { continue }
            let v = ArtRGB.hsl(h, max(sat, 0.72), min(0.62, max(0.5, l))).color
            out.append(v); if out.count == 3 { break }
        }
        if out.isEmpty { return [Color(hue: 330 / 360, saturation: 1, brightness: 1), Color(hue: 252 / 360, saturation: 0.8, brightness: 1), Color(hue: 187 / 360, saturation: 1, brightness: 0.95)] }
        while out.count < 3 { out.append(out[0]) }
        return out
    }
    func led(_ i: Int) -> Color { leds[((i % 3) + 3) % 3] }
    /// The wall paint in club mode: the cover's background color as a real color, kept dark enough for the room.
    var wall: Color { (ArtTheme.shared.palette.first ?? ArtTheme.shared.main).color.mix(with: .black, by: 0.45) }
}

/// Applies the lamp's choice to the whole app.
struct RoomLightingScheme: ViewModifier {
    @ObservedObject private var lights = RoomLighting.shared
    func body(content: Content) -> some View { content.preferredColorScheme(lights.scheme) }
}

/// The desk lamp (site .lamp2, 78 x 156): steel shade with a sun by day and a moon in the evening, the bulb lit in the evening.
/// Tap: day / evening. Double-tap: club lights.
struct RoomLamp: View {
    @ObservedObject private var lights = RoomLighting.shared
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        let dark = scheme == .dark
        ZStack(alignment: .topLeading) {
            // stem and foot
            LinearGradient(stops: [.init(color: Color(hex: "6E7175"), location: 0), .init(color: Color(hex: "F4F5F6"), location: 0.45), .init(color: Color(hex: "85888C"), location: 1)], startPoint: .leading, endPoint: .trailing)
                .frame(width: 4, height: 100).offset(x: 37, y: 40)
            UnevenRoundedRectangle(topLeadingRadius: 25, bottomLeadingRadius: 4, bottomTrailingRadius: 4, topTrailingRadius: 25)
                .fill(LinearGradient(stops: [.init(color: Color(hex: "6E7175"), location: 0), .init(color: Color(hex: "EEF0F1"), location: 0.35), .init(color: Color(hex: "A3A6AA"), location: 0.7), .init(color: Color(hex: "5C5F63"), location: 1)], startPoint: UnitPoint(x: 0, y: 0.4), endPoint: UnitPoint(x: 1, y: 0.6)))
                .frame(width: 50, height: 14).offset(x: 14, y: 142)
            // bulb (lit in the evening)
            Ellipse().fill(dark ? Color(hex: "FFF6DC") : Color(hex: "5D5A52"))
                .frame(width: 28, height: 8)
                .shadow(color: dark ? (lights.clubOn ? lights.led(0) : Color.roomLamp).opacity(0.9) : .clear, radius: 6)
                .shadow(color: dark ? (lights.clubOn ? lights.led(1) : Color.roomLamp).opacity(0.5) : .clear, radius: 18, y: 6)
                .offset(x: 25, y: 36)
            // shade
            ZStack {
                Color(hex: "B8BBBE"); TexFill(tex: .steel, tile: 300).blendMode(.multiply)
                LinearGradient(stops: [.init(color: .rgba("000000", 0.35), location: 0), .init(color: .rgba("FFFFFF", 0.35), location: 0.32), .init(color: .clear, location: 0.5), .init(color: .rgba("000000", 0.45), location: 1)], startPoint: UnitPoint(x: 0, y: 0.4), endPoint: UnitPoint(x: 1, y: 0.6))
                Image(systemName: dark ? "moon.fill" : "sun.max").font(.system(size: 17, weight: .semibold))
                    .foregroundColor(.rgba("141618", 0.6)).shadow(color: .rgba("FFFFFF", 0.45), radius: 0, y: 1)
                    .offset(y: -2)
            }
            .frame(width: 70, height: 40)
            .clipShape(UnevenRoundedRectangle(topLeadingRadius: 40, bottomLeadingRadius: 5, bottomTrailingRadius: 5, topTrailingRadius: 40))
            .overlay(alignment: .bottom) { Ellipse().fill(Color(hex: "1C1D1F")).frame(height: 6).padding(.horizontal, 3).offset(y: 3) }
            .offset(x: 4)
        }
        .frame(width: 78, height: 156, alignment: .topLeading)
        .modifier(ClubTint(index: 1, opacity: 0.8, glow: 11))   // site 695c69b: the lamp takes the album colors
        .contentShape(Rectangle())
        .onTapGesture(count: 2) { UIImpactFeedbackGenerator(style: .heavy).impactOccurred(); withAnimation(.easeInOut(duration: 0.6)) { lights.toggleClub() } }
        .onTapGesture { UIImpactFeedbackGenerator(style: .medium).impactOccurred(); withAnimation(.easeInOut(duration: 0.6)) { lights.flip(current: scheme) } }
        .accessibilityElement()
        .accessibilityLabel(dark ? "Lamp, turn the lights up" : "Lamp, dim the lights")
        .accessibilityAddTraits(.isButton)
        .accessibilityAction { lights.flip(current: scheme) }
        .accessibilityAction(named: lights.clubOn ? "Turn off club lights" : "Club lights") { lights.toggleClub() }
    }
}


/// Club mode: an album color washed over a part in "color" blend, following the part's own silhouette (site .ptint, .wposter::after,
/// .lamp2 ::before), so the part keeps its shading but takes the cover's hue. Nothing changes outside club mode.
struct ClubTint: ViewModifier {
    var index: Int
    var opacity: Double
    var glow: CGFloat = 0
    @ObservedObject private var lights = RoomLighting.shared
    func body(content: Content) -> some View {
        if lights.clubOn {
            content
                .overlay { lights.led(index).opacity(opacity).blendMode(.color).allowsHitTesting(false) }
                .compositingGroup()
                .mask(content)
                .shadow(color: glow > 0 ? lights.led(index).opacity(0.55) : .clear, radius: glow)
        } else {
            content
        }
    }
}

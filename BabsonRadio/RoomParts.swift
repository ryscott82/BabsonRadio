import SwiftUI

// MARK: - The website's room, part by part (spec: /mnt/project-files/design/room-native-spec.md)
// Every number here is the site's CSS value (1 CSS px = 1 pt). Section numbers in comments point at the spec.
// Textures are the site's own files in Assets.xcassets/Room and /HW, at 1x, tiled at the site's tile size (never stretched).

// MARK: §1 textures

enum RTex: String {
    case walnutH = "room_walnut_h", walnutV = "room_walnut_v", green = "room_greenwall", paper = "room_paper"
    case cork = "room_cork", concrete = "room_concrete", oak = "room_oak_light_h", canvas = "room_canvas"
    case steel = "hw_steel", glass = "hw_glass", drywall = "room_drywall"
    /// Pixel width of the file, so a tile can be set in points.
    var px: CGFloat {
        switch self {
        case .walnutH: 2600; case .walnutV: 700; case .green: 900; case .paper: 512; case .cork: 512
        case .concrete: 400; case .oak: 900; case .canvas: 240; case .steel: 600; case .glass: 612; case .drywall: 640
        }
    }
}

/// A texture tiled so one copy is `tile` points wide (CSS `background-size: <tile>px auto`).
struct TexFill: View {
    let tex: RTex
    var tile: CGFloat
    var body: some View {
        Rectangle().fill(ImagePaint(image: Image(tex.rawValue), scale: tile / tex.px))
    }
}

/// walnut-v is set by height in CSS (`auto 1300px`): 1300 tall means 350 wide.
extension TexFill {
    static func walnutV(height: CGFloat = 1300) -> TexFill { TexFill(tex: .walnutV, tile: height * 700 / 2600) }
    static var walnutH: TexFill { TexFill(tex: .walnutH, tile: 1300) }
}

// MARK: §0 inner edges (CSS `inset 0 1px 0 C` and friends)

struct InsetEdges: ViewModifier {
    var top: Color? = nil, bottom: Color? = nil, left: Color? = nil, right: Color? = nil
    var width: CGFloat = 1
    var radius: CGFloat = 0
    func body(content: Content) -> some View {
        content.overlay {
            ZStack {
                if let top { VStack(spacing: 0) { top.frame(height: width); Spacer(minLength: 0) } }
                if let bottom { VStack(spacing: 0) { Spacer(minLength: 0); bottom.frame(height: width) } }
                if let left { HStack(spacing: 0) { left.frame(width: width); Spacer(minLength: 0) } }
                if let right { HStack(spacing: 0) { Spacer(minLength: 0); right.frame(width: width) } }
            }
            .clipShape(RoundedRectangle(cornerRadius: radius))
            .allowsHitTesting(false)
        }
    }
}

extension View {
    func insetEdges(top: Color? = nil, bottom: Color? = nil, left: Color? = nil, right: Color? = nil, width: CGFloat = 1, radius: CGFloat = 0) -> some View {
        modifier(InsetEdges(top: top, bottom: bottom, left: left, right: right, width: width, radius: radius))
    }
    /// CSS `inset 0 0 0 1px C`: a hairline just inside the shape.
    func insetRing(_ c: Color, _ w: CGFloat = 1, radius: CGFloat = 0) -> some View {
        overlay(RoundedRectangle(cornerRadius: radius).strokeBorder(c, lineWidth: w).allowsHitTesting(false))
    }
    /// CSS drop shadow `x y blur color` (SwiftUI's radius is about half the CSS blur).
    func cssShadow(_ c: Color, x: CGFloat = 0, y: CGFloat = 0, blur: CGFloat) -> some View {
        shadow(color: c, radius: blur / 2, x: x, y: y)
    }
}

extension Color {
    static func rgba(_ hex: String, _ a: Double) -> Color { Color(hex: hex).opacity(a) }
    /// Evening warm light (`--lc`).
    static let roomLamp = Color(hex: "FFB36B")
}

enum RInk {
    static let ink = Color(hex: "1B1914")
    static let sub = Color(hex: "45403A")
    static let sub2 = Color(hex: "36322C")
    static let link = Color(hex: "083D28")
    static let live = Color(hex: "A3241A")
    static let green = Color(hex: "0B5236")
}

// MARK: §3 aluminum

struct AluFill: View {
    var dark = false
    var base: Color? = nil
    var body: some View {
        ZStack {
            if dark {
                Color(hex: "2A2B2D")
                TexFill(tex: .steel, tile: 520).blendMode(.multiply)
                LinearGradient(stops: [.init(color: .rgba("FFFFFF", 0.14), location: 0), .init(color: .clear, location: 0.4), .init(color: .rgba("000000", 0.25), location: 1)], startPoint: .top, endPoint: .bottom)
            } else {
                base ?? Color(hex: "C4C6C8")
                TexFill(tex: .steel, tile: 520).blendMode(.multiply).opacity(0.55)
                LinearGradient(stops: [.init(color: .rgba("FFFFFF", 0.55), location: 0), .init(color: .rgba("FFFFFF", 0.08), location: 0.45), .init(color: .rgba("000000", 0.10), location: 0.55), .init(color: .rgba("FFFFFF", 0.25), location: 1)], startPoint: .top, endPoint: .bottom)
            }
        }
        .compositingGroup()
    }
}

struct AluPlate: ViewModifier {
    var dark = false
    var radius: CGFloat = 3
    var base: Color? = nil
    func body(content: Content) -> some View {
        if dark {
            content.foregroundColor(Color(hex: "D9DADB"))
                .background(AluFill(dark: true))
                .insetEdges(top: .rgba("FFFFFF", 0.22), bottom: .rgba("000000", 0.6), radius: radius)
                .clipShape(RoundedRectangle(cornerRadius: radius))
                .insetRing(Color(hex: "0B0B0C"), radius: radius)
        } else {
            content.foregroundColor(Color(hex: "2A2C2E"))
                .shadow(color: .rgba("FFFFFF", 0.6), radius: 0, x: 0, y: 1)
                .background(AluFill(base: base))
                .insetEdges(top: .rgba("FFFFFF", 0.85), bottom: .rgba("000000", 0.35), left: .rgba("FFFFFF", 0.4), right: .rgba("000000", 0.2), radius: radius)
                .clipShape(RoundedRectangle(cornerRadius: radius))
                .cssShadow(.rgba("000000", 0.35), y: 1, blur: 0)
                .cssShadow(.rgba("000000", 0.4), y: 2, blur: 3)
        }
    }
}
extension View { func alu(dark: Bool = false, radius: CGFloat = 3, base: Color? = nil) -> some View { modifier(AluPlate(dark: dark, radius: radius, base: base)) } }

struct Screw: View {
    var size: CGFloat = 6
    var angle: Double = 30
    var body: some View {
        Circle()
            .fill(RadialGradient(colors: [Color(hex: "F4F5F6"), Color(hex: "7D8084")], center: UnitPoint(x: 0.35, y: 0.3), startRadius: 0, endRadius: size * 0.7))
            .overlay(Rectangle().fill(Color.rgba("000000", 0.45)).frame(width: size - 2, height: 1).rotationEffect(.degrees(angle)))
            .overlay(Circle().strokeBorder(Color.rgba("000000", 0.4), lineWidth: 0.5))
            .frame(width: size, height: size)
            .cssShadow(.rgba("000000", 0.5), y: 0.5, blur: 1)
            .accessibilityHidden(true)
    }
}

/// Four screws in the corners of a plate.
struct CornerScrews: View {
    var inset: CGFloat = 4
    var size: CGFloat = 6
    var angles: [Double] = [30, 80, 120, 30]
    var body: some View {
        ZStack {
            Screw(size: size, angle: angles[0]).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            Screw(size: size, angle: angles[1]).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topTrailing)
            Screw(size: size, angle: angles[2]).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
            Screw(size: size, angle: angles[3]).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomTrailing)
        }
        .padding(inset)
        .allowsHitTesting(false)
    }
}

// MARK: §2 column, bays, shelves

/// The scrolling column: walnut rails 12 pt each side, bays in between, ending with the footer plate on its walnut base.
struct RoomColumn<Content: View>: View {
    var footer = true
    /// The walnut crown under the status bar. Live leaves it out: its first bay runs up under the status bar instead.
    var crown = true
    @ViewBuilder var content: () -> Content
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        GeometryReader { geo in
        ScrollView(showsIndicators: false) {
            VStack(spacing: 0) {
                // The top of the built-in unit fills the space under the status bar, so the page starts on wood and lit wall,
                // never on bare background (Ryan, Dec 23).
                // Only the status bar's safe zone, not the nav bar: Host a show and your picture float over the first shelf.
                // The crown itself is pinned over the top (below); this keeps the first bay from starting under it.
                // Option A (Dec 24): the page starts below the nav row (status bar + Host a show / picture), so nothing is cut off;
                // the nav row floats on the first bay's wall.
                if crown { Color.clear.frame(height: max(geo.safeAreaInsets.top, statusBarHeight)) }
                content()
                // A short page still fills the phone: the last bay's wall runs down to the plinth, no bare drywall below.
                BayWall().frame(minHeight: 0, maxHeight: .infinity)
                // No footer plaque on phones (Ryan, Dec 15): the column just ends on its walnut plinth.
                if footer { ColumnPlinth() }
            }
            .padding(.horizontal, 12)
            .frame(minHeight: geo.size.height + (crown ? geo.safeAreaInsets.top : 0), alignment: .top)
            // the walnut posts belong to the shelving unit only
            .background {
                ZStack {
                    Color(hex: "4A2D1B")
                    TexFill.walnutV()
                    if scheme == .dark { Color.rgba("000000", 0.5) }
                }
            }
            .frame(maxWidth: 900)
            .frame(maxWidth: .infinity)
            .background(NoBounce())   // hard stop at the top and bottom of the shelf, no overscroll (Ryan, Dec 23)
        }
        .ignoresSafeArea(edges: crown ? .top : [])
        .modifier(NoTopEdgeBlur())
        // Pinned, so the status bar always sits on dark walnut, scrolled or not, with white time and icons on it
        // in both day and evening (App Store contrast check, Ryan Dec 23).
        .overlay(alignment: .top) {
            if crown {
                ColumnCrown(height: statusBarHeight)   // the status bar only, never the nav bar
                    .ignoresSafeArea(edges: .top)
                    .allowsHitTesting(false)
            }
        }
        .modifier(StatusBarOnWood(on: crown))
        // Around and behind the built-in unit is the painted drywall wall, not wood (Ryan, Dec 17).
        .background { DrywallWall().ignoresSafeArea() }
        }
    }
}

/// iOS 26 blurs content under the nav bar (the "blurry green"); the room draws its own top, so turn that off.
struct NoTopEdgeBlur: ViewModifier {
    func body(content: Content) -> some View {
        if #available(iOS 26.0, *) { content.scrollEdgeEffectHidden(true, for: .top) } else { content }
    }
}

/// White status bar text and icons over the walnut crown. A clear but "visible" bar background lets SwiftUI
/// apply the dark bar scheme (which sets the status bar style) without drawing a bar, so Host a show and the
/// picture still float over the first shelf.
struct StatusBarOnWood: ViewModifier {
    let on: Bool
    func body(content: Content) -> some View {
        if on {
            content
                .toolbarBackground(Color.clear, for: .navigationBar)
                .toolbarBackground(.visible, for: .navigationBar)
                .toolbarColorScheme(.dark, for: .navigationBar)
        } else {
            content
        }
    }
}

/// The status bar's height (the window's top safe area, without any navigation bar).
@MainActor var statusBarHeight: CGFloat {
    let win = UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow }.first
    return win?.safeAreaInsets.top ?? 47
}

/// The unit's top board, under the status bar: walnut with light from below along its lower edge.
struct ColumnCrown: View {
    let height: CGFloat
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        ZStack {
            Color(hex: "4A2D1B")
            TexFill.walnutH
            LinearGradient(stops: [.init(color: .rgba("000000", 0.35), location: 0), .init(color: .clear, location: 0.6),
                                   .init(color: scheme == .dark ? .rgba("FFB36B", 0.25) : .rgba("FFE8C8", 0.18), location: 1)],
                           startPoint: .top, endPoint: .bottom)
            if scheme == .dark { Color.rgba("000000", 0.35) }
        }
        .frame(height: max(height, 12))
    }
}

/// Turns off the rubber-band bounce of the scroll view it sits in.
struct NoBounce: UIViewRepresentable {
    func makeUIView(context: Context) -> UIView { Finder() }
    func updateUIView(_ uiView: UIView, context: Context) {}
    final class Finder: UIView {
        override func didMoveToWindow() {
            super.didMoveToWindow()
            var v: UIView? = superview
            while let cur = v, !(cur is UIScrollView) { v = cur.superview }
            if let sv = v as? UIScrollView { sv.bounces = false; sv.alwaysBounceVertical = false }
        }
    }
}

/// The back of a bay: painted drywall in a built-in wall unit (site, Dec 15): the paint (#1F4A34, or the cover's background in
/// club mode) with fine drywall grain in hard-light at 300, and the wood frame's soft shadows from above and from the posts.
/// In the evening the wall goes dark under a warm strip light; in club mode the strip runs in the cover's colors, pulsing.
struct BayWall: View {
    @Environment(\.colorScheme) private var scheme
    @ObservedObject private var lights = RoomLighting.shared
    var cork = false
    var body: some View {
        let club = lights.clubOn && scheme == .dark && !cork
        ZStack {
            if cork {
                Color(hex: "B98A5A"); TexFill(tex: .cork, tile: 420)
                if scheme == .dark { LinearGradient(colors: [.rgba("0A0602", 0.45), .rgba("0A0602", 0.6)], startPoint: .top, endPoint: .bottom) }
            } else {
                (club ? lights.wall : Color(hex: "1F4A34"))
                TexFill(tex: .drywall, tile: 300).blendMode(.hardLight)
                // the frame's shadow onto the wall: from the board above, and from both posts
                LinearGradient(stops: [.init(color: .rgba("000000", 0.55), location: 0), .init(color: .rgba("000000", 0.18), location: 0.16), .init(color: .clear, location: 0.38)], startPoint: .top, endPoint: .bottom)
                LinearGradient(stops: [.init(color: .rgba("000000", 0.4), location: 0), .init(color: .clear, location: 0.12), .init(color: .clear, location: 0.88), .init(color: .rgba("000000", 0.4), location: 1)], startPoint: .leading, endPoint: .trailing)
                if scheme == .dark {
                    LinearGradient(colors: [.rgba("060A08", club ? 0.35 : 0.55), .rgba("060A08", club ? 0.5 : 0.72)], startPoint: .top, endPoint: .bottom)
                    GeometryReader { g in
                        EllipticalGradient(colors: [club ? lights.led(0).opacity(0.45) : .rgba("FFAA5F", 0.30), .clear], center: .top, startRadiusFraction: 0, endRadiusFraction: 0.75)
                            .frame(width: g.size.width * 1.7, height: g.size.height * 1.2)
                            .position(x: g.size.width / 2, y: 0)
                    }
                    .blendMode(.screen)
                }
            }
            // a lighter line where the wall meets the shelf below
            VStack(spacing: 0) {
                Spacer(minLength: 0)
                LinearGradient(colors: [.clear, .rgba("000000", 0.35)], startPoint: .top, endPoint: .bottom).frame(height: 16)
            }
        }
        .overlay(alignment: .top) {
            if scheme == .dark && !cork {
                if club {
                    ClubStrip()
                } else {
                    Capsule().fill(Color(hex: "FFB36B").mix(with: .white, by: 0.6))
                        .frame(height: 2)
                        .shadow(color: .rgba("FFB36B", 0.7), radius: 4)
                        .shadow(color: .rgba("FFB36B", 0.3), radius: 12)
                        .padding(.horizontal, 10).padding(.top, 1)
                }
            }
        }
        .clipped()
        .allowsHitTesting(false)
    }
}

/// The LED strip under each shelf in club mode: the cover's colors, two at once, chasing and pulsing with the beat.
struct ClubStrip: View {
    @ObservedObject private var lights = RoomLighting.shared
    @Environment(\.accessibilityReduceMotion) private var still
    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 30, paused: still)) { t in
            let s = t.date.timeIntervalSinceReferenceDate
            let beat = still ? 0.7 : 0.55 + 0.45 * pow(max(0, sin(s * .pi * 2 * 2)), 6)   // about 120 bpm
            let i = Int(s / 2) % 3
            let a = lights.led(i), b = lights.led(i + 1)
            ZStack(alignment: .top) {
                // the pool of light down the wall
                LinearGradient(colors: [a.opacity(0.55 * beat), b.opacity(0.18 * beat), .clear], startPoint: .top, endPoint: .bottom)
                    .frame(height: 120)
                    .blendMode(.screen)
                LinearGradient(colors: [a, a.mix(with: .white, by: 0.6), b], startPoint: .leading, endPoint: .trailing)
                    .frame(height: 2).clipShape(Capsule())
                    .shadow(color: a.opacity(0.8 * beat), radius: 4)
                    .shadow(color: b.opacity(0.5 * beat), radius: 12)
                    .padding(.horizontal, 10).padding(.top, 1)
            }
            .animation(.easeInOut(duration: 0.8), value: i)
        }
    }
}

/// The room's wall: painted drywall (the bay paint #1F4A34 with drywall grain in hard-light at 300), darker in the evening.
struct DrywallWall: View {
    @Environment(\.colorScheme) private var scheme
    @ObservedObject private var lights = RoomLighting.shared
    var body: some View {
        ZStack {
            (lights.clubOn && scheme == .dark ? lights.wall : Color(hex: "1F4A34"))
            TexFill(tex: .drywall, tile: 300).blendMode(.hardLight)
            if scheme == .dark { Color.rgba("060A08", 0.6) }
        }
    }
}

/// Where the column ends on phones: the walnut plinth, no plaque.
struct ColumnPlinth: View {
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        ZStack {
            Color(hex: "4A2D1B")
            TexFill.walnutH
            if scheme == .dark { Color.rgba("000000", 0.45) }
            VStack { LinearGradient(colors: [.rgba("000000", 0.5), .clear], startPoint: .top, endPoint: .bottom).frame(height: 6); Spacer() }
        }
        .frame(height: 26)
        .padding(.horizontal, -12)
    }
}

/// One shelf of the column: the bay (padding 18 14 20) and the walnut shelf under it, with an aluminum label if given.
struct RoomBay<Content: View>: View {
    var label: String? = nil
    var top: CGFloat = 18
    var cork = false
    var height: CGFloat? = nil
    /// 0 for bays whose things stand on the shelf (plants, leaning records); 20 for papers.
    var bottom: CGFloat = 20
    @ViewBuilder var content: () -> Content
    var body: some View {
        VStack(spacing: 0) {
            content()
                .padding(.top, top).padding(.horizontal, 14).padding(.bottom, bottom)
                .frame(maxWidth: .infinity)
                .frame(height: height)
                .background(BayWall(cork: cork))
                .clipped()
            RoomShelfBoard(label: label)
        }
    }
}

struct RoomShelfBoard: View {
    var label: String? = nil
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        ZStack(alignment: .top) {
            ZStack {
                Color(hex: "4A2D1B")
                TexFill.walnutH
                LinearGradient(stops: [
                    .init(color: .rgba("FFE8C8", 0.32), location: 0), .init(color: .rgba("FFE8C8", 0.08), location: 0.1),
                    .init(color: .clear, location: 0.3), .init(color: .rgba("000000", 0.12), location: 0.8), .init(color: .rgba("000000", 0.45), location: 1),
                ], startPoint: .top, endPoint: .bottom)
                if scheme == .dark { Color.rgba("000000", 0.3) }
            }
            .frame(height: 20)
            if let label {
                Text(label).font(BRFont.body(15, .bold))
                    .padding(.horizontal, 16).frame(height: 22)
                    .alu(radius: 2)
                    .brightness(scheme == .dark ? -0.38 : 0)
                    .padding(.top, 2)
                    .zIndex(2)
            }
        }
        .frame(maxWidth: .infinity)
        .frame(height: 20, alignment: .top)
        .zIndex(1)
    }
}

// MARK: §12 paper

struct PaperFill: View {
    var tile: CGFloat = 300
    var base = Color(hex: "F6F2E6")
    var body: some View { ZStack { base; TexFill(tex: .paper, tile: tile).blendMode(.multiply) } }
}

extension View {
    /// A sheet of paper on the wall. Paper keeps its brightness at night, so everything on it is drawn in day colors.
    func roomSheet(tile: CGFloat = 300, base: Color = Color(hex: "F6F2E6"), radius: CGFloat = 0, padding: EdgeInsets = EdgeInsets(top: 18, leading: 18, bottom: 16, trailing: 18)) -> some View {
        self.environment(\.colorScheme, .light)
            .environment(\.onPaper, true)
            .foregroundColor(RInk.ink)
            .padding(padding)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(PaperFill(tile: tile, base: base))
            .clipShape(RoundedRectangle(cornerRadius: radius))
            .cssShadow(.rgba("000000", 0.4), x: 1, y: 3, blur: 6)
    }
}

/// A brass-colored map pin / thumb tack (§5).
struct Tack: View {
    var size: CGFloat = 12
    var color = Color(hex: "B7BABD")
    var body: some View {
        Circle().fill(RadialGradient(stops: [.init(color: .white, location: 0), .init(color: color, location: 0.5), .init(color: Color(hex: "5D6064"), location: 1)],
                                     center: UnitPoint(x: 0.35, y: 0.3), startRadius: 0, endRadius: size * 0.7))
            .frame(width: size, height: size)
            .cssShadow(.rgba("000000", 0.5), x: 1, y: 2, blur: 2)
            .accessibilityHidden(true)
    }
}

/// The site's ink link (`.ink`): green text with a thin underline.
struct InkLink: View {
    let title: String
    var size: CGFloat = 14
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            Text(title).font(BRFont.body(size, .semibold)).foregroundColor(RInk.link)
                .padding(.bottom, 1)
                .overlay(alignment: .bottom) { Rectangle().fill(Color.rgba("0C5A3C", 0.4)).frame(height: 1) }
                .frame(minHeight: 44)
        }
        .buttonStyle(.plain)
    }
}

/// The paper checkbox (`.cbx2`).
struct PaperCheck: View {
    let on: Bool
    var body: some View {
        RoundedRectangle(cornerRadius: 2).fill(Color.rgba("FFFFFF", 0.4))
            .overlay(RoundedRectangle(cornerRadius: 2).strokeBorder(Color(hex: "3A362E"), lineWidth: 2))
            .overlay {
                Path { p in p.move(to: CGPoint(x: 4, y: 13)); p.addLine(to: CGPoint(x: 9, y: 18)); p.addLine(to: CGPoint(x: 21, y: 4)) }
                    .stroke(Color(hex: "1D6B4A"), style: StrokeStyle(lineWidth: 3.4, lineCap: .round, lineJoin: .round))
                    .frame(width: 24, height: 24).scaleEffect(on ? 0.825 : 0.45)
                    .opacity(on ? 1 : 0)
                    .animation(.easeOut(duration: 0.15), value: on)
            }
            .frame(width: 22, height: 22)
    }
}

// MARK: §13 footer

struct FooterBase: View {
    @Environment(\.colorScheme) private var scheme
    @Environment(\.openURL) private var openURL
    private let cfg = AppConfigManager.shared.config

    var body: some View {
        VStack(spacing: 0) {
            VStack(spacing: 6) {
                VStack(spacing: 2) {
                    Text("Babson Radio").font(BRFont.body(20, .bold))
                    Text("The first all-internet radio station in the United States, made by Babson students since 1998")
                        .font(BRFont.body(14, .regular)).multilineTextAlignment(.center)
                }
                FlowLinks(items: [
                    ("About us", "https://babsonradio.com/about"), ("Events", "https://babsonradio.com/events"),
                    ("Join Babson Sound", cfg.link("join", default: "https://belong.babson.edu/BCR")),
                    ("Privacy", cfg.link("privacy", default: "https://babsonradio.com/privacy")),
                    ("Terms", cfg.link("terms", default: "https://babsonradio.com/terms")),
                    ("Support", cfg.link("support", default: "https://babsonradio.com/support")),
                    ("Instagram", cfg.link("instagram", default: "https://instagram.com/babson.sound")),
                ]) { u in if let url = URL(string: u) { openURL(url) } }
                Button { if let u = URL(string: "https://ryanedwardmediagroup.com") { openURL(u) } } label: {
                    Text("Designed by Ryan Edward Media Group").font(BRFont.body(13, .bold)).frame(minHeight: 44)
                }
                .buttonStyle(.plain)
            }
            .foregroundColor(Color(hex: "16181A"))
            .padding(.horizontal, 22).padding(.vertical, 14)
            .frame(maxWidth: .infinity)
            .overlay(CornerScrews(inset: 6, angles: [30, 70, 110, 30]))
            .alu(radius: 4, base: Color(hex: "D9DBDD"))
            .brightness(scheme == .dark ? -0.15 : 0)
        }
        .padding(.horizontal, 12).padding(.top, 16).padding(.bottom, 26)
        .background {
            ZStack {
                Color(hex: "4A2D1B")
                TexFill.walnutH
                if scheme == .dark { Color.rgba("000000", 0.45) }
                VStack { LinearGradient(colors: [.rgba("000000", 0.5), .clear], startPoint: .top, endPoint: .bottom).frame(height: 6); Spacer() }
            }
            .clipped()
        }
        .padding(.horizontal, -12)   // the base runs under the rails
    }
}

/// Footer links that wrap like the site's (gap 4 x 18).
private struct FlowLinks: View {
    let items: [(String, String)]
    let open: (String) -> Void
    var body: some View {
        WrapLayout(h: 18, v: 0) {
            ForEach(items, id: \.0) { item in
                Button { open(item.1) } label: { Text(item.0).font(BRFont.body(15, .semibold)).frame(minHeight: 44) }.buttonStyle(.plain)
            }
        }
    }
}

/// Centered flow layout.
struct WrapLayout: Layout {
    var h: CGFloat = 8
    var v: CGFloat = 4
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let w = proposal.width ?? 360
        return CGSize(width: w, height: rows(w, subviews).reduce(0) { $0 + $1.h } + v * CGFloat(max(0, rows(w, subviews).count - 1)))
    }
    func placeSubviews(in b: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var y = b.minY
        for r in rows(b.width, subviews) {
            var x = b.minX + (b.width - r.w) / 2
            for i in r.idx {
                let s = subviews[i].sizeThatFits(.unspecified)
                subviews[i].place(at: CGPoint(x: x, y: y + (r.h - s.height) / 2), proposal: .unspecified)
                x += s.width + h
            }
            y += r.h + v
        }
    }
    private func rows(_ w: CGFloat, _ sv: Subviews) -> [(idx: [Int], w: CGFloat, h: CGFloat)] {
        var out: [(idx: [Int], w: CGFloat, h: CGFloat)] = []
        var cur: [Int] = [], cw: CGFloat = 0, ch: CGFloat = 0
        for i in sv.indices {
            let s = sv[i].sizeThatFits(.unspecified)
            let add = cur.isEmpty ? s.width : cw + h + s.width
            if add > w && !cur.isEmpty { out.append((cur, cw, ch)); cur = [i]; cw = s.width; ch = s.height }
            else { cur.append(i); cw = add; ch = max(ch, s.height) }
        }
        if !cur.isEmpty { out.append((cur, cw, ch)) }
        return out
    }
}

// MARK: §4a sleeves

/// A 12-inch sleeve leaning back against the wall: cover art, cardboard top edge and back, the sheen and the ring of the record inside.
struct RoomSleeve<Art: View>: View {
    var lean: Double = 5
    var perspective: CGFloat = 1400
    var name: String? = nil
    var nameSize: CGFloat = 20
    var tag: (String, Color)? = nil
    @ViewBuilder var art: () -> Art
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        GeometryReader { g in
            let s = g.size.width
            ZStack(alignment: .bottomLeading) {
                art().frame(width: s, height: s).clipped()
                // sheen and the faint ring where the record presses
                LinearGradient(stops: [.init(color: .rgba("FFFFFF", 0.18), location: 0), .init(color: .clear, location: 0.3), .init(color: .clear, location: 0.7), .init(color: .rgba("000000", 0.14), location: 1)],
                               startPoint: UnitPoint(x: 0.33, y: 0), endPoint: UnitPoint(x: 0.67, y: 1))
                Circle().strokeBorder(Color.rgba("FFFFFF", 0.09), lineWidth: s * 0.01).frame(width: s * 0.9, height: s * 0.9)
                    .frame(width: s, height: s)
                if let tag {
                    Text(tag.0).font(BRFont.body(14, .bold)).foregroundColor(.white).padding(.horizontal, 8).frame(height: 20)
                        .background(RoundedRectangle(cornerRadius: 2).fill(tag.1.mix(with: .black, by: 0.3)))
                        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading).padding(.leading, 12).padding(.top, 10)
                }
                if let name {
                    Text(name).font(BRFont.body(nameSize, .bold)).foregroundColor(.white).lineSpacing(-2)
                        .shadow(color: .black.opacity(scheme == .dark ? 0.8 : 0.5), radius: scheme == .dark ? 1.5 : 1, y: 1)
                        .padding(.horizontal, 12).padding(.bottom, 11)
                }
            }
            .frame(width: s, height: s)
            .insetRing(.rgba("000000", 0.25), radius: 1)
            .insetEdges(left: .rgba("FFFFFF", 0.2), right: .rgba("000000", 0.25), width: 2, radius: 1)
            .clipShape(RoundedRectangle(cornerRadius: 1))
            // the cardboard back showing on the right
            .background(alignment: .trailing) {
                Rectangle().fill(Color(hex: "C9BEA6")).frame(width: 3).overlay(Rectangle().strokeBorder(Color.rgba("000000", 0.2), lineWidth: 1))
                    .offset(x: 3)
            }
            // the sleeve's top edge
            .overlay(alignment: .top) {
                LinearGradient(colors: [Color(hex: "E9E2D0"), Color(hex: "B9AE96")], startPoint: .top, endPoint: .bottom)
                    .frame(width: s + 4, height: 4)
                    .clipShape(RoundedRectangle(cornerRadius: 1))
                    .transformEffect(CGAffineTransform(a: 1, b: 0, c: tan(-30 * .pi / 180), d: 1, tx: 2, ty: 0))
                    .offset(x: 1, y: -4)
            }
            .rotation3DEffect(.degrees(lean), axis: (x: 1, y: 0, z: 0), anchor: .bottom, perspective: 1 / max(1, perspective / s))
        }
        .aspectRatio(1, contentMode: .fit)
    }
}

/// The white label sleeve: "Your show here" written in blue around a record's center hole (§8).
struct WhiteLabel: View {
    var big: CGFloat = 18
    var small: CGFloat = 14
    var body: some View {
        GeometryReader { g in
            let s = g.size.width
            ZStack {
                PaperFill(tile: 400, base: Color(hex: "ECE6D6"))
                Circle().fill(RadialGradient(stops: [.init(color: Color(hex: "F4EFE2"), location: 0), .init(color: Color(hex: "F4EFE2"), location: 0.5), .init(color: Color(hex: "111111"), location: 0.51), .init(color: Color(hex: "111111"), location: 1)], center: .center, startRadius: 0, endRadius: s * 0.18))
                    .frame(width: s * 0.36, height: s * 0.36)
                    .overlay(Circle().stroke(Color.rgba("000000", 0.6), lineWidth: 2).blur(radius: 2.5).offset(y: 2).clipShape(Circle()))
                Text("Your show here").font(BRFont.body(big, .bold)).foregroundColor(Color(hex: "123A78")).rotationEffect(.degrees(-3))
                    .position(x: s / 2, y: s * 0.14 + big * 0.6)
                Text("Ask about hosting").font(BRFont.body(small, .semibold)).foregroundColor(Color(hex: "123A78")).rotationEffect(.degrees(2))
                    .position(x: s / 2, y: s * 0.86 - small * 0.6)
            }
        }
    }
}

/// Placeholder sleeve colors (geometry.ts PLACEHOLDER_BGS).
enum SleeveBG {
    static let placeholders: [[String]] = [["46463F", "1B1B18"], ["8A4C9C", "4D2259"], ["D07A38", "8E4417"], ["3B6F9E", "1F3E5E"], ["1D7850", "0F2A1D"]]
    static func gradient(_ i: Int) -> LinearGradient {
        let p = placeholders[i % placeholders.count]
        return LinearGradient(colors: [Color(hex: p[0]), Color(hex: p[1])], startPoint: UnitPoint(x: 0.25, y: 0), endPoint: UnitPoint(x: 0.75, y: 1))
    }
}

// MARK: §9 §10 plants, pots, leaning records

struct BluePotPlant: View {
    /// Height of the bay's inside, so the vine's top sits 118 pt above the shelf like the site.
    var height: CGFloat = 192
    var body: some View {
        let plantH: CGFloat = 200 * 684 / 240
        ZStack(alignment: .topLeading) {
            // The site's .pot.pot-blue: a 96 x 74 box at left 12 on the floor, the photo drawn "contain, center bottom" inside it.
            Image("room_pot_blue").resizable().scaledToFit()
                .frame(width: 96, height: 74, alignment: .bottom)
                .cssShadow(.rgba("000000", 0.45), x: 2, y: 4, blur: 4)
                .position(x: 12 + 48, y: height - 37)
            // The pothos: left -40, top 118 above the floor, 200 wide, in front of the pot.
            Image("room_pothos_small").resizable().frame(width: 200, height: plantH)
                .modifier(ClubTint(index: 0, opacity: 0.6))   // site PlantTint: leaves take the album color
                .position(x: -40 + 100, y: height - 118 + plantH / 2)
        }
        .frame(width: 120, height: height)
        .accessibilityHidden(true)
    }
}

struct LeaningRecords: View {
    private let colors = ["24563E", "F2C08F", "3E7A56", "E8A46A", "7FAE84", "F6D7B0"]   // greens and light oranges (Ryan, Dec 23)
    var body: some View {
        let deg = 7.0, th = deg * .pi / 180, w: CGFloat = 6, W: CGFloat = 80
        let last = W + 1 - 180 * CGFloat(sin(th))
        ZStack(alignment: .bottomLeading) {
            ForEach(colors.indices, id: \.self) { i in
                let h: CGFloat = 176 + CGFloat(i % 3) * 2
                let x = last - w - CGFloat(colors.count - 1 - i) * w / CGFloat(cos(th))
                Rectangle().fill(Color(hex: colors[i]))
                    .insetEdges(left: .rgba("FFFFFF", 0.25), right: .rgba("000000", 0.45))
                    .clipShape(UnevenRoundedRectangle(topLeadingRadius: 1, topTrailingRadius: 1))
                    .frame(width: w, height: h)
                    .rotationEffect(.degrees(deg), anchor: .bottomTrailing)
                    .offset(x: x)
            }
        }
        .frame(width: W, height: 180, alignment: .bottomLeading)
        .accessibilityHidden(true)
    }
}


/// True inside a paper sheet: cards drawn there become ruled boxes on the paper instead of a second card (the site's `.paper .box`).
private struct OnPaperKey: EnvironmentKey { static let defaultValue = false }
extension EnvironmentValues {
    var onPaper: Bool {
        get { self[OnPaperKey.self] }
        set { self[OnPaperKey.self] = newValue }
    }
}

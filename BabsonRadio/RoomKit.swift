import SwiftUI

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
        ZStack {
            Color(hex: "4A2D1B")
            TexFill.walnutV()
            if scheme == .dark { Color.rgba("000000", 0.5) }
            BayWall().padding(.horizontal, 12)
        }
        .ignoresSafeArea()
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

/// Featured shows on a shelf: sleeves two to a row (three from 700 wide), the white label last (spec §8).
struct FeaturedSleeves: View {
    let inner: CGFloat
    var onOpen: (ShowItem) -> Void
    @ObservedObject private var shows = ShowsManager.shared

    var body: some View {
        let cols = inner >= 648 ? 3 : 2
        let n = cols == 3 ? 6 : 4
        let pool = shows.shows.filter(\.isFeatured).isEmpty ? shows.shows : shows.shows.filter(\.isFeatured)
        let real = Array(pool.prefix(n - 1))
        let leans: [Double] = [6, 4, 7, 5, 4, 6]
        let side = (inner - CGFloat(cols - 1) * 14) / CGFloat(cols)
        LazyVGrid(columns: Array(repeating: GridItem(.fixed(side), spacing: 14), count: cols), spacing: 14) {
            ForEach(0..<n, id: \.self) { i in
                Group {
                    if i < real.count {
                        let s = real[i]
                        Button { onOpen(s) } label: {
                            RoomSleeve(lean: leans[i % 6], perspective: 900, name: s.name, nameSize: 16) {
                                ZStack {
                                    SleeveBG.gradient(i)
                                    AsyncImage(url: URL(string: s.artworkURL)) { img in img.resizable().scaledToFill() } placeholder: { Color.clear }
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

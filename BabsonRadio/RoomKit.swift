import SwiftUI

// MARK: - Room pages (mockup groups C, D, E)
// Every tab except Live is the same wall: green back panel between two walnut rails, a paper sheet on each shelf bay.
// RoomPage is the scrolling wall, RoomSheet is one bay with a paper sheet and the shelf under it.

enum RoomInk {
    /// Paper keeps its brightness at night, so text on paper uses these fixed colors, not the light/dark ones.
    static let ink = Color(hex: "1A1710")
    static let sub = Color(hex: "6A6258")
    static let green = Color(hex: "0B6B47")
    static let red = Color(hex: "B3261E")
}

struct RoomPage<Content: View>: View {
    @ViewBuilder var content: () -> Content
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        GeometryReader { geo in
            let rail: CGFloat = 10
            ScrollView(showsIndicators: false) {
                VStack(spacing: 0) { content() }
                    .frame(width: geo.size.width - rail * 2)
                    .padding(.horizontal, rail)
                    .background(alignment: .leading) { railView.frame(width: rail) }
                    .background(alignment: .trailing) { railView.frame(width: rail) }
            }
            .background(RoomWall().ignoresSafeArea())
        }
    }

    private var railView: some View {
        ZStack {
            Image(RoomTex.walnutV).resizable(resizingMode: .tile)
            Color.black.opacity(scheme == .dark ? 0.35 : 0)
        }
        .ignoresSafeArea()
    }
}

/// One bay: a paper sheet on the wall with a shelf under it.
struct RoomSheet<Content: View>: View {
    var width: CGFloat = 1
    @ViewBuilder var content: () -> Content

    var body: some View {
        VStack(spacing: 0) {
            // Paper stays bright at night, so everything on it is drawn with the light colors.
            content()
                .environment(\.colorScheme, .light)
                .padding(16)
                .frame(maxWidth: .infinity, alignment: .leading)
                .roomPaper()
                .padding(.horizontal, 14).padding(.vertical, 22)
                .frame(maxWidth: .infinity)
                .background(RoomWall())
            RoomShelf()
        }
    }
}

/// The wall with a walnut rail down each side, for full-screen flows (sign-in, welcome, setup).
struct RoomBackdrop: View {
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        ZStack {
            RoomWall()
            HStack(spacing: 0) {
                rail
                Spacer(minLength: 0)
                rail
            }
        }
        .ignoresSafeArea()
    }
    private var rail: some View {
        ZStack {
            Image(RoomTex.walnutV).resizable(resizingMode: .tile)
            Color.black.opacity(scheme == .dark ? 0.35 : 0)
        }
        .frame(width: 10)
    }
}

/// One bay with dark cards straight on the wall (no paper): everything inside is drawn with the dark colors.
struct RoomDarkBay<Content: View>: View {
    @ViewBuilder var content: () -> Content

    var body: some View {
        VStack(spacing: 0) {
            content()
                .environment(\.colorScheme, .dark)
                .padding(16)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(RoomWall())
            RoomShelf()
        }
    }
}

/// The site's checkbox: a square with a green tick.
struct RoomCheck: View {
    let title: String
    @Binding var isOn: Bool
    var body: some View {
        Button { isOn.toggle() } label: {
            HStack(spacing: 8) {
                Image(systemName: isOn ? "checkmark.square" : "square").font(.system(size: 20))
                Text(title).font(BRFont.body(15, .regular))
            }
            .foregroundColor(RoomInk.ink).frame(minHeight: 44)
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(.isToggle)
        .accessibilityValue(isOn ? "On" : "Off")
    }
}

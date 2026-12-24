import SwiftUI

// MARK: - The record player and the receiver (spec §4b, §4c)
// Drawn at the site's size (580 x 264 pt) and scaled to the space, like the site's <Scaled w={580} h={264}>.

/// Shows a fixed-size room part at the width there is.
struct RoomScaled<Content: View>: View {
    let w: CGFloat
    let h: CGFloat
    var maxScale: CGFloat = 1
    @ViewBuilder var content: () -> Content
    var body: some View {
        GeometryReader { g in
            let k = min(maxScale, g.size.width / w)
            content().frame(width: w, height: h, alignment: .topLeading)
                .scaleEffect(k, anchor: .topLeading)
                .frame(width: g.size.width, height: h * k, alignment: .topLeading)
        }
        .aspectRatio(w / h, contentMode: .fit)
    }
}

/// The sleeve and the rig on the hero shelf: the sleeve at 62% width on the left, the rig riding up 54 pt over its bottom (§4).
struct HeroRig: View {
    /// Inside width of the bay.
    let width: CGFloat
    let art: Image
    let playing: Bool
    let buffering: Bool
    let canPlay: Bool
    var readout: String
    var onPlay: () -> Void
    var skip: RigSkip
    /// Tapping the cover opens the album sleeve (tracks and credits).
    var onSleeve: () -> Void = {}
    /// Show the "Tap for album info" tag (until the sleeve is opened once).
    var hint = false
    /// Changes with each new song: the cover lifts once to remind people it opens.
    var liftKey = ""
    @State private var lifted = false
    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Button(action: onSleeve) {
                    RoomSleeve(lean: 5) { art.resizable().scaledToFill() }
                        .frame(width: width * 0.62, height: width * 0.62)
                        .overlay(alignment: .bottomTrailing) { if hint { SleeveHintTag().offset(x: 10, y: -width * 0.2) } }
                }
                .buttonStyle(SleeveLiftStyle())
                .offset(y: lifted ? -8 : 0)
                .accessibilityLabel("Album info and credits")
                .onChange(of: liftKey) { _, _ in
                    withAnimation(.easeOut(duration: 0.25)) { lifted = true }
                    withAnimation(.easeIn(duration: 0.35).delay(0.6)) { lifted = false }
                }
                Spacer(minLength: 0)
            }
            .zIndex(0)
            RoomScaled(w: 580, h: 264) {
                ZStack(alignment: .topLeading) {
                    RoomTurntable(art: art, playing: playing).offset(x: 70, y: 0)
                    ReceiverLid().offset(x: 0, y: 133)
                    RoomReceiver(playing: playing, buffering: buffering, canPlay: canPlay, readout: readout, onPlay: onPlay, skip: skip)
                        .offset(x: 0, y: 145)
                }
            }
            .frame(width: width, height: width * 264 / 580)
            .padding(.top, -54)
            .zIndex(1)
        }
        .frame(width: width)
    }
}

/// What the Skip key shows and does (from SkipModel).
struct RigSkip {
    var label = "Skip"
    var mine = false
    var enabled = true
    var action: () -> Void = {}
}

// MARK: §4b turntable

struct RoomTurntable: View {
    let art: Image
    let playing: Bool
    @State private var angle: Double = 0          // where the record stopped
    @State private var spinStart: Date? = nil     // when it last started turning
    @State private var held = false
    @State private var dragAngle: Double? = nil
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        ZStack(alignment: .topLeading) {
            // the deck, seen at a steep angle
            deck
                .frame(width: 440, height: 352)
                .rotation3DEffect(.degrees(78), axis: (x: 1, y: 0, z: 0), anchor: .bottom, perspective: 440 / 6000)
                .offset(y: 133 - 54 - 352)
            // the front panel and feet
            front.offset(y: 133 - 54)
            if held {
                Text("Let go to play").font(BRFont.body(13, .semibold)).foregroundColor(Color(hex: "F3EFE2"))
                    .padding(.horizontal, 10).padding(.vertical, 4)
                    .background(RoundedRectangle(cornerRadius: 4).fill(Color.rgba("140C04", 0.88)))
                    .frame(width: 440).offset(y: -34)
            }
        }
        .frame(width: 440, height: 133, alignment: .topLeading)
        .onAppear { setSpinning(playing) }
        .onChange(of: playing) { _, on in setSpinning(on) }
    }

    private var deck: some View {
        ZStack(alignment: .topLeading) {
            ZStack { Color(hex: "3A2216"); TexFill.walnutV(height: 900) }
                .insetRing(.rgba("000000", 0.4), 1.5, radius: 6)
                .insetEdges(top: .rgba("FFE2BE", 0.12), bottom: .rgba("FFE2BE", 0.35), width: 2, radius: 6)
                .clipShape(RoundedRectangle(cornerRadius: 6))
            platter.frame(width: 308, height: 308).offset(x: 22, y: 22)
            record.frame(width: 300, height: 300).offset(x: 26, y: 26)
            glare.frame(width: 300, height: 300).offset(x: 26, y: 26).allowsHitTesting(false)
            // speed knob and arm rest
            Circle().fill(RadialGradient(colors: [Color(hex: "E2E4E6"), Color(hex: "6D7074")], center: UnitPoint(x: 0.4, y: 0.35), startRadius: 0, endRadius: 13))
                .frame(width: 18, height: 18).offset(x: 395, y: 309)
            Capsule().fill(LinearGradient(colors: [Color(hex: "2A2B2D"), Color(hex: "8A8D91"), Color(hex: "2A2B2D")], startPoint: .leading, endPoint: .trailing))
                .frame(width: 6, height: 26).offset(x: 352, y: 92)
            arm(shadow: true).offset(x: 9, y: 12)
            arm(shadow: false)
        }
    }

    private var platter: some View {
        ZStack {
            Circle().fill(AngularGradient(stops: strobeStops, center: .center))
            Circle().fill(RadialGradient(stops: [.init(color: Color(hex: "1A1A1A"), location: 0), .init(color: Color(hex: "1A1A1A"), location: 0.6), .init(color: Color(hex: "0D0D0D"), location: 0.61), .init(color: Color(hex: "0D0D0D"), location: 1)], center: .center, startRadius: 0, endRadius: 147))
                .padding(7)
        }
        .overlay(Circle().stroke(Color(hex: "3E4042"), lineWidth: 1))
        .cssShadow(.rgba("000000", 0.6), y: 3, blur: 4)
    }

    private var strobeStops: [Gradient.Stop] {
        var s: [Gradient.Stop] = []
        for i in 0..<90 {
            let a = Double(i) / 90, b = (Double(i) + 0.5) / 90
            s.append(.init(color: Color(hex: "D9DBDD"), location: a)); s.append(.init(color: Color(hex: "D9DBDD"), location: b))
            s.append(.init(color: Color(hex: "8D9094"), location: b)); s.append(.init(color: Color(hex: "8D9094"), location: (Double(i) + 1) / 90))
        }
        return s
    }

    private var record: some View {
        TimelineView(.animation(paused: spinStart == nil)) { t in
            let a = spin(at: t.date)
            ZStack {
                Image("room_record_photo").resizable().scaledToFill()
                Rectangle().fill(Color.rgba("FFFFFF", 0.05)).frame(width: 2, height: 30).offset(y: -120)
                art.resizable().scaledToFill().frame(width: 114, height: 114).clipShape(Circle())
                    .overlay(Circle().stroke(Color.rgba("000000", 0.6), lineWidth: 2))
                Circle().fill(RadialGradient(stops: [.init(color: .white, location: 0), .init(color: Color(hex: "9A9A95"), location: 0.6), .init(color: Color(hex: "444444"), location: 1)], center: UnitPoint(x: 0.35, y: 0.3), startRadius: 0, endRadius: 7))
                    .frame(width: 10, height: 10).cssShadow(.rgba("000000", 0.6), y: 1, blur: 2)
            }
            .clipShape(Circle())
            .overlay(Circle().strokeBorder(Color(hex: "050505"), lineWidth: 2))
            .rotationEffect(.degrees(a))
        }
        .cssShadow(.rgba("000000", 0.5), y: 1, blur: 2)
        .contentShape(Circle())
        .gesture(scratch)
        .accessibilityLabel("The record")
        .accessibilityHint("Hold to stop it, drag to scratch")
    }

    /// 33⅓ rpm: one turn every 1.8 s while playing.
    private func spin(at d: Date) -> Double {
        if let drag = dragAngle { return drag }
        guard let st = spinStart else { return angle }
        return angle + d.timeIntervalSince(st) * 360 / 1.8
    }

    private func setSpinning(_ on: Bool) {
        let now = Date()
        angle = spin(at: now).truncatingRemainder(dividingBy: 360)
        spinStart = on && !reduceMotion ? now : nil
    }

    private var scratch: some Gesture {
        DragGesture(minimumDistance: 0)
            .onChanged { v in
                if !held { setSpinning(false); held = true; AudioPlayerManager.shared.holdMute(true); UIImpactFeedbackGenerator(style: .light).impactOccurred() }
                let c = CGPoint(x: 150, y: 150)
                let a0 = atan2(v.startLocation.y - c.y, v.startLocation.x - c.x)
                let a1 = atan2(v.location.y - c.y, v.location.x - c.x)
                dragAngle = angle + (a1 - a0) * 180 / .pi
            }
            .onEnded { _ in
                if let d = dragAngle { angle = d }
                dragAngle = nil; held = false
                setSpinning(playing)
                AudioPlayerManager.shared.holdMute(false)
            }
    }

    private var glare: some View {
        Circle().fill(AngularGradient(stops: [
            .init(color: .clear, location: 0), .init(color: .rgba("FFFFFF", 0.16), location: 18 / 360), .init(color: .clear, location: 40 / 360),
            .init(color: .clear, location: 180 / 360), .init(color: .rgba("FFFFFF", 0.10), location: 198 / 360), .init(color: .clear, location: 222 / 360), .init(color: .clear, location: 1),
        ], center: .center, angle: .degrees(300 - 90)))
        .mask(Circle().strokeBorder(Color.black, lineWidth: 150 * 0.79))
    }

    /// The tone arm from its pivot at (392, 56): -2° at rest, 31.8° on the record, swinging in 1.2 s.
    private func arm(shadow: Bool) -> some View {
        let on = playing
        return ZStack(alignment: .top) {
            if shadow {
                Capsule().fill(Color.rgba("000000", 0.45)).frame(width: 10, height: 236).blur(radius: 4).offset(y: -6)
            } else {
                // counterweight behind the pivot
                RoundedRectangle(cornerRadius: 4).fill(LinearGradient(colors: [Color(hex: "26272A"), Color(hex: "6A6C70"), Color(hex: "1C1D1F")], startPoint: .leading, endPoint: .trailing))
                    .frame(width: 22, height: 30).offset(y: -50)
                // tube
                Capsule().fill(LinearGradient(stops: [.init(color: Color(hex: "6F7276"), location: 0), .init(color: Color(hex: "F2F3F4"), location: 0.42), .init(color: Color(hex: "A5A8AC"), location: 0.6), .init(color: Color(hex: "55585C"), location: 1)], startPoint: .leading, endPoint: .trailing))
                    .frame(width: 8, height: 206).offset(y: -6)
                // pivot
                Circle().fill(RadialGradient(colors: [Color(hex: "F6F7F8"), Color(hex: "74787E")], center: UnitPoint(x: 0.4, y: 0.35), startRadius: 0, endRadius: 16))
                    .frame(width: 26, height: 26).offset(y: -13)
                    .cssShadow(.rgba("000000", 0.5), y: 2, blur: 4)
                // headshell
                UnevenRoundedRectangle(topLeadingRadius: 3, bottomLeadingRadius: 5, bottomTrailingRadius: 5, topTrailingRadius: 3)
                    .fill(LinearGradient(colors: [Color(hex: "2B2C2E"), Color(hex: "5A5C60"), Color(hex: "1D1E20")], startPoint: .leading, endPoint: .trailing))
                    .frame(width: 24, height: 34)
                    .rotationEffect(.degrees(16), anchor: .top)
                    .offset(y: 196)
            }
        }
        .frame(width: 30, height: 0, alignment: .top)
        .rotationEffect(.degrees(on ? 31.8 : -2), anchor: .top)
        .animation(reduceMotion ? nil : .timingCurve(0.45, 0.05, 0.3, 1, duration: 1.2), value: on)
        .offset(x: 392 - 15, y: 56)
        .allowsHitTesting(false)
    }

    private var front: some View {
        ZStack(alignment: .bottom) {
            HStack {
                Spacer()
                Text("Babson Sound").font(BRFont.body(12, .bold)).foregroundColor(Color(hex: "141516"))
                    .padding(.horizontal, 8).frame(height: 18).alu(radius: 2)
            }
            .padding(.horizontal, 16)
            .frame(width: 440, height: 54)
            .background {
                ZStack {
                    Color(hex: "3A2216"); TexFill.walnutH
                    LinearGradient(stops: [.init(color: .rgba("FFE8C8", 0.38), location: 0), .init(color: .rgba("FFE8C8", 0.1), location: 0.04), .init(color: .clear, location: 0.3), .init(color: .rgba("000000", 0.25), location: 1)], startPoint: .top, endPoint: .bottom)
                }
            }
            .clipShape(UnevenRoundedRectangle(bottomLeadingRadius: 4, bottomTrailingRadius: 4))
            HStack {
                foot; Spacer(); foot
            }
            .padding(.horizontal, 30)
            .offset(y: 9)
        }
        .frame(width: 440, height: 54)
    }

    private var foot: some View {
        UnevenRoundedRectangle(bottomLeadingRadius: 6, bottomTrailingRadius: 6)
            .fill(LinearGradient(colors: [Color(hex: "2B2B2C"), Color(hex: "0E0E0F")], startPoint: .top, endPoint: .bottom))
            .frame(width: 46, height: 10)
    }
}

// MARK: §4c lid and receiver

struct ReceiverLid: View {
    var body: some View {
        ZStack {
            Color(hex: "1D1E20")
            HStack(spacing: 2) { ForEach(0..<194, id: \.self) { _ in Color.rgba("FFFFFF", 0.04).frame(width: 1) } }
            LinearGradient(colors: [.rgba("FFFFFF", 0.1), .rgba("000000", 0.35)], startPoint: .top, endPoint: .bottom)
        }
        .insetEdges(top: .rgba("FFFFFF", 0.18))
        .frame(width: 580, height: 12)
        .clipShape(LidShape())
    }
    private struct LidShape: Shape {
        func path(in r: CGRect) -> Path {
            Path { p in p.move(to: CGPoint(x: 10, y: 0)); p.addLine(to: CGPoint(x: r.maxX - 10, y: 0)); p.addLine(to: CGPoint(x: r.maxX, y: r.maxY)); p.addLine(to: CGPoint(x: 0, y: r.maxY)); p.closeSubpath() }
        }
    }
}

struct RoomReceiver: View {
    let playing: Bool
    let buffering: Bool
    let canPlay: Bool
    let readout: String
    let onPlay: () -> Void
    let skip: RigSkip
    @ObservedObject private var vol = SystemVolume.shared
    @Environment(\.colorScheme) private var scheme
    @State private var dragStart: Double? = nil
    @State private var eq = EQSim()

    private var night: Bool { scheme == .dark }
    private var engColor: Color { night ? Color(hex: "F1EAD8") : Color(hex: "D6D8DA") }

    var body: some View {
        HStack(spacing: 12) {
            knobColumn
            dial
            Spacer(minLength: 0)
            keys
        }
        .padding(.horizontal, 14)
        .frame(maxHeight: .infinity)
        .alu(dark: true, radius: 2)
        .overlay(CornerScrews(inset: 4, angles: [30, 80, 120, 30]))
        .padding(.horizontal, 10).padding(.top, 7).padding(.bottom, 9)
        .frame(width: 580, height: 118)
        .background(
            RoundedRectangle(cornerRadius: 4).fill(LinearGradient(colors: [Color(hex: "232426"), Color(hex: "0F1011")], startPoint: .top, endPoint: .bottom))
                .insetEdges(top: .rgba("FFFFFF", 0.18), radius: 4)
                .overlay(RoundedRectangle(cornerRadius: 4).stroke(Color(hex: "050506"), lineWidth: 1))
        )
    }

    // volume
    private var knobColumn: some View {
        VStack(spacing: 6) {
            ZStack {
                Canvas { c, s in
                    let ctr = CGPoint(x: s.width / 2, y: s.height / 2)
                    for i in 0...18 {
                        let a = (-135 + Double(i) * 15 - 90) * .pi / 180
                        var p = Path()
                        p.move(to: CGPoint(x: ctr.x + cos(a) * 45, y: ctr.y + sin(a) * 45))
                        p.addLine(to: CGPoint(x: ctr.x + cos(a) * 48, y: ctr.y + sin(a) * 48))
                        c.stroke(p, with: .color(night ? Color.roomLamp.mix(with: .white, by: 0.2) : .rgba("DCDEE0", 0.55)), lineWidth: 1.3)
                    }
                }
                .frame(width: 98, height: 98)
                .shadow(color: night ? .roomLamp : .clear, radius: 1)
                knob
            }
            .frame(width: 80, height: 80)
            Text("Volume").font(BRFont.body(14, .bold)).foregroundColor(engColor)
                .shadow(color: night ? .rgba("FFB36B", 0.7) : .rgba("000000", 0.6), radius: night ? 3 : 0, y: night ? 0 : -1)
        }
    }

    private var knob: some View {
        ZStack {
            Circle().fill(AngularGradient(stops: [
                .init(color: Color(hex: "3A3B3E"), location: 0), .init(color: Color(hex: "6C6E72"), location: 0.12), .init(color: Color(hex: "2A2B2D"), location: 0.25),
                .init(color: Color(hex: "5A5C60"), location: 0.38), .init(color: Color(hex: "232426"), location: 0.5), .init(color: Color(hex: "646669"), location: 0.62),
                .init(color: Color(hex: "2D2E31"), location: 0.75), .init(color: Color(hex: "707276"), location: 0.88), .init(color: Color(hex: "3A3B3E"), location: 1),
            ], center: .center, angle: .degrees(-90)))
            Circle().fill(RadialGradient(colors: [.rgba("FFFFFF", 0.28), .clear], center: UnitPoint(x: 0.45, y: 0.32), startRadius: 0, endRadius: 22))
            RoundedRectangle(cornerRadius: 2).fill(night ? Color.white : Color(hex: "E9EAEB"))
                .frame(width: 4, height: 18)
                .shadow(color: night ? .roomLamp : .rgba("FFFFFF", 0.4), radius: night ? 3 : 1)
                .offset(y: -40 + 7 + 9)
                .rotationEffect(.degrees(-135 + vol.level * 270))
        }
        .frame(width: 80, height: 80)
        .overlay(Circle().stroke(Color(hex: "0A0A0B"), lineWidth: 2))
        .background(Circle().fill(Color(hex: "8D9094")).padding(-3))
        .background(Circle().fill(Color(hex: "1A1B1C")).padding(-5))
        .cssShadow(.rgba("000000", 0.6), y: 5, blur: 7)
        .contentShape(Circle())
        .gesture(DragGesture(minimumDistance: 0)
            .onChanged { v in
                if dragStart == nil { dragStart = vol.level }
                let next = min(1, max(0, (dragStart ?? 0) - v.translation.height / 160))
                if Int(next * 17) != Int(vol.level * 17) { UISelectionFeedbackGenerator().selectionChanged() }
                vol.set(next)
            }
            .onEnded { _ in dragStart = nil })
        .accessibilityElement()
        .accessibilityLabel("Volume")
        .accessibilityValue(volLabel)
        .accessibilityAdjustableAction { d in vol.set(min(1, max(0, vol.level + (d == .increment ? 1 : -1) / 17))) }
    }

    /// The site shows the knob in dB; the phone's knob is its system volume, shown on the same -12 to 0 dB scale.
    private var volLabel: String {
        if vol.level <= 0.001 { return "Off" }
        let d = Int((-12 + vol.level * 12).rounded())
        return "\(d) dB"
    }

    // green screen
    private var dial: some View {
        VStack(spacing: 5) {
            HStack {
                Text(readout).lineLimit(1)
                Spacer(minLength: 6)
                Text(volLabel).monospacedDigit()
            }
            .font(BRFont.body(13, .bold))
            .foregroundColor(Color(hex: "8FF0B6"))
            .shadow(color: .rgba("50FFA0", 0.6), radius: 3)
            .opacity(night ? 0.85 : 1)
            TimelineView(.animation(paused: !playing && eq.idle)) { t in
                Canvas { c, s in
                    eq.step(t.date, playing: playing)
                    let n = eq.lv.count, gap: CGFloat = 2
                    let cw = (s.width - gap * CGFloat(n - 1)) / CGFloat(n)
                    let segs = Int(s.height / 5)
                    for i in 0..<n {
                        let x = CGFloat(i) * (cw + gap)
                        for k in 0..<segs {
                            let y = s.height - CGFloat(k + 1) * 5 + 2
                            let f = Double(k + 1) / Double(segs)
                            let lit = f <= eq.lv[i]
                            let col: Color = f > 0.88 ? Color(hex: "FF5A3C") : f > 0.7 ? Color(hex: "F2C94C") : Color(hex: "8FF0B6")
                            c.fill(Path(CGRect(x: x, y: y, width: cw, height: 3)), with: .color(lit ? col.opacity(night ? 0.6 : 1) : Color(hex: "8FF0B6").opacity(0.12)))
                        }
                        let py = s.height - CGFloat(eq.pk[i]) * s.height
                        if eq.pk[i] > 0.02 { c.fill(Path(CGRect(x: x, y: py, width: cw, height: 3)), with: .color(Color(hex: "C8FFE0"))) }
                    }
                }
                .shadow(color: .rgba("50FFA0", night ? 0.5 : 0.75), radius: 1.5)
            }
        }
        .padding(.horizontal, 8).padding(.vertical, 6)
        .frame(width: 168, height: 70)
        .background {
            ZStack {
                Color(hex: "06100B")
                Image("hw_glass").resizable().scaledToFill()
                Color.rgba("06140D", 0.86)
                RadialGradient(colors: [.rgba("3EE695", 0.16), .clear], center: UnitPoint(x: 0.5, y: 0.7), startRadius: 0, endRadius: 140)
            }
        }
        .overlay {
            ZStack {
                LinearGradient(stops: [.init(color: .rgba("FFFFFF", 0.13), location: 0), .init(color: .rgba("FFFFFF", 0.06), location: 0.3), .init(color: .clear, location: 0.42)], startPoint: UnitPoint(x: 0, y: 0.2), endPoint: UnitPoint(x: 1, y: 0.8))
                Canvas { c, s in
                    var y: CGFloat = 0; while y < s.height { c.fill(Path(CGRect(x: 0, y: y, width: s.width, height: 1)), with: .color(.rgba("000000", 0.32))); y += 3 }
                    var x: CGFloat = 0; while x < s.width { c.fill(Path(CGRect(x: x, y: 0, width: 1, height: s.height)), with: .color(.rgba("000000", 0.32))); x += 3 }
                }
            }
            .allowsHitTesting(false)
        }
        .clipShape(RoundedRectangle(cornerRadius: 6))
        .overlay(RoundedRectangle(cornerRadius: 6).stroke(Color.rgba("000000", 0.95), lineWidth: 3).blur(radius: 3).clipShape(RoundedRectangle(cornerRadius: 6)))
        .background(RoundedRectangle(cornerRadius: 8).fill(Color(hex: "121210")).padding(-2))
        .background(RoundedRectangle(cornerRadius: 9).fill(Color(hex: "4A4A44")).padding(-3))
    }

    // play and skip
    private var keys: some View {
        Grid(horizontalSpacing: 10, verticalSpacing: 4) {
            GridRow { LED(on: playing, green: true); LED(on: skip.mine, green: false) }
            GridRow {
                Button { UIImpactFeedbackGenerator(style: .medium).impactOccurred(); onPlay() } label: {
                    Group {
                        if buffering { ProgressView().tint(.white) }
                        else { Image(systemName: playing ? "pause.fill" : "play.fill").font(.system(size: 30, weight: .bold)) }
                    }
                }
                .buttonStyle(PianoKeyStyle(on: playing))
                .disabled(!canPlay).opacity(canPlay ? 1 : 0.5)
                .accessibilityLabel(playing ? "Pause" : "Play")
                Button { UIImpactFeedbackGenerator(style: .medium).impactOccurred(); skip.action() } label: {
                    Image(systemName: "forward.end.fill").font(.system(size: 27, weight: .bold))
                }
                .buttonStyle(PianoKeyStyle(on: skip.mine))
                .disabled(!skip.enabled || skip.mine).opacity(skip.enabled ? 1 : 0.5)
                .accessibilityLabel(skip.mine ? "You asked to skip this song" : "Ask to skip this song")
            }
            GridRow {
                Text(buffering ? "Loading" : playing ? "Pause" : "Play")
                Text(skip.label)
            }
            .font(BRFont.body(14, .bold)).foregroundColor(engColor)
            .shadow(color: night ? .rgba("FFB36B", 0.7) : .rgba("000000", 0.6), radius: night ? 3 : 0, y: night ? 0 : -1)
        }
    }
}

/// The steel piano key (`.pkey`): 74 x 40, drops 3 pt when pressed or on.
struct PianoKeyStyle: ButtonStyle {
    var on = false
    @Environment(\.colorScheme) private var scheme
    func makeBody(configuration: Configuration) -> some View {
        let down = on || configuration.isPressed
        return configuration.label
            .foregroundColor(scheme == .dark ? .white : Color(hex: "E6E7E8"))
            .shadow(color: scheme == .dark ? .roomLamp : .clear, radius: 2)
            .frame(width: 112, height: 56)   // Ryan, Dec 15: bigger Pause and Skip, smaller EQ
            .background {
                ZStack {
                    Color(hex: "2D2E30")
                    TexFill(tex: .steel, tile: 300).blendMode(.multiply)
                    LinearGradient(stops: [.init(color: .rgba("FFFFFF", 0.16), location: 0), .init(color: .clear, location: 0.45), .init(color: .rgba("000000", 0.3), location: 1)], startPoint: .top, endPoint: .bottom)
                }
            }
            .insetEdges(top: down ? nil : .rgba("FFFFFF", 0.28), radius: 3)
            .overlay(RoundedRectangle(cornerRadius: 3).stroke(Color.rgba("000000", down ? 0.5 : 0), lineWidth: 2).blur(radius: 1.5).clipShape(RoundedRectangle(cornerRadius: 3)))
            .clipShape(RoundedRectangle(cornerRadius: 3))
            .background(RoundedRectangle(cornerRadius: 3).fill(Color(hex: "050506")).offset(y: down ? 0 : 3))
            .cssShadow(.rgba("000000", 0.5), y: down ? 1 : 4, blur: down ? 2 : 5)
            .offset(y: down ? 3 : 0)
            .animation(.easeOut(duration: 0.06), value: down)
    }
}

struct LED: View {
    let on: Bool
    var green = true
    var body: some View {
        let c = green ? Color(hex: "4DFF9E") : Color(hex: "FF5A3C")
        Circle().fill(on ? c : Color(hex: "2A1310"))
            .frame(width: 6, height: 6)
            .shadow(color: on ? c.opacity(0.7) : .clear, radius: 4)
            .accessibilityHidden(true)
    }
}

/// The receiver's equalizer when there is no real audio data: a port of the site's useSimEq (beat, snare, hi-hat, wobble, peaks).
final class EQSim {
    var lv = [Double](repeating: 0, count: 16)
    var pk = [Double](repeating: 0, count: 16)
    private var hold = [Double](repeating: 0, count: 16)
    private var wob = [Double](repeating: 0, count: 16)
    private var last: Date? = nil
    private var t: Double = 0
    var idle = true

    func step(_ now: Date, playing: Bool) {
        let dt = min(0.1, now.timeIntervalSince(last ?? now)); last = now
        t += dt
        let beat = (t * 2.05).truncatingRemainder(dividingBy: 1), kick = exp(-beat * 9)
        let snare = exp(-((t * 2.05 + 0.5).truncatingRemainder(dividingBy: 1)) * 12) * (Int(t * 2.05) % 2 == 1 ? 1 : 0.35)
        let hat = exp(-(t * 8.2).truncatingRemainder(dividingBy: 1) * 18)
        var any = false
        let n = lv.count
        for i in 0..<n {
            let f = Double(i) / Double(max(1, n - 1))
            wob[i] = (wob[i] + (Double.random(in: 0..<1) - 0.5) * 0.18) * 0.92
            var target = (0.62 - 0.32 * f) + 0.35 * kick * max(0, 1 - f * 3) + 0.3 * snare * exp(-pow((f - 0.45) / 0.18, 2)) + 0.44 * hat * max(0, f - 0.55) + wob[i]
            target = playing ? max(0.03, min(0.97, target)) : 0
            lv[i] += (target - lv[i]) * (target > lv[i] ? 0.55 : 0.09)
            if lv[i] >= pk[i] { pk[i] = lv[i]; hold[i] = 0.45 }
            else { hold[i] -= dt; if hold[i] < 0 { pk[i] = max(lv[i], pk[i] - dt * 0.6) } }
            if lv[i] > 0.005 || pk[i] > 0.005 { any = true }
        }
        idle = !playing && !any
    }
}

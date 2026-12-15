package com.babsonradio.app.ui.room

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.wrapContentSize
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.GenericShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.draw.scale
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.Shadow
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.babsonradio.app.R
import com.babsonradio.app.ui.HeadFont
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow

/*
 * Live hero: sleeve, record player, lid and receiver. Every number is from /mnt/project-files/design/room-native-spec.md sections 3 and 4.
 */

// ---------- aluminum (section 3) ----------

/** .alu: light brushed aluminum with its bevel edges and drop. */
fun Modifier.alu(steel: Brush, radius: Dp = 2.dp, base: Color = Color(0xFFC4C6C8)): Modifier = this
    .shadow(2.dp, RoundedCornerShape(radius))
    .clip(RoundedCornerShape(radius)).background(base).background(steel)
    .drawWithContent {
        drawRect(Brush.verticalGradient(0f to Color.White.copy(.55f), .45f to Color.White.copy(.08f), .55f to Color.Black.copy(.10f), 1f to Color.White.copy(.25f)))
        drawContent()
        val px = 1.dp.toPx()
        drawRect(Color.White.copy(.85f), size = Size(size.width, px))
        drawRect(Color.Black.copy(.35f), Offset(0f, size.height - px), Size(size.width, px))
        drawRect(Color.White.copy(.4f), size = Size(px, size.height))
        drawRect(Color.Black.copy(.2f), Offset(size.width - px, 0f), Size(px, size.height))
    }

val AluText = Color(0xFF2A2C2E)
val AluTextStyle = TextStyle(color = AluText, shadow = Shadow(Color.White.copy(.6f), Offset(0f, 1f), 0f))

/** .screw: a slotted screw head. */
@Composable
fun Screw(modifier: Modifier = Modifier, size: Dp = 6.dp, angle: Float = 30f) {
    Canvas(modifier.size(size)) {
        val r = this.size.minDimension / 2
        drawCircle(Brush.radialGradient(listOf(Color(0xFFF4F5F6), Color(0xFF7D8084)), Offset(r * .7f, r * .6f), r * 1.4f), r)
        drawCircle(Color.Black.copy(.4f), r, style = Stroke(.5f))
        rotate(angle) { drawLine(Color.Black.copy(.45f), Offset(1.dp.toPx(), r), Offset(this.size.width - 1.dp.toPx(), r), 1.dp.toPx()) }
    }
}

// ---------- 4a sleeve ----------

/**
 * The hero sleeve leaning back on the wall: cover art with the cardboard top edge, the back showing on the right, the sheen and the
 * faint ring of the record inside. [tilt] is the rotateX in degrees (5 for the hero, 4 to 7 for featured sleeves).
 */
@Composable
fun Sleeve(modifier: Modifier = Modifier, tilt: Float = 5f, perspective: Float = 1400f, bg: Brush? = null, name: String? = null, content: @Composable () -> Unit) {
    val d = LocalDensity.current.density
    Box(modifier.aspectRatio(1f).graphicsLayer {
        rotationX = tilt; cameraDistance = perspective * d; transformOrigin = TransformOrigin(.5f, 1f)
    }.drawBehind {
        // the top cardboard edge, skewed, and the 3 pt back on the right
        val e = 4.dp.toPx()
        val p = Path().apply { moveTo(-1.dp.toPx() + e, -e); lineTo(size.width + 3.dp.toPx() + e, -e); lineTo(size.width + 3.dp.toPx(), 0f); lineTo(-1.dp.toPx(), 0f); close() }
        drawPath(p, Brush.verticalGradient(listOf(Color(0xFFE9E2D0), Color(0xFFB9AE96)), -e, 0f))
        drawRect(Color(0xFFC9BEA6), Offset(size.width, 0f), Size(3.dp.toPx(), size.height))
        drawRect(Color.Black.copy(.2f), Offset(size.width + 2.dp.toPx(), 0f), Size(1.dp.toPx(), size.height))
    }) {
        Box(Modifier.fillMaxSize().shadow(3.dp, RoundedCornerShape(1.dp)).clip(RoundedCornerShape(1.dp)).then(if (bg != null) Modifier.background(bg) else Modifier.background(Color(0xFF111111)))
            .drawWithContent {
                drawContent()
                // sheen 160deg and the ring of the record inside
                drawRect(Brush.linearGradient(0f to Color.White.copy(.18f), .3f to Color.Transparent, .7f to Color.Transparent, 1f to Color.Black.copy(.14f), start = Offset(size.width * .33f, 0f), end = Offset(size.width * .67f, size.height)))
                val r = size.minDimension / 2
                drawCircle(Brush.radialGradient(0f to Color.Transparent, .87f to Color.Transparent, .88f to Color.White.copy(.09f), .9f to Color.White.copy(.09f), .91f to Color.Black.copy(.05f), .93f to Color.Transparent, 1f to Color.Transparent, center = center, radius = r), r)
                val px = 1.dp.toPx()
                drawRect(Color.Black.copy(.25f), style = Stroke(px))
                drawRect(Color.White.copy(.2f), size = Size(2.dp.toPx(), size.height))
                drawRect(Color.Black.copy(.25f), Offset(size.width - 2.dp.toPx(), 0f), Size(2.dp.toPx(), size.height))
            }) {
            content()
            if (name != null) Text(name, Modifier.align(Alignment.BottomStart).padding(start = 12.dp, end = 12.dp, bottom = 11.dp), fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 16.sp, lineHeight = 17.sp,
                style = TextStyle(color = Color.White, shadow = Shadow(Color.Black.copy(.5f), Offset(0f, 1f), 4f)))
        }
    }
}

// ---------- 4b-4c rig: drawn at 580 x 264 and scaled to the width there is ----------

class RigState(val playing: Boolean, val loading: Boolean, val volume: Float /* 0..1 knob travel, 0 = off */, val volumeLabel: String, val readout: String,
               val skipLabel: String, val skipAsked: Boolean, val canSkip: Boolean, val eqOn: Boolean)

/**
 * The record player on its lid and the receiver, scaled from 580 x 264 to [width]. [onToggle] plays or pauses, [onSkip] asks for a skip,
 * [onVolume] gets the knob travel 0..1.
 */
@Composable
fun Rig(width: Dp, art: @Composable () -> Unit, s: RigState, reduceMotion: Boolean, onToggle: () -> Unit, onSkip: () -> Unit, onVolume: (Float) -> Unit) {
    val k = width.value / 580f
    Box(Modifier.width(width).height((264 * k).dp)) {
        Box(Modifier.wrapContentSize(Alignment.TopStart, unbounded = true).requiredSize(580.dp, 264.dp).graphicsLayer { scaleX = k; scaleY = k; transformOrigin = TransformOrigin(0f, 0f) }) {
            Box(Modifier.offset(70.dp, 0.dp).size(440.dp, 133.dp)) { Turntable(art, s.playing, reduceMotion) }
            Lid(Modifier.offset(0.dp, 133.dp).size(580.dp, 12.dp))
            Box(Modifier.offset(0.dp, 145.dp).size(580.dp, 118.dp)) { Receiver(s, onToggle, onSkip, onVolume) }
        }
    }
}

private val armEase = CubicBezierEasing(.45f, .05f, .3f, 1f)

@Composable
private fun Turntable(art: @Composable () -> Unit, playing: Boolean, reduceMotion: Boolean) {
    val deck = tex(R.drawable.walnut_v, tileH = 900.dp)
    val front = tex(R.drawable.walnut_h, tileW = 1300.dp)
    val steel = tex(R.drawable.hw_steel, tileW = 300.dp)
    var spin by remember { mutableFloatStateOf(0f) }
    LaunchedEffect(playing, reduceMotion) {
        if (!playing || reduceMotion) return@LaunchedEffect
        var last = 0L
        while (true) withFrameNanos { t -> if (last != 0L) spin = (spin + (t - last) / 1e9f * 360f / 1.8f) % 360f; last = t }
    }
    val arm = remember { Animatable(-2f) }
    LaunchedEffect(playing) { val to = if (playing) 31.8f else -2f; if (reduceMotion) arm.snapTo(to) else arm.animateTo(to, tween(1200, easing = armEase)) }
    val d = LocalDensity.current.density
    Box(Modifier.fillMaxSize()) {
        // the deck seen at a steep angle: 440 x 352, rotateX 78 around its bottom edge, bottom 54 above the box bottom
        Box(Modifier.align(Alignment.BottomStart).offset(y = (-54).dp).size(440.dp, 352.dp).graphicsLayer {
            rotationX = 78f; cameraDistance = 6000f * d; transformOrigin = TransformOrigin(.5f, 1f)
        }.clip(RoundedCornerShape(6.dp)).background(Color(0xFF3A2216)).background(deck)
            .drawWithContent {
                drawContent()
                drawRoundRect(Color.Black.copy(.4f), style = Stroke(1.5.dp.toPx()), cornerRadius = CornerRadius(6.dp.toPx()))
                drawRect(Color(0xFFFFE2BE).copy(.35f), Offset(0f, size.height - 2.dp.toPx()), Size(size.width, 2.dp.toPx()))
                drawRect(Color(0xFFFFE2BE).copy(.12f), size = Size(size.width, 2.dp.toPx()))
            }) {
            // platter with the strobe edge and the mat
            Canvas(Modifier.offset(22.dp, 22.dp).size(308.dp)) {
                val r = size.minDimension / 2
                drawCircle(Brush.sweepGradient(List(180) { if (it % 2 == 0) Color(0xFFD9DBDD) else Color(0xFF8D9094) }), r)
                drawCircle(Color(0xFF3E4042), r, style = Stroke(1.dp.toPx()))
                drawCircle(Brush.radialGradient(0f to Color(0xFF1A1A1A), .6f to Color(0xFF1A1A1A), 1f to Color(0xFF0D0D0D), radius = r - 7.dp.toPx()), r - 7.dp.toPx())
            }
            // the record: the real photo, the label showing the cover art, the center dot; spins
            Box(Modifier.offset(26.dp, 26.dp).size(300.dp).rotate(spin)) {
                Image(painterResource(R.drawable.record_photo), null, Modifier.fillMaxSize().clip(CircleShape), contentScale = ContentScale.Crop)
                Box(Modifier.align(Alignment.Center).size(114.dp).clip(CircleShape).border(2.dp, Color.Black.copy(.6f), CircleShape)) { art() }
                Canvas(Modifier.align(Alignment.Center).size(10.dp)) { drawCircle(Brush.radialGradient(0f to Color.White, .6f to Color(0xFF9A9A95), 1f to Color(0xFF444444))) }
                Box(Modifier.align(Alignment.TopCenter).offset(y = 15.dp).size(2.dp, 40.dp).background(Color.White.copy(.05f)))
            }
            // glare, does not spin
            Canvas(Modifier.offset(26.dp, 26.dp).size(300.dp)) {
                val r = size.minDimension / 2
                val glare = Brush.sweepGradient(0f to Color.Transparent, (18f / 360) to Color.White.copy(.16f), (40f / 360) to Color.Transparent, .5f to Color.Transparent, (198f / 360) to Color.White.copy(.10f), (222f / 360) to Color.Transparent, 1f to Color.Transparent)
                rotate(300f - 90f) { drawCircle(glare, r) }
            }
            // speed knob and arm rest
            Canvas(Modifier.offset(395.dp, 309.dp).size(18.dp)) { drawCircle(Brush.radialGradient(listOf(Color(0xFFE2E4E6), Color(0xFF6D7074)))) }
            Box(Modifier.offset(349.dp, 92.dp).size(6.dp, 26.dp).background(Brush.horizontalGradient(listOf(Color(0xFF6F7276), Color(0xFFF2F3F4), Color(0xFF55585C)))))
            // tone arm: pivot at (392, 56), shadow first
            Canvas(Modifier.fillMaxSize()) {
                val px = density
                val pivot = Offset(392 * px, 56 * px)
                translate(9 * px, 12 * px) { rotate(arm.value, pivot) { drawRoundRect(Color.Black.copy(.45f), Offset(pivot.x - 5 * px, pivot.y - 20 * px), Size(10 * px, 236 * px), CornerRadius(5 * px)) } }
                rotate(arm.value, pivot) {
                    drawRoundRect(Brush.horizontalGradient(listOf(Color(0xFF26272A), Color(0xFF6A6C70), Color(0xFF1C1D1F)), pivot.x - 11 * px, pivot.x + 11 * px), Offset(pivot.x - 11 * px, pivot.y - 40 * px), Size(22 * px, 30 * px), CornerRadius(4 * px))
                    drawRect(Brush.horizontalGradient(0f to Color(0xFF6F7276), .42f to Color(0xFFF2F3F4), .6f to Color(0xFFA5A8AC), 1f to Color(0xFF55585C), startX = pivot.x - 4 * px, endX = pivot.x + 4 * px), Offset(pivot.x - 4 * px, pivot.y), Size(8 * px, 206 * px))
                    rotate(16f, Offset(pivot.x, pivot.y + 206 * px)) {
                        drawRoundRect(Brush.horizontalGradient(listOf(Color(0xFF2B2C2E), Color(0xFF5A5C60), Color(0xFF1D1E20)), pivot.x - 12 * px, pivot.x + 12 * px), Offset(pivot.x - 12 * px, pivot.y + 200 * px), Size(24 * px, 34 * px), CornerRadius(3 * px))
                    }
                    drawCircle(Brush.radialGradient(listOf(Color(0xFFF4F5F6), Color(0xFF7D8084)), pivot, 14 * px), 13 * px, pivot)
                }
            }
        }
        // the front of the plinth with its badge and feet
        Box(Modifier.align(Alignment.BottomStart).size(440.dp, 54.dp).clip(RoundedCornerShape(bottomStart = 4.dp, bottomEnd = 4.dp)).background(Color(0xFF3A2216)).background(front)
            .drawWithContent { drawContent(); drawRect(Brush.verticalGradient(0f to Color(0xFFFFE8C8).copy(.38f), (2f / 54) to Color(0xFFFFE8C8).copy(.1f), .3f to Color.Transparent, 1f to Color.Black.copy(.25f))) }) {
            Box(Modifier.align(Alignment.CenterEnd).padding(end = 18.dp).height(18.dp).alu(steel).padding(horizontal = 8.dp), contentAlignment = Alignment.Center) {
                Text("Babson Sound", fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 12.sp, color = Color(0xFF141516))
            }
        }
    }
}

@Composable
private fun Lid(modifier: Modifier) {
    Canvas(modifier) {
        val inset = 10.dp.toPx()
        val p = Path().apply { moveTo(inset, 0f); lineTo(size.width - inset, 0f); lineTo(size.width, size.height); lineTo(0f, size.height); close() }
        drawPath(p, Color(0xFF1D1E20))
        var x = 0f; while (x < size.width) { drawRect(Color.White.copy(.04f), Offset(x, 0f), Size(1.dp.toPx(), size.height)); x += 3.dp.toPx() }
        drawPath(p, Brush.verticalGradient(listOf(Color.White.copy(.1f), Color.Black.copy(.35f))))
        drawLine(Color.White.copy(.18f), Offset(inset, .5f), Offset(size.width - inset, .5f), 1.dp.toPx())
    }
}

@Composable
private fun Receiver(s: RigState, onToggle: () -> Unit, onSkip: () -> Unit, onVolume: (Float) -> Unit) {
    val steel = tex(R.drawable.hw_steel, tileW = 520.dp)
    val night = com.babsonradio.app.ui.LocalDark.current
    Box(Modifier.fillMaxSize().clip(RoundedCornerShape(4.dp)).background(Brush.verticalGradient(listOf(Color(0xFF232426), Color(0xFF0F1011))))
        .drawWithContent { drawContent(); drawRect(Color.White.copy(.18f), size = Size(size.width, 1.dp.toPx())); drawRoundRect(Color(0xFF050506), style = Stroke(1.dp.toPx()), cornerRadius = CornerRadius(4.dp.toPx())) }
        .padding(start = 10.dp, end = 10.dp, top = 7.dp, bottom = 9.dp)) {
        // .facep.alu-d
        Row(Modifier.fillMaxSize().clip(RoundedCornerShape(2.dp)).background(Color(0xFF2A2B2D)).background(steel, alpha = .35f)
            .drawWithContent {
                drawRect(Brush.verticalGradient(0f to Color.White.copy(.14f), .4f to Color.Transparent, 1f to Color.Black.copy(.25f)))
                drawContent()
                drawRect(Color.White.copy(.22f), size = Size(size.width, 1.dp.toPx()))
                drawRect(Color.Black.copy(.6f), Offset(0f, size.height - 1.dp.toPx()), Size(size.width, 1.dp.toPx()))
                drawRect(Color(0xFF0B0B0C), style = Stroke(1.dp.toPx()))
            }.padding(horizontal = 14.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
            Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(2.dp)) {
                VolumeKnob(s.volume, s.volumeLabel, night, onVolume)
                Eng("Volume", night)
            }
            Dial(Modifier.size(168.dp, 70.dp), s, night)
            Spacer(Modifier.weight(1f))
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Led(s.playing, Color(0xFF4DFF9E), Modifier.width(112.dp)); Led(s.skipAsked, Color(0xFFFF5A3C), Modifier.width(112.dp))
                }
                Row(Modifier.padding(vertical = 6.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    PKey(if (s.playing) "Pause" else "Play", on = s.playing, night = night, iconSize = 30.dp, onClick = onToggle) { c -> if (s.playing) { drawRect(c, Offset(size.width * .2f, 0f), Size(size.width * .2f, size.height)); drawRect(c, Offset(size.width * .6f, 0f), Size(size.width * .2f, size.height)) } else drawPath(Path().apply { moveTo(size.width * .2f, 0f); lineTo(size.width * .9f, size.height / 2); lineTo(size.width * .2f, size.height); close() }, c) }
                    PKey("Skip", on = s.skipAsked, night = night, enabled = s.canSkip, iconSize = 27.dp, onClick = onSkip) { c -> drawPath(Path().apply { moveTo(size.width * .1f, 0f); lineTo(size.width * .7f, size.height / 2); lineTo(size.width * .1f, size.height); close() }, c); drawRect(c, Offset(size.width * .74f, 0f), Size(size.width * .14f, size.height)) }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Box(Modifier.width(112.dp), contentAlignment = Alignment.Center) { Eng(if (s.loading) "Loading" else if (s.playing) "Pause" else "Play", night) }
                    Box(Modifier.width(112.dp), contentAlignment = Alignment.Center) { Eng(s.skipLabel, night) }
                }
            }
        }
        Screw(Modifier.align(Alignment.TopStart).offset(4.dp, 4.dp), angle = 30f)
        Screw(Modifier.align(Alignment.TopEnd).offset((-4).dp, 4.dp), angle = 80f)
        Screw(Modifier.align(Alignment.BottomStart).offset(4.dp, (-4).dp), angle = 120f)
        Screw(Modifier.align(Alignment.BottomEnd).offset((-4).dp, (-4).dp), angle = 30f)
    }
}

/** .eng: engraved label on the receiver face; warm glow in the evening. */
@Composable
private fun Eng(text: String, night: Boolean) = Text(text, fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 14.sp, maxLines = 1,
    style = TextStyle(color = if (night) Color(0xFFF1EAD8) else Color(0xFFD6D8DA), shadow = if (night) Shadow(Color(0xFFFFB36B).copy(.7f), Offset.Zero, 12f) else Shadow(Color.Black.copy(.6f), Offset(0f, -1f), 0f)))

@Composable
private fun Led(on: Boolean, color: Color, modifier: Modifier) = Box(modifier, contentAlignment = Alignment.Center) {
    Box(Modifier.size(6.dp).then(if (on) Modifier.shadow(6.dp, CircleShape, ambientColor = color, spotColor = color) else Modifier).background(if (on) color else Color(0xFF2A1310), CircleShape))
}

/** .pkey: steel key 112 x 56 (Ryan's phone review: bigger Pause/Skip, icons 30/27); pressed or on = sunk 3 pt with no side. */
@Composable
private fun PKey(label: String, on: Boolean, night: Boolean, enabled: Boolean = true, iconSize: androidx.compose.ui.unit.Dp = 22.dp, onClick: () -> Unit, icon: DrawScope.(Color) -> Unit) {
    val src = remember { MutableInteractionSource() }
    val pressed by src.collectIsPressedAsState()
    val down = pressed || on
    val steel = tex(R.drawable.hw_steel, tileW = 300.dp)
    Box(Modifier.size(112.dp, 59.dp)) {
        Box(Modifier.offset(y = if (down) 3.dp else 0.dp).size(112.dp, 56.dp)
            .drawBehind { if (!down) drawRoundRect(Color(0xFF050506), Offset(0f, 3.dp.toPx()), size, CornerRadius(3.dp.toPx())) }
            .shadow(if (down) 0.dp else 5.dp, RoundedCornerShape(3.dp))
            .clip(RoundedCornerShape(3.dp)).background(Color(0xFF2D2E30)).background(steel, alpha = .25f)
            .drawWithContent {
                drawRect(Brush.verticalGradient(0f to Color.White.copy(.16f), .45f to Color.Transparent, 1f to Color.Black.copy(.3f)))
                drawContent()
                if (down) drawRect(Brush.verticalGradient(listOf(Color.Black.copy(.5f), Color.Transparent), 0f, 3.dp.toPx()))
                else drawRect(Color.White.copy(.28f), size = Size(size.width, 1.dp.toPx()))
            }
            .semantics { role = Role.Button; contentDescription = label }
            .clickable(src, null, enabled = enabled) { onClick() }, contentAlignment = Alignment.Center) {
            Canvas(Modifier.size(iconSize)) { icon(if (night) Color.White else Color(0xFFE6E7E8).copy(if (enabled) 1f else .4f)) }
        }
    }
}

/** Volume knob, drawn small (64) per Ryan; drag up/right to turn. Travel -135..+135 degrees. */
@Composable
private fun VolumeKnob(v: Float, label: String, night: Boolean, onChange: (Float) -> Unit) {
    var cur by remember { mutableFloatStateOf(v) }
    Box(Modifier.size(80.dp)
        .semantics { contentDescription = "Volume $label" }
        .then(Modifier.pointerDrag { dy -> cur = (cur - dy / 300f).coerceIn(0f, 1f); onChange(cur) }), contentAlignment = Alignment.Center) {
        Canvas(Modifier.fillMaxSize()) {
            val c = center; val R0 = 32.dp.toPx()
            // tick ring
            for (i in 0..18) {
                val a = Math.toRadians((-135.0 + i * 15) - 90)
                val p1 = Offset(c.x + (R0 + 5.dp.toPx()) * kotlin.math.cos(a).toFloat(), c.y + (R0 + 5.dp.toPx()) * kotlin.math.sin(a).toFloat())
                val p2 = Offset(c.x + (R0 + 8.dp.toPx()) * kotlin.math.cos(a).toFloat(), c.y + (R0 + 8.dp.toPx()) * kotlin.math.sin(a).toFloat())
                drawLine(if (night) Color(0xFFFFD2A6) else Color(0xFFDCDEE0).copy(.55f), p1, p2, 1.5.dp.toPx())
            }
            drawCircle(Color.Black.copy(.6f), R0 + 1.dp.toPx(), c + Offset(0f, 4.dp.toPx()))
            drawCircle(Color(0xFF0A0A0B), R0 + 2.dp.toPx(), c)
            drawCircle(Color(0xFF8D9094), R0, c)
            drawCircle(Color(0xFF1A1B1C), R0 - 1.dp.toPx(), c)
            val stops = listOf(Color(0xFF3A3B3E), Color(0xFF6C6E72), Color(0xFF2A2B2D), Color(0xFF5A5C60), Color(0xFF232426), Color(0xFF646669), Color(0xFF2D2E31), Color(0xFF707276), Color(0xFF3A3B3E))
            drawCircle(Brush.sweepGradient(stops, c), R0 - 3.dp.toPx(), c)
            drawCircle(Brush.radialGradient(listOf(Color.White.copy(.28f), Color.Transparent), Offset(c.x * .9f, c.y * .64f), R0 * 1.1f), R0 - 3.dp.toPx(), c)
            rotate(-135f + 270f * cur, c) { drawRoundRect(if (night) Color.White else Color(0xFFE9EAEB), Offset(c.x - 2.dp.toPx(), c.y - R0 + 7.dp.toPx()), Size(4.dp.toPx(), 14.dp.toPx()), CornerRadius(2.dp.toPx())) }
        }
    }
}

/** The green dial, 168 x 70 on phones (Ryan's phone review): readout line and the 16 column LED EQ (green, then yellow from 70 %, red from 88 %, Ryan's ruling). */
@Composable
private fun Dial(modifier: Modifier, s: RigState, night: Boolean) {
    val glass = tex(R.drawable.hw_glass, tileW = 612.dp)
    val levels = rememberSimEq(s.playing && s.eqOn, 16)
    Column(modifier.clip(RoundedCornerShape(6.dp)).background(glass).background(Color(0xFF06140D).copy(.86f))
        .drawWithContent {
            drawRect(Brush.radialGradient(listOf(Color(0xFF3EE695).copy(.16f), Color.Transparent), Offset(size.width / 2, size.height * .7f), size.width * .7f))
            drawContent()
            // pixel grid and sheen
            val g = 3.dp.toPx(); var x = 0f
            while (x < size.width) { drawRect(Color.Black.copy(.32f), Offset(x, 0f), Size(1f, size.height)); x += g }
            var y = 0f
            while (y < size.height) { drawRect(Color.Black.copy(.32f), Offset(0f, y), Size(size.width, 1f)); y += g }
            drawRect(Brush.linearGradient(0f to Color.White.copy(.13f), .3f to Color.White.copy(.06f), .42f to Color.Transparent, start = Offset.Zero, end = Offset(size.width * .5f, size.height)))
            drawRect(Brush.verticalGradient(listOf(Color.Black.copy(.95f), Color.Transparent), 0f, 7.dp.toPx()))
            drawRoundRect(Color(0xFF121210), style = Stroke(2.dp.toPx()), cornerRadius = CornerRadius(6.dp.toPx()))
        }
        .padding(horizontal = 10.dp, vertical = 7.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
        val glow = Shadow(Color(0xFF50FFA0).copy(.6f), Offset.Zero, 12f)
        Row(Modifier.fillMaxWidth().graphicsLayer { alpha = if (night) .85f else 1f }) {
            Text(s.readout, Modifier.weight(1f), fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 14.sp, maxLines = 1, style = TextStyle(color = Color(0xFF8FF0B6), shadow = glow))
            Text(s.volumeLabel, fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 14.sp, style = TextStyle(color = Color(0xFF8FF0B6), shadow = glow))
        }
        Canvas(Modifier.fillMaxWidth().weight(1f).graphicsLayer { alpha = if (night) .6f else 1f }) {
            levels.tick.intValue   // redraw every EQ frame
            val n = levels.lv.size; val gap = 2.dp.toPx()
            val w = (size.width - gap * (n - 1)) / n
            val on = 3.dp.toPx(); val off = 2.dp.toPx()
            for (i in 0 until n) {
                val x = i * (w + gap)
                var y = size.height
                while (y - on >= 0) {
                    val f = 1f - y / size.height   // height fraction of this LED's top
                    val lit = (size.height - (y - on)) / size.height <= levels.lv[i] + .02f
                    val color = when { f > .88f -> Color(0xFFFF5A3C); f > .7f -> Color(0xFFF2C94C); else -> Color(0xFF8FF0B6) }
                    drawRect(if (lit) color else Color(0xFF8FF0B6).copy(.12f), Offset(x, y - on), Size(w, on))
                    y -= on + off
                }
                val pk = levels.pk[i]
                if (pk > .02f) drawRect(Color(0xFFC8FFE0), Offset(x, size.height * (1 - pk)), Size(w, 3.dp.toPx() * .7f))
            }
        }
    }
}

class EqLevels(val lv: FloatArray, val pk: FloatArray) { val tick = androidx.compose.runtime.mutableIntStateOf(0) }

/** The site's useSimEq (RoomHome.tsx) ported as is: kick 2.05 Hz in the lows, snare on the off-beat, hi-hat 8.2 Hz, wobble. */
@Composable
fun rememberSimEq(playing: Boolean, n: Int): EqLevels {
    val st = remember { EqLevels(FloatArray(n), FloatArray(n)) }
    val hold = remember { FloatArray(n) }; val wob = remember { FloatArray(n) }
    LaunchedEffect(playing) {
        var last = 0L; var t = 0.0; var idle = 0
        while (true) {
            withFrameNanos { now ->
                val dt = if (last == 0L) 0.016 else min(0.1, (now - last) / 1e9); last = now
                t += dt
                val beat = (t * 2.05) % 1; val kick = exp(-beat * 9)
                val snare = exp(-(((t * 2.05) + .5) % 1) * 12) * (if (kotlin.math.floor(t * 2.05).toInt() % 2 == 1) 1.0 else .35)
                val hat = exp(-((t * 8.2) % 1) * 18)
                var any = false
                for (i in 0 until n) {
                    val f = i.toDouble() / max(1, n - 1)
                    wob[i] = ((wob[i] + (Math.random() - .5) * .18) * .92).toFloat()
                    var target = (.62 - .32 * f) + .35 * kick * max(0.0, 1 - f * 3) + .3 * snare * exp(-((f - .45) / .18).pow(2)) + .44 * hat * max(0.0, f - .55) + wob[i]
                    target = if (playing) max(.03, min(.97, target)) else 0.0
                    val lv = st.lv[i]
                    st.lv[i] = (lv + (target - lv) * (if (target > lv) .55 else .09)).toFloat()
                    if (st.lv[i] >= st.pk[i]) { st.pk[i] = st.lv[i]; hold[i] = .45f } else { hold[i] -= dt.toFloat(); if (hold[i] < 0) st.pk[i] = max(st.lv[i], st.pk[i] - dt.toFloat() * .6f) }
                    if (st.lv[i] > .005f || st.pk[i] > .005f) any = true
                }
                st.tick.intValue++
                if (!playing && !any) idle++
            }
            if (!playing && idle > 10) break
        }
    }
    return st
}

/** Vertical drag helper for the knob. */
private fun Modifier.pointerDrag(onDy: (Float) -> Unit): Modifier = this.then(
    Modifier.pointerInput(Unit) { detectDragGestures { change, drag -> change.consume(); onDy(drag.y - drag.x) } }
)

package com.babsonradio.app.ui.room

import androidx.compose.foundation.layout.size
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.layout.positionInParent
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.ui.layout.layout
import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.toArgb
import androidx.compose.runtime.setValue
import androidx.compose.runtime.getValue
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.ImageShader
import androidx.compose.ui.graphics.Shader
import androidx.compose.ui.graphics.ShaderBrush
import androidx.compose.ui.graphics.TileMode
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.imageResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.babsonradio.app.R
import com.babsonradio.app.ui.HeadFont

/*
 * The site's room parts as Compose building blocks, measured from components/room/column.css and room.css.
 * 1 CSS px = 1 dp. Spec: /mnt/project-files/design/room-native-spec.md (shared with iOS), textures.md, desk-native-spec.md.
 */

/** A texture tiled at the site's CSS tile width (e.g. walnut-h at 1300 wide), optionally offset like background-position. */
private class TiledBrush(private val img: ImageBitmap, private val scale: Float, private val dx: Float, private val dy: Float) : ShaderBrush() {
    override fun createShader(size: Size): Shader {
        val s = ImageShader(img, TileMode.Repeated, TileMode.Repeated)
        s.setLocalMatrix(android.graphics.Matrix().apply { setScale(scale, scale); postTranslate(dx, dy) })
        return s
    }
}

/** [tileW] = CSS background-size width in dp; or [tileH] when the CSS gives the height (walnut-v is "auto 1300px"). */
@Composable
fun tex(@DrawableRes id: Int, tileW: Dp? = null, tileH: Dp? = null, offX: Dp = 0.dp, offY: Dp = 0.dp): Brush {
    val img = ImageBitmap.imageResource(id)
    val d = LocalDensity.current
    return remember(img, tileW, tileH, offX, offY, d.density) {
        val scale = with(d) {
            when {
                tileW != null -> tileW.toPx() / img.width
                tileH != null -> tileH.toPx() / img.height
                else -> density
            }
        }
        TiledBrush(img, scale, with(d) { offX.toPx() }, with(d) { offY.toPx() })
    }
}

/** CSS inset box-shadow approximated by edge gradients: [top]/[left]/[right]/[bottom] = shadow depth, [alpha] per edge. */
fun Modifier.insetShade(top: Dp = 0.dp, left: Dp = 0.dp, right: Dp = 0.dp, bottom: Dp = 0.dp,
                        aTop: Float = .6f, aSide: Float = .55f, aBottom: Float = .35f): Modifier = drawWithContent {
    drawContent()
    edges(top.toPx(), left.toPx(), right.toPx(), bottom.toPx(), aTop, aSide, aBottom)
}

private fun DrawScope.edges(t: Float, l: Float, r: Float, b: Float, aT: Float, aS: Float, aB: Float) {
    val k = Color.Black
    if (t > 0) drawRect(Brush.verticalGradient(listOf(k.copy(aT), Color.Transparent), 0f, t), size = Size(size.width, t))
    if (b > 0) drawRect(Brush.verticalGradient(listOf(Color.Transparent, k.copy(aB)), size.height - b, size.height), Offset(0f, size.height - b), Size(size.width, b))
    if (l > 0) drawRect(Brush.horizontalGradient(listOf(k.copy(aS), Color.Transparent), 0f, l), size = Size(l, size.height))
    if (r > 0) drawRect(Brush.horizontalGradient(listOf(Color.Transparent, k.copy(aS)), size.width - r, size.width), Offset(size.width - r, 0f), Size(r, size.height))
}

/**
 * Painted drywall behind and around the built-in unit (Ryan, Dec 17): #1F4A34 with drywall.webp in hard light at 300,
 * rgba(6,10,8,.6) over it in the evening, the cover's wall color in club. Sign-in and pushed pages sit on it with no rails.
 */
fun Modifier.drywall(dark: Boolean, wall: Brush): Modifier = this
    .background(if (Club.on) Club.paint() else Color(0xFF1F4A34))
    .drawBehind {
        drawRect(wall, blendMode = androidx.compose.ui.graphics.BlendMode.Hardlight)
        if (dark) drawRect(Color(0xFF060A08).copy(.6f))
    }

/** The drywall brush (drywall.webp tiled at 300). */
@Composable
fun drywallTex(): Brush = tex(R.drawable.drywall, tileW = 300.dp)

/**
 * The shelving column on the drywall. [rails] = the unit's walnut posts (12 dp each side) drawn only behind the column itself,
 * never as the screen background; false for sign-in and pushed pages (no rails).
 */
@Composable
fun ColumnFrame(dark: Boolean, modifier: Modifier = Modifier, rails: Boolean = true, content: @Composable ColumnScope.() -> Unit) {
    val wood = tex(R.drawable.walnut_v, tileH = 1300.dp)
    Box(modifier.clipToBounds().drywall(dark, drywallTex())) {
        Column(Modifier.fillMaxWidth()
            .then(if (rails) Modifier.background(Color(0xFF4A2D1B)).background(wood).drawWithContent { if (dark) drawRect(Color.Black.copy(.5f)); drawContent() } else Modifier)
            .padding(horizontal = 12.dp), content = content)
    }
}

/** The visible page height (set by AppRoot), so short pages can stretch their last bay down to the phone's bottom edge. */
val LocalViewH = androidx.compose.runtime.compositionLocalOf { 0.dp }

/**
 * Ryan, Dec 23: a page is never shorter than the phone. Put this on a page's last bay: it grows (never shrinks, nothing is squeezed)
 * so the bay's wall runs down to the bottom edge. [below] = what still follows it (a 20 dp shelf, or nothing).
 */
@Composable
fun Modifier.fillDown(below: Dp = 20.dp): Modifier {
    var y by androidx.compose.runtime.remember { androidx.compose.runtime.mutableIntStateOf(0) }
    val d = androidx.compose.ui.platform.LocalDensity.current
    val min = (LocalViewH.current - with(d) { y.toDp() } - below).coerceAtLeast(0.dp)
    return this.heightIn(min = min).onGloballyPositioned { y = it.positionInParent().y.toInt() }
}

/** B11 album-hued mode: the cover's color washed over the walls (set by Live when the person turned album colors on). */
val LocalRoomHue = androidx.compose.runtime.staticCompositionLocalOf<Color?> { null }

/**
 * Club lights (Ryan's phone review, Dec 15): double-tap the lamp. Session only, forces evening. The wall paint comes from the cover
 * (cover color mixed 45% black) and the strip light pulses ~120 bpm in two LED colors made from the cover (hue exact, sat >= 72%,
 * light 50-62%). [cover] is set by Live from the album color.
 */
object Club {
    var on by androidx.compose.runtime.mutableStateOf(false)
    var cover by androidx.compose.runtime.mutableStateOf<Color?>(null)
    fun leds(): Pair<Color, Color> {
        val c = cover ?: Color(0xFF1FBF7F)
        val hsv = FloatArray(3); android.graphics.Color.colorToHSV(c.toArgb(), hsv)
        fun led(h: Float): Color {
            val hsl = FloatArray(3); androidx.core.graphics.ColorUtils.colorToHSL(c.toArgb(), hsl)
            return Color(androidx.core.graphics.ColorUtils.HSLToColor(floatArrayOf((h + 360f) % 360f, maxOf(hsl[1], .72f), hsl[2].coerceIn(.50f, .62f))))
        }
        return led(hsv[0]) to led(hsv[0] + 40f)
    }
    fun paint(): Color = (cover ?: Color(0xFF1F4A34)).let { Color(it.red * .55f, it.green * .55f, it.blue * .55f) }
}

/**
 * .pb: one bay of the column. Phones (Ryan's phone review): painted drywall, paint #1F4A34 (club: cover color mixed 45% black) with
 * room/drywall.webp in hard light at 300, frame shadows top .55 -> .18 at 16% -> 0 at 38%, sides .4 -> 0 at 12%.
 * Night: warm lamp glow from the top, a dark layer and the lit strip along the top edge (club: two LED colors, pulsing).
 * [cork] = the cork board bay. [bottom] = bottom padding (0 where things stand on the shelf).
 */
@Composable
fun Bay(dark: Boolean, modifier: Modifier = Modifier, cork: Boolean = false, bottom: Dp = 20.dp, top: Dp = 18.dp, content: @Composable BoxScope.() -> Unit) {
    val wall = if (cork) tex(R.drawable.cork, tileW = 420.dp) else tex(R.drawable.drywall, tileW = 300.dp)
    val hue = LocalRoomHue.current
    val club = Club.on && !cork
    val beat = if (club) androidx.compose.animation.core.rememberInfiniteTransition(label = "club").animateFloat(.35f, 1f,
        androidx.compose.animation.core.infiniteRepeatable(androidx.compose.animation.core.tween(250), androidx.compose.animation.core.RepeatMode.Reverse), label = "beat") else null
    val leds = if (club) Club.leds() else null
    Box(modifier.fillMaxWidth()
        .background(if (cork) Color(0xFFB98A5A) else if (club) Club.paint() else Color(0xFF1F4A34))
        .drawWithContent {
            if (!cork) drawRect(wall, blendMode = androidx.compose.ui.graphics.BlendMode.Hardlight) else drawRect(wall)
            if (!cork) {
                drawRect(Brush.verticalGradient(0f to Color.Black.copy(.55f), .16f to Color.Black.copy(.18f), .38f to Color.Transparent))
                drawRect(Brush.horizontalGradient(0f to Color.Black.copy(.4f), .12f to Color.Transparent, .88f to Color.Transparent, 1f to Color.Black.copy(.4f)))
            }
            if (dark) {
                if (cork) drawRect(Brush.verticalGradient(listOf(Color(0x730A0602), Color(0x990A0602))))
                else {
                    drawRect(Brush.verticalGradient(listOf(Color(0xFF060A08).copy(.55f), Color(0xFF060A08).copy(.72f))))
                    drawRect(Brush.radialGradient(listOf((leds?.first ?: Color(0xFFFFAA5F)).copy(.30f * (beat?.value ?: 1f)), Color.Transparent),
                        center = Offset(size.width / 2, 0f), radius = size.width * .85f))
                }
            }
            if (hue != null && !cork && !club) drawRect(hue, alpha = if (dark) .38f else .28f, blendMode = androidx.compose.ui.graphics.BlendMode.Color)
            drawContent()
            if (dark && !cork) {
                // the lit strip: 2 high, 10 in from each side; amber, or two LED colors pulsing in club
                val y = 1.dp.toPx(); val x = 10.dp.toPx(); val a = beat?.value ?: 1f
                val glow = leds?.let { Brush.horizontalGradient(listOf(it.first.copy(.45f * a), it.second.copy(.45f * a), it.first.copy(.45f * a))) }
                if (glow != null) drawRect(glow, size = Size(size.width, 18.dp.toPx()), alpha = 1f)
                else drawRect(Brush.verticalGradient(listOf(Color(0xFFFFB36B).copy(.35f), Color.Transparent), 0f, 18.dp.toPx()), size = Size(size.width, 18.dp.toPx()))
                if (leds != null) drawRect(Brush.horizontalGradient(listOf(Color.White, leds.first, Color.White, leds.second, Color.White)), Offset(x, y), Size(size.width - 2 * x, 2.dp.toPx()))
                else drawRect(Color(0xFFFFD9B5), Offset(x, y), Size(size.width - 2 * x, 2.dp.toPx()))
            }
        }
        .padding(start = 14.dp, end = 14.dp, top = top, bottom = bottom), content = content)
}

/** Phones end the column on a 26 high walnut plinth (no footer plaque, Ryan's phone review). */
@Composable
fun WalnutPlinth(dark: Boolean) {
    val wood = tex(R.drawable.walnut_h, tileW = 1300.dp, offX = (-100).dp, offY = (-300).dp)
    Box(Modifier.fillMaxWidth().height(26.dp).background(Color(0xFF4A2D1B)).background(wood)
        .drawWithContent { if (dark) drawRect(Color.Black.copy(.45f)); drawContent(); drawRect(Brush.verticalGradient(listOf(Color.Black.copy(.5f), Color.Transparent), 0f, 6.dp.toPx())) }.decor())
}

/**
 * Walnut crown (Dec 23, Ryan): every shelf page but Live starts with walnut filling the status-bar area, so the top of the page is
 * wood, never unlit wall. Only the status-bar safe zone (Ryan, Dec 23: the avatar floats on the first bay). Runs edge to edge (through ColumnFrame's 12 dp side padding); its lower edge throws a soft shadow.
 */
@Composable
fun WalnutCrown(dark: Boolean, widen: Boolean = true) {
    // Dec 24 (Ryan, option A): same walnut_v as the side posts (vertical grain, tile 1300, x origin at the screen edge, evening dim .5)
    // so the top and the posts read as one piece of wood; a soft 3 dp shadow underneath. Status bar only.
    val wood = tex(R.drawable.walnut_v, tileH = 1300.dp)
    val bar = androidx.compose.foundation.layout.WindowInsets.statusBars.asPaddingValues().calculateTopPadding()
    Box(Modifier
        .then(if (widen) Modifier.layout { m, c ->
            val extra = 24.dp.roundToPx()
            val w = c.maxWidth + extra
            val p = m.measure(c.copy(minWidth = w, maxWidth = w))
            layout(c.maxWidth, p.height) { p.place(-extra / 2, 0) }
        } else Modifier.fillMaxWidth())
        .height(bar).background(Color(0xFF4A2D1B)).background(wood)
        .drawWithContent {
            drawContent()
            if (dark) drawRect(Color.Black.copy(.5f))
            val sh = 3.dp.toPx()
            drawRect(Brush.verticalGradient(listOf(Color.Black.copy(.38f), Color.Transparent), size.height, size.height + sh), Offset(0f, size.height), Size(size.width, sh))
        }.decor())
}

/** Top padding of a shelf page's first bay: Host a show and the avatar float on its wall, the content starts below them (Dec 24). */
val FirstBayTop = 58.dp

/** .shelf: 20 high walnut board with the lit front edge; an aluminum label plate can sit on it. Night: 70% brightness. */
@Composable
fun ShelfBoard(dark: Boolean, label: String? = null, modifier: Modifier = Modifier) {
    val wood = tex(R.drawable.walnut_h, tileW = 1300.dp)
    Box(modifier.fillMaxWidth().height(20.dp).background(Color(0xFF4A2D1B)).background(wood)
        .drawWithContent {
            drawContent()
            drawRect(Brush.verticalGradient(0f to Color(0xFFFFE8C8).copy(.32f), (2.dp.toPx() / size.height) to Color(0xFFFFE8C8).copy(.08f),
                .3f to Color.Transparent, .8f to Color.Black.copy(.12f), 1f to Color.Black.copy(.45f)))
            if (dark) drawRect(Color.Black.copy(.3f))
        }, contentAlignment = Alignment.TopCenter) {
        if (label != null) AluPlate(label, Modifier.padding(top = 2.dp))
    }
}

/** .label-plate.alu: small brushed aluminum plate with engraved text. */
@Composable
fun AluPlate(text: String, modifier: Modifier = Modifier) {
    val steel = tex(R.drawable.hw_steel, tileW = 300.dp)
    Box(modifier.shadow(2.dp, RoundedCornerShape(2.dp)).clip(RoundedCornerShape(2.dp)).background(Color(0xFFC6C9CD)).background(steel)
        .padding(horizontal = 10.dp, vertical = 1.dp)) {
        Text(text.uppercase(), fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 11.sp, letterSpacing = 1.sp, color = Color(0xFF2A2C2F))
    }
}

/** .paper: a paper card (paper.jpg 300 wide over #F6F2E6), drop shadow 1,3,6 .4. Night cards are dark metal (brand rule W-3b). */
@Composable
fun PaperCard(dark: Boolean, modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    val paper = tex(R.drawable.paper, tileW = 300.dp)
    val metal = tex(R.drawable.metal_tile)
    androidx.compose.runtime.CompositionLocalProvider(LocalDarkInk provides dark) {
    Column(modifier.fillMaxWidth().shadow(4.dp).background(if (dark) Color(0xFF2A2B2D) else Color(0xFFF6F2E6)).background(if (dark) metal else paper)
        .padding(start = 18.dp, end = 18.dp, top = 18.dp, bottom = 16.dp), content = content)
    }
}

val Ink = Color(0xFF1B1914)
val InkNight = Color(0xFFE9E6DF)

/** .basep: the walnut base under the last bay (walnut-h offset -100,-300, inset top shadow). */
@Composable
fun BasePlate(dark: Boolean, modifier: Modifier = Modifier, content: @Composable BoxScope.() -> Unit) {
    val wood = tex(R.drawable.walnut_h, tileW = 1300.dp, offX = (-100).dp, offY = (-300).dp)
    Box(modifier.fillMaxWidth().background(Color(0xFF4A2D1B)).background(wood)
        .drawWithContent { if (dark) drawRect(Color.Black.copy(.45f)); drawContent(); edges(6.dp.toPx(), 0f, 0f, 0f, .5f, 0f, 0f) }
        .padding(start = 12.dp, end = 12.dp, top = 16.dp, bottom = 26.dp), content = content)
}

/** Decoration only: hide from TalkBack. */
fun Modifier.decor(): Modifier = clearAndSetSemantics { }

/**
 * Shared rule (room-native-spec change log, Dec 15): a card drawn inside a paper sheet is a pencil-ruled box, never a second card:
 * white at 35%, 1 dp rgba(27,25,20,.2) border, radius 6.
 */
fun Modifier.ruledBox(): Modifier = this
    .clip(androidx.compose.foundation.shape.RoundedCornerShape(6.dp))
    .background(Color.White.copy(alpha = .35f))
    .border(1.dp, Color(0x331B1914), androidx.compose.foundation.shape.RoundedCornerShape(6.dp))


/** Loading indicator for anything waiting on the network (Ryan, Dec 24): a small green spinner beside a short line. */
@Composable
fun Busy(text: String = "Loading…", modifier: Modifier = Modifier, dark: Boolean = LocalDarkInk.current) {
    androidx.compose.foundation.layout.Row(modifier.semantics(mergeDescendants = true) {}, verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(10.dp)) {
        androidx.compose.material3.CircularProgressIndicator(Modifier.size(18.dp), color = if (dark) Color(0xFF6FCF93) else Color(0xFF0B6B47), strokeWidth = 2.5.dp)
        androidx.compose.material3.Text(text, fontSize = 15.sp, color = if (dark) InkNight.copy(.8f) else Ink.copy(.75f))
    }
}

/** Whether Busy sits on dark (night metal) or light (paper) ground; PaperCard provides it. */
val LocalDarkInk = androidx.compose.runtime.compositionLocalOf { false }

package com.babsonradio.app.ui.room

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
import androidx.compose.ui.draw.clip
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

/** .room.colr: the walnut column everything sits in (walnut-v, "auto 1300px"; night adds a 50% black layer). */
@Composable
fun ColumnFrame(dark: Boolean, modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    val wood = tex(R.drawable.walnut_v, tileH = 1300.dp)
    Box(modifier.clipToBounds().background(Color(0xFF4A2D1B)).background(wood)) {
        if (dark) Box(Modifier.matchParentSize().background(Color.Black.copy(.5f)))
        Column(Modifier.fillMaxWidth().padding(horizontal = 12.dp), content = content)
    }
}

/** B11 album-hued mode: the cover's color washed over the walls (set by Live when the person turned album colors on). */
val LocalRoomHue = androidx.compose.runtime.staticCompositionLocalOf<Color?> { null }

/**
 * .pb: one green bay of the column (greenwall 700 wide) with its inset shadows. Night: warm lamp glow from the top
 * (radial rgba(255,170,95,.30)), a dark layer rgba(6,10,8,.55 -> .72) and the lit amber strip along the top edge.
 * [cork] = the cork board bay.
 */
@Composable
fun Bay(dark: Boolean, modifier: Modifier = Modifier, cork: Boolean = false, content: @Composable BoxScope.() -> Unit) {
    val wall = if (cork) tex(R.drawable.cork, tileW = 420.dp) else tex(R.drawable.greenwall, tileW = 700.dp)
    val hue = LocalRoomHue.current
    Box(modifier.fillMaxWidth()
        .background(if (cork) Color(0xFFB98A5A) else Color(0xFF1F4A34)).background(wall)
        .drawWithContent {
            if (dark) {
                if (cork) drawRect(Brush.verticalGradient(listOf(Color(0x730A0602), Color(0x990A0602))))
                else {
                    drawRect(Brush.verticalGradient(listOf(Color(0xFF060A08).copy(.55f), Color(0xFF060A08).copy(.72f))))
                    drawRect(Brush.radialGradient(listOf(Color(0xFFFFAA5F).copy(.30f), Color.Transparent),
                        center = Offset(size.width / 2, 0f), radius = size.width * .85f))
                }
            }
            if (hue != null && !cork) drawRect(hue, alpha = if (dark) .38f else .28f, blendMode = androidx.compose.ui.graphics.BlendMode.Color)
            drawContent()
            edges(14.dp.toPx(), 14.dp.toPx(), 14.dp.toPx(), 10.dp.toPx(), .6f, .55f, .35f)
            if (dark && !cork) {
                // the lit strip: 2 high, 10 in from each side, amber with a soft glow
                val y = 1.dp.toPx(); val x = 10.dp.toPx()
                drawRect(Brush.verticalGradient(listOf(Color(0xFFFFB36B).copy(.35f), Color.Transparent), 0f, 18.dp.toPx()), size = Size(size.width, 18.dp.toPx()))
                drawRect(Color(0xFFFFD9B5), Offset(x, y), Size(size.width - 2 * x, 2.dp.toPx()))
            }
        }
        .padding(start = 14.dp, end = 14.dp, top = 18.dp, bottom = 20.dp), content = content)
}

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
    Column(modifier.fillMaxWidth().shadow(4.dp).background(if (dark) Color(0xFF2A2B2D) else Color(0xFFF6F2E6)).background(if (dark) metal else paper)
        .padding(start = 18.dp, end = 18.dp, top = 18.dp, bottom = 16.dp), content = content)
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

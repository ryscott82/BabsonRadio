package com.babsonradio.app.ui.live

import androidx.annotation.DrawableRes
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageShader
import androidx.compose.ui.graphics.ShaderBrush
import androidx.compose.ui.graphics.TileMode
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.res.imageResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.babsonradio.app.R
import com.babsonradio.app.ui.HeadFont
import com.babsonradio.app.ui.Tok

// The site's phone bookshelf column (components/room/column.css), drawn natively: green wall, walnut frame and shelves, paper sheets.
// Textures are the same photos the site uses (res/drawable-nodpi). Day and night use the same room; night dims the wall a little.

@Composable
fun texture(@DrawableRes id: Int): Brush {
    val img: ImageBitmap = ImageBitmap.imageResource(id)
    return remember(img) { ShaderBrush(ImageShader(img, TileMode.Repeated, TileMode.Repeated)) }
}

val PaperInk = Color(0xFF1A1710)
val PaperSub = Color(0xFF6A6258)
val PosterGreen = Color(0xFF1B5A3B)

/** Column frame: greenwall behind, walnut rails left and right. */
@Composable
fun RoomColumn(dark: Boolean, hue: Color? = null, modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    val wall = texture(R.drawable.greenwall)
    val wood = texture(R.drawable.walnut_v)
    Box(modifier.fillMaxSize().background(wall)) {
        if (dark) Box(Modifier.fillMaxSize().background(Color(0x66000000)))
        hue?.let { Box(Modifier.fillMaxSize().background(it.copy(alpha = 0.45f))) }
        Row(Modifier.fillMaxSize()) {
            Box(Modifier.width(10.dp).fillMaxHeight().background(wood))
            Box(Modifier.weight(1f).fillMaxHeight()) { content() }
            Box(Modifier.width(10.dp).fillMaxHeight().background(wood))
        }
    }
}

/** A walnut shelf board; things stand on top of it. */
@Composable
fun Shelf(modifier: Modifier = Modifier) {
    val wood = texture(R.drawable.walnut_h)
    Box(modifier.fillMaxWidth().height(14.dp).shadow(4.dp).background(wood).clearAndSetSemantics { })
}

/** Hero: big sleeve leaning on the wall, record player (tilted back) sitting on the receiver. */
@Composable
fun Hero(artUrl: String, spin: Boolean, art: @Composable BoxScope.() -> Unit, receiver: @Composable () -> Unit) {
    Column(Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 10.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Box(Modifier.fillMaxWidth(0.86f).aspectRatio(1f).shadow(10.dp).clip(RoundedCornerShape(2.dp)).background(Color(0xFF111111))) { art() }
        TurntableTop(Modifier.fillMaxWidth(0.94f).height(46.dp))
        receiver()
    }
}

/** The record player seen at a 78 degree tilt: a squashed platter and a spinning label highlight. */
@Composable
fun TurntableTop(modifier: Modifier = Modifier) {
    val wood = texture(R.drawable.hw_oak_dark)
    Box(modifier.clip(RoundedCornerShape(topStart = 6.dp, topEnd = 6.dp)).background(wood).clearAndSetSemantics { }) {
        Canvas(Modifier.fillMaxSize()) {
            val w = size.width; val h = size.height
            drawOval(Color(0xFF0B0B0B), topLeft = Offset(w * 0.18f, h * 0.12f), size = Size(w * 0.46f, h * 0.76f))
            drawOval(Tok.orange, topLeft = Offset(w * 0.37f, h * 0.38f), size = Size(w * 0.08f, h * 0.24f))
            drawLine(Color(0xFFBBBBBB), Offset(w * 0.8f, h * 0.2f), Offset(w * 0.55f, h * 0.55f), strokeWidth = 4f)   // tonearm
        }
    }
}

/** The black receiver: knob, LCD glass with title and EQ, and the Pause and Skip keys. */
@Composable
fun ReceiverBody(content: @Composable BoxScope.() -> Unit) {
    val steel = texture(R.drawable.hw_plastic)
    Box(Modifier.fillMaxWidth().shadow(8.dp, RoundedCornerShape(8.dp)).clip(RoundedCornerShape(8.dp)).background(Color(0xFF0E0E0E))
        .background(steel, alpha = 0.18f).border(1.dp, Color(0xFF2A2A2A), RoundedCornerShape(8.dp)).padding(10.dp), content = content)
}

/** LCD glass: dark green panel, lit green text. */
@Composable
fun Lcd(modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    Box(modifier.clip(RoundedCornerShape(4.dp)).background(Color(0xFF07140C)).border(1.dp, Color(0xFF1C3A28), RoundedCornerShape(4.dp)).padding(6.dp)) { content() }
}

@Composable
fun LcdText(text: String, size: Int = 11) = Text(text, color = Tok.lcdGreen, fontSize = size.sp, maxLines = 1, fontWeight = FontWeight.Medium)

/** Poster: green header (Now playing, station) with the title, paper body below. */
@Composable
fun Poster(modifier: Modifier = Modifier, header: @Composable () -> Unit, body: @Composable () -> Unit) {
    val paper = texture(R.drawable.paper)
    Column(modifier.fillMaxWidth().shadow(6.dp, RoundedCornerShape(3.dp)).clip(RoundedCornerShape(3.dp)).border(3.dp, Color(0xFF4A3220), RoundedCornerShape(3.dp))) {
        Box(Modifier.fillMaxWidth().background(PosterGreen).padding(12.dp)) { header() }
        Box(Modifier.fillMaxWidth().background(paper).padding(12.dp)) { body() }
    }
}

@Composable
fun PosterTitle(text: String) = Text(text, color = Color.White, fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 28.sp, maxLines = 2)

/** Clipboard with a paper sheet (Up next). */
@Composable
fun Clipboard(modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    val cork = texture(R.drawable.oak_light_h)
    val paper = texture(R.drawable.paper)
    Box(modifier.fillMaxWidth().shadow(6.dp, RoundedCornerShape(4.dp)).clip(RoundedCornerShape(4.dp)).background(cork).padding(top = 22.dp, start = 10.dp, end = 10.dp, bottom = 10.dp)) {
        Box(Modifier.fillMaxWidth().background(paper).padding(12.dp)) { content() }
        Box(Modifier.align(Alignment.TopCenter).width(70.dp).height(14.dp).clip(RoundedCornerShape(4.dp)).background(Brush.verticalGradient(listOf(Tok.steelHi, Tok.steelLo))))
    }
}


/** A sleeve on a shelf: cover image or a colored tile with the title. */
@Composable
fun SleeveTile(title: String, color: Color, modifier: Modifier = Modifier, image: @Composable (BoxScope.() -> Unit)? = null) {
    Box(modifier.aspectRatio(1f).shadow(6.dp).background(color)) {
        image?.invoke(this)
        Box(Modifier.align(Alignment.BottomStart).fillMaxWidth().background(Brush.verticalGradient(listOf(Color.Transparent, Color(0xAA000000)))).padding(8.dp)) {
            Text(title, color = Color.White, fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 16.sp, maxLines = 2)
        }
    }
}

/** Table lamp for the calendar bay. */
@Composable
fun Lamp(modifier: Modifier = Modifier) {
    Canvas(modifier.clearAndSetSemantics { }) {
        val w = size.width; val h = size.height
        drawLine(Color(0xFF777777), Offset(w * 0.5f, h * 0.35f), Offset(w * 0.5f, h * 0.92f), strokeWidth = 5f)
        drawRect(Color(0xFF666666), Offset(w * 0.25f, h * 0.92f), Size(w * 0.5f, h * 0.06f))
        drawArc(Color(0xFFB8B8B8), 180f, 180f, true, Offset(w * 0.1f, h * 0.05f), Size(w * 0.8f, h * 0.6f))
        drawCircle(Color(0x33FFE9A8), w * 0.45f, Offset(w * 0.5f, h * 0.55f))
    }
}

/** Month grid on paper with today circled in red. */
@Composable
fun CalendarSheet(month: java.time.YearMonth, today: Int, note: String, modifier: Modifier = Modifier) {
    val paper = texture(R.drawable.paper)
    Column(modifier.shadow(5.dp).background(paper).padding(8.dp)) {
        Text(month.month.getDisplayName(java.time.format.TextStyle.FULL, java.util.Locale.US) + " " + month.year, color = PaperInk, fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 17.sp)
        val first = month.atDay(1).dayOfWeek.value % 7  // Sunday = 0
        val cells = first + month.lengthOfMonth()
        val rows = (cells + 6) / 7
        for (r in 0 until rows) Row(Modifier.fillMaxWidth()) {
            for (c in 0 until 7) {
                val d = r * 7 + c - first + 1
                Box(Modifier.weight(1f).height(20.dp), contentAlignment = Alignment.Center) {
                    if (d in 1..month.lengthOfMonth()) {
                        if (d == today) Box(Modifier.size(18.dp).border(1.5.dp, Tok.red, androidx.compose.foundation.shape.CircleShape))
                        Text("$d", color = PaperInk, fontSize = 11.sp)
                    }
                }
            }
        }
        Text(note, color = PaperSub, fontSize = 11.sp, modifier = Modifier.padding(top = 4.dp))
    }
}

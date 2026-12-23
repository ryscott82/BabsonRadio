package com.babsonradio.app.ui.room

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.babsonradio.app.R
import com.babsonradio.app.ui.HeadFont
import kotlinx.coroutines.launch

/* Wall parts of the Live column: room-native-spec.md sections 5 to 10 and 13. */

val PaperSub2 = Color(0xFF45403A)
val InkGreen = Color(0xFF083D28)
val LiveRed = Color(0xFFA3241A)

private fun Modifier.tack(): Modifier = drawWithContent {
    drawContent()
    for (x in listOf(8.dp.toPx() + 6.dp.toPx(), size.width - 8.dp.toPx() - 6.dp.toPx())) {
        val c = Offset(x, 14.dp.toPx())
        drawCircle(Color.Black.copy(.5f), 6.dp.toPx(), c + Offset(1.dp.toPx(), 2.dp.toPx()))
        drawCircle(Brush.radialGradient(0f to Color.White, .5f to Color(0xFFB7BABD), 1f to Color(0xFF5D6064), center = c - Offset(2.dp.toPx(), 2.5f.dp.toPx()), radius = 8.dp.toPx()), 6.dp.toPx(), c)
    }
}

// ---------- 5 poster ----------

/** The Now playing poster: green halftone head (stays green; one orange-red element per page), paper body, fold lines, two tacks. */
@Composable
fun Poster(label: String, title: String, modifier: Modifier = Modifier, body: @Composable ColumnScope.() -> Unit) {
    val paper = tex(R.drawable.paper, tileW = 400.dp)
    Column(modifier.fillMaxWidth().rotate(.4f).shadow(3.dp, RoundedCornerShape(1.dp)).clip(RoundedCornerShape(1.dp)).background(Color(0xFFF6F2E6)).background(paper)
        .drawWithContent {
            drawContent()
            // fold lines at 50 % both ways
            val h = size.height; val w = size.width
            drawRect(Brush.verticalGradient(0f to Color.Transparent, .48f to Color.Transparent, .5f to Color.Black.copy(.05f), .515f to Color.White.copy(.05f), .54f to Color.Transparent, 1f to Color.Transparent))
            drawRect(Brush.verticalGradient(listOf(Color.Black.copy(.06f), Color.Transparent), 0f, h * .06f), size = Size(w, h * .06f))
            drawRect(Brush.horizontalGradient(0f to Color.Transparent, .49f to Color.Transparent, .5f to Color.Black.copy(.05f), .506f to Color.White.copy(.06f), .52f to Color.Transparent, 1f to Color.Transparent))
        }
        .tack()
        .padding(bottom = 18.dp)) {
        Column(Modifier.fillMaxWidth().background(Color(0xFF124A31)).drawBehind {
            // halftone dots, 22 %
            val step = 6.dp.toPx(); var y = step / 2
            while (y < size.height) { var x = step / 2; while (x < size.width) { drawCircle(Color.Black.copy(.22f), 1.dp.toPx(), Offset(x, y)); x += step }; y += step }
        }.padding(start = 18.dp, end = 18.dp, top = 14.dp, bottom = 12.dp)) {
            Row(Modifier.fillMaxWidth().padding(horizontal = 10.dp)) {
                Text(label, Modifier.weight(1f), color = Color(0xFFFFFAF0), fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (label.length <= 16) Text("Babson Radio", color = Color(0xFFFFFAF0), fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 14.sp)
            }
            val size = when { title.length <= 12 -> 46; title.length <= 22 -> 36; else -> 28 }
            Text(title, Modifier.padding(top = 8.dp), color = Color(0xFFFFFAF0), fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = size.sp, lineHeight = (size * .95f).sp, maxLines = 3, overflow = TextOverflow.Ellipsis)
        }
        Column(Modifier.fillMaxWidth().padding(start = 18.dp, end = 18.dp, top = 12.dp), content = body)
    }
}

/** .prog: the poster's progress bar. */
@Composable
fun PosterProgress(frac: Float?, elapsed: String, length: String) {
    Column(Modifier.padding(top = 12.dp)) {
        Box(Modifier.fillMaxWidth().height(7.dp).graphicsLayer { alpha = if (frac == null) 0f else 1f }.drawBehind {
            drawRoundRect(Color.White.copy(.5f), Offset(0f, 1.dp.toPx()), size, CornerRadius(9.dp.toPx()))
        }.clip(RoundedCornerShape(9.dp)).background(Color(0xFF121210))) {
            Box(Modifier.fillMaxWidth(frac ?: 0f).height(7.dp).background(Brush.verticalGradient(listOf(Color(0xFF69E3A0), Color(0xFF23A86A)))))
        }
        if (frac != null) Row(Modifier.fillMaxWidth().padding(top = 3.dp)) {
            Text(elapsed, Modifier.weight(1f), fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = PaperSub2)
            Text(length, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = PaperSub2)
        }
    }
}

/** .ink link on paper. */
@Composable
fun InkLink(text: String, onClick: () -> Unit) = Text(text, Modifier.clickable(onClick = onClick).padding(vertical = 6.dp).drawBehind {
    drawLine(Color(0xFF0C5A3C).copy(.4f), Offset(0f, size.height - 5.dp.toPx()), Offset(size.width, size.height - 5.dp.toPx()), 1.dp.toPx())
}, color = InkGreen, fontWeight = FontWeight.SemiBold, fontSize = 14.sp)

/** .tear: the tear-off reaction strip. A pressed tab tears off along its perforation and a fresh one slides up. */
@Composable
fun TearStrip(tabs: List<Pair<String, String>>, reduceMotion: Boolean, onTear: (String) -> Unit) {
    val dash = PathEffect.dashPathEffect(floatArrayOf(4f, 3f))
    Row(Modifier.fillMaxWidth().padding(top = 14.dp).drawBehind {
        drawLine(Color(0xFF1B1914).copy(.45f), Offset.Zero, Offset(size.width, 0f), 1.dp.toPx(), pathEffect = dash)
    }) {
        tabs.take(4).forEachIndexed { i, (emoji, label) ->
            val y = remember { Animatable(0f) }; val r = remember { Animatable(0f) }; val a = remember { Animatable(1f) }
            val scope = rememberCoroutineScope()
            Box(Modifier.weight(1f).drawBehind {
                if (i < tabs.size - 1) drawLine(Color(0xFF1B1914).copy(.35f), Offset(size.width, 0f), Offset(size.width, size.height), 1.dp.toPx(), pathEffect = dash)
            }) {
                Column(Modifier.fillMaxWidth().graphicsLayer { translationY = y.value * density; rotationZ = r.value; alpha = a.value; transformOrigin = TransformOrigin(0f, 0f) }
                    .semantics(mergeDescendants = true) { role = Role.Button; contentDescription = "React $label" }
                    .clickable {
                        onTear(emoji)
                        scope.launch {
                            if (reduceMotion) { a.snapTo(.3f); a.animateTo(1f, tween(300)); return@launch }
                            launch { y.animateTo(-10f, tween(240)) }; launch { r.animateTo(-7f, tween(240)) }; a.animateTo(0f, tween(240))
                            y.snapTo(8f); r.snapTo(0f); a.snapTo(1f)
                            y.animateTo(0f, tween(200))
                        }
                    }.padding(top = 8.dp, bottom = 2.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(emoji, fontSize = 22.sp)
                    Text(label, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = Color(0xFF2E2A25))
                }
            }
        }
    }
}

// ---------- 6 clipboard ----------

@Composable
fun Clipboard(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    val concrete = tex(R.drawable.concrete, tileW = 260.dp)
    val paper = tex(R.drawable.paper, tileW = 300.dp)
    Box(modifier.fillMaxWidth()) {
        Column(Modifier.fillMaxWidth().padding(top = 11.dp).shadow(3.dp, RoundedCornerShape(9.dp)).clip(RoundedCornerShape(9.dp))
            .background(Color(0xFF7D5C3C)).background(concrete, alpha = .5f)
            .drawWithContent {
                drawRect(Brush.linearGradient(listOf(Color.White.copy(.08f), Color.Black.copy(.14f)), Offset.Zero, Offset(size.width, size.height)))
                drawContent()
                drawRoundRect(Color.Black.copy(.4f), style = Stroke(1.dp.toPx()), cornerRadius = CornerRadius(9.dp.toPx()))
            }.padding(start = 12.dp, end = 12.dp, top = 42.dp, bottom = 12.dp)) {
            Column(Modifier.fillMaxWidth().shadow(1.dp, RoundedCornerShape(1.dp)).background(Color(0xFFF6F2E6)).background(paper).padding(start = 14.dp, end = 14.dp, top = 24.dp, bottom = 10.dp), content = content)
        }
        // wire loop and the clip
        Canvas(Modifier.align(Alignment.TopCenter).size(34.dp, 15.dp)) {
            drawRoundRect(Color(0xFF9EA1A5), Offset(2.dp.toPx(), 2.dp.toPx()), Size(size.width - 4.dp.toPx(), size.height + 6.dp.toPx()), CornerRadius(10.dp.toPx()), style = Stroke(4.dp.toPx()))
        }
        Box(Modifier.align(Alignment.TopCenter).offset(y = 19.dp).size(118.dp, 38.dp).shadow(4.dp, RoundedCornerShape(6.dp, 6.dp, 3.dp, 3.dp))
            .clip(RoundedCornerShape(6.dp, 6.dp, 3.dp, 3.dp))
            .background(Brush.verticalGradient(0f to Color(0xFFB9BCBF), .45f to Color(0xFF6E7175), .6f to Color(0xFF9A9DA1), 1f to Color(0xFF55585C)))
            .drawWithContent { drawContent(); drawRect(Color.White.copy(.5f), size = Size(size.width, 1.dp.toPx())) }.decor())
    }
}

/** One Up next row: bold time (green for music, red for live shows) and "title with host". */
@Composable
fun UpNextRow(time: String, text: String, live: Boolean, last: Boolean) {
    Row(Modifier.fillMaxWidth().drawBehind { if (!last) drawRect(Color(0xFF1B1914).copy(.18f), Offset(0f, size.height - 1.dp.toPx()), Size(size.width, 1.dp.toPx())) }
        .padding(horizontal = 1.dp, vertical = 6.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(time, Modifier.width(66.dp), fontWeight = FontWeight.Bold, fontSize = 15.sp, color = if (live) LiveRed else InkGreen)
        Text(text, fontSize = 15.sp, color = Ink, maxLines = 2, overflow = TextOverflow.Ellipsis)
    }
}

// ---------- 7 wall calendar ----------

/** [liveDays] get the red hand-drawn ring; [picked] is shaded. */
@Composable
fun WallCalendar(month: java.time.YearMonth, picked: Int, liveDays: Set<Int>, note: String, onPick: (Int) -> Unit, modifier: Modifier = Modifier) {
    val paper = tex(R.drawable.paper, tileW = 360.dp)
    Box(modifier.widthIn(max = 420.dp).fillMaxWidth().padding(top = 18.dp)) {
        Column(Modifier.fillMaxWidth().padding(top = 22.dp).rotate(-.5f).shadow(3.dp).background(Color(0xFFF6F2E6)).background(paper)
            .drawWithContent {
                drawContent()
                // spiral rings and holes across the top
                val step = 14.dp.toPx(); var x = 20.dp.toPx()
                while (x < size.width - 20.dp.toPx()) {
                    drawCircle(Color(0xFF2A2A28), 2.5f.dp.toPx(), Offset(x + 6.dp.toPx(), 13.dp.toPx()))
                    drawRect(Color(0xFFC9CCD0), Offset(x + 4.dp.toPx(), -6.dp.toPx()), Size(2.dp.toPx(), 12.dp.toPx()))
                    drawRect(Color(0xFF6C6F73), Offset(x + 6.dp.toPx(), -6.dp.toPx()), Size(2.dp.toPx(), 12.dp.toPx()))
                    x += step
                }
            }.padding(start = 16.dp, end = 16.dp, top = 20.dp, bottom = 12.dp)) {
            Row(Modifier.fillMaxWidth().padding(bottom = 6.dp), verticalAlignment = Alignment.Bottom) {
                Text(month.month.getDisplayName(java.time.format.TextStyle.FULL, java.util.Locale.US), Modifier.weight(1f), fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 24.sp, color = InkGreen)
                Text("${month.year}", fontWeight = FontWeight.SemiBold, fontSize = 15.sp, color = PaperSub2)
            }
            Box(Modifier.fillMaxWidth().height(2.dp).background(Ink))
            Row(Modifier.fillMaxWidth().height(20.dp).drawBehind { drawRect(Ink.copy(.45f), Offset(0f, size.height - 1f), Size(size.width, 1f)) }) {
                listOf("S", "M", "T", "W", "T", "F", "S").forEach { Text(it, Modifier.weight(1f), fontSize = 12.sp, color = Color(0xFF3F3B34), textAlign = androidx.compose.ui.text.style.TextAlign.Center) }
            }
            val first = month.atDay(1).dayOfWeek.value % 7
            val rows = (first + month.lengthOfMonth() + 6) / 7
            for (r in 0 until rows) Row(Modifier.fillMaxWidth()) {
                for (c in 0 until 7) {
                    val d = r * 7 + c - first + 1
                    val inMonth = d in 1..month.lengthOfMonth()
                    Box(Modifier.weight(1f).height(28.dp).background(if (inMonth && d == picked) Color(0xFF17573A).copy(.12f) else Color.Transparent)
                        .drawBehind { drawRect(Ink.copy(.2f), Offset(size.width - 1f, 0f), Size(1f, size.height)); drawRect(Ink.copy(.2f), Offset(0f, size.height - 1f), Size(size.width, 1f)) }
                        .then(if (inMonth) Modifier.clickable { onPick(d) } else Modifier).padding(horizontal = 4.dp, vertical = 3.dp)) {
                        if (inMonth) {
                            val live = d in liveDays
                            Text("$d", fontWeight = if (live) FontWeight.Bold else FontWeight.SemiBold, fontSize = 13.sp, color = if (live) Color(0xFF0B5236) else Ink)
                            if (live) Canvas(Modifier.offset((-2).dp, (-2).dp).size(30.dp, 26.dp).rotate(-8f)) { drawOval(Color(0xFFC22F22).copy(.85f), style = Stroke(2.dp.toPx())) }
                        }
                    }
                }
            }
            Text(note, Modifier.padding(top = 7.dp), fontWeight = FontWeight.SemiBold, fontSize = 13.sp, color = Color(0xFF3D3A32))
        }
        // the nail
        Canvas(Modifier.align(Alignment.TopCenter).size(8.dp)) {
            drawCircle(Color.Black.copy(.5f), size.width / 2, center + Offset(1.dp.toPx(), 2.dp.toPx()))
            drawCircle(Brush.radialGradient(listOf(Color(0xFFF0F1F2), Color(0xFF6A6D71))))
        }
    }
}

// ---------- 8 white label ----------

@Composable
fun WhiteLabel(modifier: Modifier = Modifier) {
    val paper = tex(R.drawable.paper, tileW = 400.dp)
    Box(modifier.fillMaxSize().background(Color(0xFFF6F2E6)).background(paper)) {
        Text("Your show here", Modifier.align(Alignment.TopCenter).padding(top = 14.dp).rotate(-3f), fontWeight = FontWeight.Bold, fontSize = 18.sp, color = Color(0xFF123A78))
        Canvas(Modifier.align(Alignment.Center).fillMaxSize(.36f)) {
            drawCircle(Brush.radialGradient(0f to Color(0xFF111111), .5f to Color(0xFF111111), .5f to Color(0xFFF4EFE2), 1f to Color(0xFFF4EFE2)))
            drawCircle(Color(0xFF111111), size.minDimension / 4)
        }
        Text("Ask about hosting", Modifier.align(Alignment.BottomCenter).padding(bottom = 14.dp).rotate(2f), fontWeight = FontWeight.SemiBold, fontSize = 14.sp, color = Color(0xFF123A78))
    }
}

// ---------- 9 and 10 plant bay ----------

/** The blue pot with the pothos hanging over it (120 wide, the bay's full height). */
@Composable
fun PotPlant(modifier: Modifier = Modifier) {
    // Ryan's phone review: the plant sits in its pot. Pot = 96x74 box at left 12 on the floor; pothos at left -40, its top 118
    // above the floor, 200 wide, drawn first and cut at the floor so the pot sits in front of its stems.
    val concrete = tex(R.drawable.concrete, tileW = 300.dp)
    androidx.compose.foundation.layout.BoxWithConstraints(modifier.width(120.dp)) {
        Box(Modifier.offset(x = (-40).dp, y = maxHeight - 118.dp).size(200.dp, 118.dp).clipToBounds().decor()) {
            Image(painterResource(R.drawable.pothos_small), null, Modifier.fillMaxWidth(), contentScale = ContentScale.FillWidth, alignment = Alignment.TopCenter)
        }
        val pot = RoundedCornerShape(topStartPercent = 5, topEndPercent = 5, bottomStartPercent = 36, bottomEndPercent = 36)
        Box(Modifier.align(Alignment.BottomStart).offset(x = 12.dp).size(96.dp, 74.dp).shadow(4.dp, pot).clip(pot)
            .background(Color(0xFF3E6E9E)).background(concrete, alpha = .25f)
            .drawWithContent {
                drawContent()
                drawRect(Brush.horizontalGradient(0f to Color.Black.copy(.32f), .28f to Color.Transparent, .44f to Color.White.copy(.22f), .6f to Color.Transparent, 1f to Color.Black.copy(.4f)))
            }.decor())
        Canvas(Modifier.align(Alignment.BottomStart).offset(x = 12.dp, y = (-66).dp).size(96.dp, 16.dp).decor()) {
            drawOval(Brush.radialGradient(0f to Color(0xFF241C14), .5f to Color(0xFF241C14), .55f to Color(0xFFCFCBC2), .72f to Color(0xFFF4F2EC), 1f to Color(0xFFB9B5AC), center = Offset(size.width / 2, size.height * .62f), radius = size.width / 2))
        }
    }
}

/**
 * The site's .lamp2 (78 x 156), standing in the plant bay between the plant and the records. Tap = day / evening (remembered),
 * double-tap = club lights (session only, forces evening). Evening: the bulb glows warm, or in the LED colors in club.
 */
@Composable
fun RoomLamp(dark: Boolean, onTap: () -> Unit, onDoubleTap: () -> Unit, modifier: Modifier = Modifier) {
    val steel = tex(R.drawable.hw_steel, tileW = 300.dp)
    val glow = if (Club.on) Club.leds().first else Color(0xFFFFC27A)
    Box(modifier.size(78.dp, 156.dp)
        .semantics { role = androidx.compose.ui.semantics.Role.Button; contentDescription = if (dark) "Lamp. Tap for day, double-tap for club lights" else "Lamp. Tap for evening, double-tap for club lights" }
        .pointerInput(Unit) { detectTapGestures(onTap = { onTap() }, onDoubleTap = { onDoubleTap() }) }) {
        // glow behind the shade, evening only
        if (dark) Canvas(Modifier.offset(x = (-30).dp, y = 10.dp).size(138.dp, 90.dp).decor()) {
            drawOval(Brush.radialGradient(listOf(glow.copy(.55f), glow.copy(.18f), Color.Transparent)), size = size)
        }
        // stem and foot
        Box(Modifier.offset(x = 37.dp, y = 40.dp).size(4.dp, 100.dp).background(Brush.horizontalGradient(0f to Color(0xFF6E7175), .45f to Color(0xFFF4F5F6), 1f to Color(0xFF85888C))).decor())
        Box(Modifier.align(Alignment.BottomStart).offset(x = 14.dp).size(50.dp, 14.dp)
            .clip(RoundedCornerShape(topStartPercent = 50, topEndPercent = 50, bottomStartPercent = 30, bottomEndPercent = 30))
            .background(Brush.horizontalGradient(0f to Color(0xFF6E7175), .35f to Color(0xFFEEF0F1), .7f to Color(0xFFA3A6AA), 1f to Color(0xFF5C5F63))).decor())
        // bulb
        Box(Modifier.offset(x = 25.dp, y = 36.dp).size(28.dp, 8.dp)
            .then(if (dark) Modifier.shadow(10.dp, androidx.compose.foundation.shape.CircleShape, ambientColor = glow, spotColor = glow) else Modifier)
            .background(if (dark) Color(0xFFFFF6DC) else Color(0xFF5D5A52), androidx.compose.foundation.shape.CircleShape).decor())
        // shade: steel with the site's light sweep, dark rim underneath
        Box(Modifier.offset(x = 4.dp, y = 0.dp).size(70.dp, 40.dp).clip(RoundedCornerShape(topStart = 40.dp, topEnd = 40.dp, bottomStart = 5.dp, bottomEnd = 5.dp))
            .background(Color(0xFFB8BBBE)).background(steel)
            .drawWithContent {
                drawContent()
                drawRect(Brush.linearGradient(0f to Color.Black.copy(.35f), .32f to Color.White.copy(.35f), .5f to Color.Transparent, 1f to Color.Black.copy(.45f), start = Offset.Zero, end = Offset(size.width, size.height * .2f)))
                drawRect(Color.Black.copy(.35f), Offset(0f, size.height - 2.dp.toPx()), Size(size.width, 2.dp.toPx()))
                if (Club.on) drawRect(Club.leds().second, alpha = .8f, blendMode = androidx.compose.ui.graphics.BlendMode.Color)
            }.decor())
        Box(Modifier.offset(x = 7.dp, y = 37.dp).size(64.dp, 6.dp).background(Color(0xFF1C1D1F), androidx.compose.foundation.shape.CircleShape).decor())
    }
}

/** Six records leaning right on the bay's side wall (each stands on the shelf and rests on its neighbour). */
@Composable
fun LeaningRecords(modifier: Modifier = Modifier) {
    val colors = listOf(0xFF24563E, 0xFFF2C08F, 0xFF3E7A56, 0xFFE8A46A, 0xFF7FAE84, 0xFFF6D7B0).map { Color(it) }
    Canvas(modifier.size(80.dp, 180.dp).decor()) {
        val th = Math.toRadians(7.0); val w = 6.dp.toPx(); val W = 80.dp.toPx()
        val last = W + 1.dp.toPx() - 180.dp.toPx() * kotlin.math.sin(th).toFloat()
        colors.forEachIndexed { i, c ->
            val h = (176 + (i % 3) * 2).dp.toPx()
            val x = last - w - (colors.size - 1 - i) * w / kotlin.math.cos(th).toFloat()
            val pivot = Offset(x + w, size.height)
            androidx.compose.ui.graphics.drawscope.rotate(7f, pivot) {
                drawRoundRect(c, Offset(x, size.height - h), Size(w, h), CornerRadius(1.dp.toPx()))
                drawRect(Color.White.copy(.25f), Offset(x, size.height - h), Size(1.dp.toPx(), h))
                drawRect(Color.Black.copy(.45f), Offset(x + w - 1.dp.toPx(), size.height - h), Size(1.dp.toPx(), h))
            }
        }
    }
}

// ---------- 13 footer plate ----------

@Composable
fun FooterPlate(dark: Boolean, onLink: (String) -> Unit) {
    val steel = tex(R.drawable.hw_steel, tileW = 520.dp)
    Box(Modifier.fillMaxWidth().graphicsLayer { if (dark) alpha = 1f }.alu(steel, 4.dp, Color(0xFFD9DBDD)).drawWithContent { drawContent(); if (dark) drawRect(Color.Black.copy(.15f)) }
        .padding(horizontal = 22.dp, vertical = 14.dp)) {
        Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text("Babson Radio", fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 20.sp, style = AluTextStyle)
            Text("The first all-internet radio station in the United States, made by Babson students since 1998", fontSize = 14.sp, style = AluTextStyle, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(18.dp, Alignment.CenterHorizontally)) {
                listOf("About us", "Events", "Join Babson Sound", "Privacy", "Terms", "Support", "Instagram").forEach { l ->
                    Box(Modifier.heightIn(min = 44.dp).clickable { onLink(l) }, contentAlignment = Alignment.Center) { Text(l, fontWeight = FontWeight.SemiBold, fontSize = 15.sp, color = Color(0xFF16181A)) }
                }
            }
            Text("Designed by Ryan Edward Media Group", fontWeight = FontWeight.Bold, fontSize = 13.sp, style = AluTextStyle, modifier = Modifier.clickable { onLink("Designed") })
        }
        Screw(Modifier.align(Alignment.TopStart).offset((-16).dp, (-8).dp), angle = 30f)
        Screw(Modifier.align(Alignment.TopEnd).offset(16.dp, (-8).dp), angle = 70f)
        Screw(Modifier.align(Alignment.BottomStart).offset((-16).dp, 8.dp), angle = 110f)
        Screw(Modifier.align(Alignment.BottomEnd).offset(16.dp, 8.dp), angle = 30f)
    }
}

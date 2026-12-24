package com.babsonradio.app.ui.members

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shadow
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.babsonradio.app.R
import com.babsonradio.app.ui.HeadFont
import com.babsonradio.app.ui.room.decor
import com.babsonradio.app.ui.room.tex

/*
 * Members on the booth PC: the site's desk.css (.dk.dkcol) drawn natively. Values: /mnt/project-files/design/desk-native-spec.md.
 * Night = the site's .k-night (dark theme).
 */

val LocalDeskNight = staticCompositionLocalOf { false }
val LcdGreen = Color(0xFF70EE86)
private val DeskTxt = Color(0xFF2A2C2F)
private val DeskTxtN = Color(0xFFDFE1E4)

object DeskInk {
    @Composable fun text() = if (LocalDeskNight.current) DeskTxtN else DeskTxt
    @Composable fun sub() = if (LocalDeskNight.current) Color(0xFFC9CCD1) else Color(0xFF45403A)
    @Composable fun err() = if (LocalDeskNight.current) Color(0xFFFF8A73) else Color(0xFF8A1D14)
    @Composable fun ok() = if (LocalDeskNight.current) LcdGreen else Color(0xFF0B5236)
    @Composable fun link() = if (LocalDeskNight.current) LcdGreen else Color(0xFF083D28)
}

/** .k-mon + .k-scr + .k-app: the monitor with the booth app on its screen. [title] goes in the app bar next to the beaver icon. */
@Composable
fun Monitor(night: Boolean, title: String, onAir: Boolean, modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    val steel = tex(R.drawable.hw_steel, tileW = 640.dp)
    CompositionLocalProvider(LocalDeskNight provides night) {
        Box(modifier.fillMaxWidth()
            .shadow(18.dp, RoundedCornerShape(14.dp))
            .clip(RoundedCornerShape(14.dp))
            .background(Brush.linearGradient(0f to Color(0xFF3A3C40), .6f to Color(0xFF16171A), start = Offset(0f, 0f), end = Offset(400f, 1100f)))
            .drawWithContent {
                drawContent()
                drawRect(Color.White.copy(.18f), size = Size(size.width, 1.dp.toPx()))
            }
            .padding(start = 10.dp, end = 10.dp, top = 10.dp, bottom = 30.dp)) {
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(3.dp))
                .background(if (night) Color(0xFF24262A) else Color(0xFFC6C9CD)).background(steel)
                .drawWithContent {
                    if (night) drawRect(Color(0xFF24262A).copy(.82f))   // multiply blend approximated with a dark layer
                    drawContent()
                    drawRect(Brush.linearGradient(listOf(Color.White.copy(if (night) .05f else .12f), Color.Transparent), Offset.Zero, Offset(size.width * .3f, size.height * .15f)))
                }
                .border(1.dp, Color.Black, RoundedCornerShape(3.dp))) {
                AppBar(title, onAir)
                Column(Modifier.fillMaxWidth().padding(10.dp), verticalArrangement = Arrangement.spacedBy(10.dp), content = content)
            }
            // logo and power LED on the bezel
            Text("Babson Radio", Modifier.align(Alignment.BottomCenter).offset(y = 22.dp).decor(), fontSize = 14.sp, fontWeight = FontWeight.Bold, color = Color(0xFF9A9DA1))
            Box(Modifier.align(Alignment.BottomEnd).offset(x = (-12).dp, y = 18.dp).size(6.dp).shadow(6.dp, CircleShape, ambientColor = Color(0xFF4DFF9E), spotColor = Color(0xFF4DFF9E)).background(Color(0xFF4DFF9E), CircleShape).decor())
        }
    }
}

@Composable
private fun AppBar(title: String, onAir: Boolean) {
    val night = LocalDeskNight.current
    Row(Modifier.fillMaxWidth().height(46.dp)
        .background(if (night) Brush.verticalGradient(listOf(Color(0xFF3A3C41), Color(0xFF25272B))) else Brush.verticalGradient(listOf(Color(0xFFE4E6E9), Color(0xFFB6B9BD))))
        .drawBehind {
            // faint vertical pinstripes, 1 of every 3 px
            val step = 3.dp.toPx()
            var x = 0f
            while (x < size.width) { drawRect(Color.White.copy(if (night) .03f else .05f), Offset(x, 0f), Size(1f, size.height)); x += step }
        }
        .drawWithContent {
            drawContent()
            drawRect(Color.Black.copy(if (night) .6f else .35f), Offset(0f, size.height - 1.dp.toPx()), Size(size.width, 1.dp.toPx()))
            drawRect(if (night) Color.White.copy(.12f) else Color.White, size = Size(size.width, 1.dp.toPx()))
        }
        .padding(horizontal = 10.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Box(Modifier.size(26.dp).clip(RoundedCornerShape(6.dp)).background(Color(0xFF0B5236)).padding(3.dp).decor()) {
            Image(painterResource(R.drawable.beaver), null)
        }
        Text(title, Modifier.weight(1f), fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 15.sp, maxLines = 1,
            style = TextStyle(color = if (night) DeskTxtN else DeskTxt, shadow = if (night) null else Shadow(Color.White.copy(.7f), Offset(0f, 1f), 0f)))
        OnAirLamp(onAir)
    }
}

/** .k-onair: dark red lens when off, lit orange-red with a glow when a show is on air. */
@Composable
fun OnAirLamp(on: Boolean) {
    Box(Modifier.height(26.dp)
        .then(if (on) Modifier.shadow(10.dp, RoundedCornerShape(4.dp), ambientColor = Color(0xFFE8462B), spotColor = Color(0xFFE8462B)) else Modifier)
        .clip(RoundedCornerShape(4.dp)).background(if (on) Color(0xFFE8462B) else Color(0xFF5A2A22))
        .drawWithContent { drawContent(); if (!on) drawRect(Brush.verticalGradient(listOf(Color.Black.copy(.6f), Color.Transparent), 0f, 4.dp.toPx())) }
        .padding(horizontal = 10.dp), contentAlignment = Alignment.Center) {
        Text("ON AIR", fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 14.sp, color = if (on) Color.White else Color(0xFF3A1410))
    }
}

/** .k-well: a recessed tray on the screen. */
@Composable
fun Well(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    val night = LocalDeskNight.current
    Column(modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(Color.Black.copy(if (night) .22f else .05f))
        .drawWithContent {
            drawContent()
            val k = if (night) .6f else .3f
            drawRect(Brush.verticalGradient(listOf(Color.Black.copy(k), Color.Transparent), 0f, 8.dp.toPx()), size = Size(size.width, 8.dp.toPx()))
            drawRect(Brush.horizontalGradient(listOf(Color.Black.copy(k), Color.Transparent), 0f, 8.dp.toPx()), size = Size(8.dp.toPx(), size.height))
            val w = Color.White.copy(if (night) .07f else .55f)
            drawRect(Brush.verticalGradient(listOf(Color.Transparent, w), size.height - 3.dp.toPx(), size.height), Offset(0f, size.height - 3.dp.toPx()), Size(size.width, 3.dp.toPx()))
            drawRect(Brush.horizontalGradient(listOf(Color.Transparent, w), size.width - 3.dp.toPx(), size.width), Offset(size.width - 3.dp.toPx(), 0f), Size(3.dp.toPx(), size.height))
        }
        .padding(horizontal = 14.dp, vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(8.dp), content = content)
}

@Composable
fun WellTitle(text: String) = Text(text, fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 16.sp, color = DeskInk.text())

@Composable
fun DeskText(text: String, sub: Boolean = false, modifier: Modifier = Modifier) =
    Text(text, modifier, fontSize = 14.sp, color = if (sub) DeskInk.sub() else DeskInk.text(), lineHeight = 19.sp)

/** Loading on the booth PC (Dec 24): a small LCD green spinner beside a short line. */
@Composable
fun DeskBusy(text: String = "Loading…") = androidx.compose.foundation.layout.Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically,
    horizontalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(10.dp)) {
    androidx.compose.material3.CircularProgressIndicator(Modifier.size(16.dp), color = LcdGreen, strokeWidth = 2.dp)
    DeskText(text, sub = true)
}

/** .k-seg: the segmented tabs; the picked one is lit LCD green. */
@Composable
fun Seg(options: List<String>, selected: Int, onSelect: (Int) -> Unit, modifier: Modifier = Modifier) {
    val night = LocalDeskNight.current
    Row(modifier.clip(RoundedCornerShape(9.dp)).background(if (night) Color(0xFF1A1B1E) else Color(0xFF9A9DA1))
        .drawWithContent { drawContent(); drawRect(Brush.verticalGradient(listOf(Color.Black.copy(.4f), Color.Transparent), 0f, 3.dp.toPx())) }
        .padding(3.dp), horizontalArrangement = Arrangement.spacedBy(3.dp)) {
        options.forEachIndexed { i, label ->
            val on = i == selected
            Box(Modifier.heightIn(min = 34.dp)
                .then(if (on) Modifier.shadow(6.dp, RoundedCornerShape(7.dp), ambientColor = LcdGreen, spotColor = LcdGreen) else Modifier.shadow(1.dp, RoundedCornerShape(7.dp)))
                .clip(RoundedCornerShape(7.dp))
                .background(when { on -> Brush.verticalGradient(listOf(LcdGreen, LcdGreen)); night -> Brush.verticalGradient(listOf(Color(0xFF4A4D53), Color(0xFF2C2E33))); else -> Brush.verticalGradient(listOf(Color(0xFFE9EBEE), Color(0xFFC4C7CB))) })
                .semantics { role = Role.Tab; this.selected = on }
                .clickable { onSelect(i) }.padding(horizontal = 8.dp), contentAlignment = Alignment.Center) {
                Text(label, fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 14.sp, maxLines = 1,
                    color = when { on -> Color(0xFF0A2A12); night -> Color(0xFFEEF0F2); else -> Color(0xFF24272A) })
            }
        }
    }
}

enum class PadState { Free, Quiet, Past, Booked, Mine, Selected }

/** .k-p30: one half-hour pad on the booking board. [height] is 14 on phones (the mockup's day column uses taller pads). */
@Composable
fun Pad(state: PadState, label: String, onClick: (() -> Unit)?, modifier: Modifier = Modifier, height: Dp = 14.dp) {
    val night = LocalDeskNight.current
    val free = if (night) Color(0xFF121316) else Color(0xFF23262A)
    val fill = when (state) {
        PadState.Free, PadState.Quiet -> free
        PadState.Past -> if (night) Color(0xFF0C0D0F) else Color(0xFF15171A).copy(.6f)
        PadState.Booked -> Color(0xFF6A2A1C)
        PadState.Mine -> LcdGreen
        PadState.Selected -> Color(0xFFF2C94C)
    }
    val glow = when (state) { PadState.Mine -> LcdGreen; PadState.Selected -> Color(0xFFF2C94C); else -> null }
    Box(modifier.fillMaxWidth().height(height)
        .then(if (glow != null) Modifier.shadow(6.dp, RoundedCornerShape(3.dp), ambientColor = glow, spotColor = glow) else Modifier)
        .clip(RoundedCornerShape(3.dp)).background(fill)
        .drawWithContent {
            if (state == PadState.Quiet) {
                // 135deg stripes: 3 light, 4 dark
                val light = if (night) Color(0xFF3A3E45) else Color(0xFF4A4E55)
                val step = 7.dp.toPx(); val w = 3.dp.toPx()
                clipRect {
                    var x = -size.height
                    while (x < size.width + size.height) {
                        val p = androidx.compose.ui.graphics.Path().apply { moveTo(x, 0f); lineTo(x + w, 0f); lineTo(x + w + size.height, size.height); lineTo(x + size.height, size.height); close() }
                        drawPath(p, light); x += step
                    }
                }
            }
            drawContent()
            if (state == PadState.Free || state == PadState.Quiet) drawRect(Brush.verticalGradient(listOf(Color.Black.copy(.7f), Color.Transparent), 0f, 2.dp.toPx()))
            if (state == PadState.Booked) drawRect(Color(0xFFE8462B), style = androidx.compose.ui.graphics.drawscope.Stroke(1.dp.toPx()))
        }
        .semantics { contentDescription = label }
        .then(if (onClick != null && state != PadState.Past && state != PadState.Booked) Modifier.clickable(onClickLabel = label) { onClick() } else Modifier))
}

/** .k-lcd: green-on-black readout. */
@Composable
fun DeskLcd(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    Column(modifier.fillMaxWidth().border(2.dp, Color(0xFF121210), RoundedCornerShape(8.dp)).clip(RoundedCornerShape(8.dp))
        .background(Color(0xFF07100B))
        .drawWithContent {
            drawRect(Brush.radialGradient(listOf(LcdGreen.copy(.1f), Color.Transparent), Offset(size.width / 2, size.height * .7f), size.width * .7f))
            drawContent()
            drawRect(Brush.verticalGradient(listOf(Color.Black.copy(.95f), Color.Transparent), 0f, 7.dp.toPx()))
        }
        .padding(horizontal = 12.dp, vertical = 8.dp), content = content)
}

@Composable
fun LcdLine(text: String, dim: Boolean = false) = Text(text, fontSize = 15.sp, lineHeight = 22.sp,
    style = TextStyle(color = if (dim) LcdGreen.copy(.68f) else LcdGreen, shadow = Shadow(LcdGreen.copy(.55f), Offset.Zero, 12f)))

/** .k-chk: a square check box on the screen. */
@Composable
fun DeskCheck(checked: Boolean, label: String, onChange: (Boolean) -> Unit) {
    val night = LocalDeskNight.current
    Row(Modifier.fillMaxWidth().semantics(mergeDescendants = true) { role = Role.Checkbox }.clickable { onChange(!checked) }.padding(vertical = 4.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        Box(Modifier.size(20.dp).clip(RoundedCornerShape(3.dp)).background(if (night) Color(0xFF16171A) else Color(0xFFF4F5F6))
            .drawWithContent { drawContent(); drawRect(Brush.verticalGradient(listOf(Color.Black.copy(if (night) .9f else .5f), Color.Transparent), 0f, 2.dp.toPx())) },
            contentAlignment = Alignment.Center) {
            if (checked) Text("✓", fontWeight = FontWeight.Bold, color = if (night) LcdGreen else Color(0xFF0B5236))
        }
        Text(label, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, lineHeight = 18.sp, color = DeskInk.text())
    }
}

/** .k-gchip: a chip with a status dot (ok green, no red, or none). */
@Composable
fun DeskChip(text: String, ok: Boolean? = null, onClick: (() -> Unit)? = null) {
    val night = LocalDeskNight.current
    Row(Modifier.height(28.dp).shadow(1.dp, RoundedCornerShape(14.dp)).clip(RoundedCornerShape(14.dp))
        .background(if (night) Color(0xFF3A3D42) else Color(0xFFE9EBEE))
        .then(if (onClick != null) Modifier.clickable { onClick() } else Modifier)
        .padding(horizontal = 10.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        if (ok != null) Box(Modifier.size(8.dp).background(if (ok) Color(0xFF1D7850) else Color(0xFFC22F22), CircleShape))
        Text(text, fontWeight = FontWeight.Bold, fontSize = 14.sp, color = if (night) Color(0xFFEEF0F2) else Color(0xFF24272A))
    }
}

/** .k-big: the big press-in key ("Book the studio", "Request a show"); [live] = the orange-red variant (one per page, brand rule). */
@Composable
fun BigKey(title: String, sub: String, live: Boolean = false, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val src = remember { MutableInteractionSource() }
    val pressed by src.collectIsPressedAsState()
    val lip = if (pressed) 2.dp else 5.dp
    Box(modifier.fillMaxWidth().padding(top = if (pressed) 3.dp else 0.dp, bottom = if (pressed) 2.dp else 5.dp)
        .shadow(if (pressed) 2.dp else 10.dp, RoundedCornerShape(14.dp))
        .drawBehind { drawRoundRect(Color(0xFF6B6F74), Offset(0f, lip.toPx()), size, androidx.compose.ui.geometry.CornerRadius(14.dp.toPx())) }
        .clip(RoundedCornerShape(14.dp))
        .background(if (live) Brush.verticalGradient(listOf(Color(0xFFF0846A), Color(0xFFD4452B))) else Brush.verticalGradient(listOf(Color(0xFFEEF0F2), Color(0xFFC4C7CB))))
        .drawWithContent { drawContent(); drawRect(Color.White.copy(if (live) .4f else 1f), size = Size(size.width, 1.dp.toPx())) }
        .semantics(mergeDescendants = true) { role = Role.Button }
        .clickable(src, null) { onClick() }
        .padding(horizontal = 22.dp, vertical = 20.dp)) {
        Column {
            Text(title, fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 26.sp, color = if (live) Color.White else Color(0xFF1B1914))
            Text(sub, fontWeight = FontWeight.SemiBold, fontSize = 16.sp, color = if (live) Color(0xFFFFF1ED) else Color(0xFF3A3D40))
        }
    }
}

/** A plain screen key (the site's metal key look on the booth screen) for smaller actions. */
@Composable
fun ScreenKey(text: String, modifier: Modifier = Modifier, enabled: Boolean = true, primary: Boolean = false, onClick: () -> Unit) {
    val night = LocalDeskNight.current
    val bg = when {
        primary -> Brush.verticalGradient(listOf(Color(0xFF15835A), Color(0xFF0A5F41)))
        night -> Brush.verticalGradient(listOf(Color(0xFF4A4D53), Color(0xFF2C2E33)))
        else -> Brush.verticalGradient(listOf(Color(0xFFE9EBEE), Color(0xFFC4C7CB)))
    }
    Box(modifier.heightIn(min = 44.dp).shadow(if (enabled) 2.dp else 0.dp, RoundedCornerShape(8.dp)).clip(RoundedCornerShape(8.dp)).background(bg)
        .semantics { role = Role.Button }
        .then(if (enabled) Modifier.clickable { onClick() } else Modifier)
        .padding(horizontal = 14.dp), contentAlignment = Alignment.Center) {
        Text(text, fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 16.sp,
            color = (if (primary) Color.White else if (night) Color(0xFFEEF0F2) else Color(0xFF24272A)).copy(if (enabled) 1f else .5f))
    }
}

/** .k-tick: the lit green tick on the thank-you screen. */
@Composable
fun BigTick() = Box(Modifier.size(84.dp).shadow(18.dp, CircleShape, ambientColor = LcdGreen, spotColor = LcdGreen).background(LcdGreen, CircleShape).decor(), contentAlignment = Alignment.Center) {
    Text("✓", fontSize = 52.sp, color = Color(0xFF0A2A12))
}

/** Section header row for several keys side by side. */
@Composable
fun KeyRow(content: @Composable RowScope.() -> Unit) = Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), content = content)

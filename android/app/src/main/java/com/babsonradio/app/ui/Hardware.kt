package com.babsonradio.app.ui

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.setProgress
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.PI
import kotlin.math.atan2

// The hardware look (shared-screen-spec section 5), drawn with Canvas and layered brushes. Same parts as iOS Hardware.swift.
// Real oak photo textures replace the gradient desk once the files from design/ are bundled (see inferences.md); the gradient is the fallback.

/** Oak desk (HwDesk). `tint` shifts it toward the album color in album-hued mode (B11). */
@Composable
fun HwDesk(modifier: Modifier = Modifier, tint: Color? = null, content: @Composable BoxScope.() -> Unit) {
    val dark = LocalDark.current
    val base = if (dark) listOf(Tok.oakDark, Color(0xFF241810)) else listOf(Tok.oakLight, Tok.oakMid)
    val brush = Brush.verticalGradient(base.map { c -> tint?.let { androidx.compose.ui.graphics.lerp(c, it, 0.25f) } ?: c })
    Box(modifier.fillMaxSize().background(brush), content = content)
}

/** Leather panel (HwPanel): dark leather with a stitched edge and soft drop shadow. */
@Composable
fun HwPanel(modifier: Modifier = Modifier, content: @Composable BoxScope.() -> Unit) {
    val shape = RoundedCornerShape(14.dp)
    Box(
        modifier.shadow(8.dp, shape).clip(shape)
            .background(Brush.verticalGradient(listOf(Color(0xFF262524), Tok.leather)))
            .border(1.dp, Tok.leatherEdge, shape).padding(14.dp),
        content = content,
    )
}

/** Steel key (HwKey): press moves it down 3 dp and collapses the edge. */
@Composable
fun HwKey(label: String, onClick: () -> Unit, modifier: Modifier = Modifier, pushed: Boolean = false, enabled: Boolean = true, description: String = label) {
    val src = remember { MutableInteractionSource() }
    val pressed by src.collectIsPressedAsState()
    val down = pressed || pushed
    val shape = RoundedCornerShape(8.dp)
    Box(modifier.height(51.dp).padding(bottom = 3.dp)) {
        Box(Modifier.matchParentSize().offset(y = 3.dp).clip(shape).background(Tok.steelEdge))
        Box(
            Modifier.offset(y = if (down) 3.dp else 0.dp).clip(shape)
                .background(Brush.verticalGradient(if (down) listOf(Tok.steelLo, Tok.steelHi) else listOf(Tok.steelHi, Tok.steelLo)))
                .border(1.dp, Tok.steelEdge, shape)
                .semantics { contentDescription = description }
                .clickable(src, null, enabled = enabled, role = Role.Button, onClick = onClick)
                .padding(horizontal = 14.dp, vertical = 10.dp),
            contentAlignment = Alignment.Center,
        ) { Text(label, color = Color(0xFF1A1A1A), fontWeight = FontWeight.SemiBold, fontSize = 15.sp) }
    }
}

/** Round play key (HwRoundKey). Stays pushed while playing. */
@Composable
fun HwRoundKey(playing: Boolean, loading: Boolean, onClick: () -> Unit, size: Dp = 88.dp) {
    val src = remember { MutableInteractionSource() }
    val pressed by src.collectIsPressedAsState()
    val down = pressed || playing
    Box(
        Modifier.size(size).offset(y = if (down) 3.dp else 0.dp).shadow(if (down) 2.dp else 8.dp, CircleShape).clip(CircleShape)
            .background(Brush.verticalGradient(if (down) listOf(Tok.steelLo, Tok.steelHi) else listOf(Tok.steelHi, Tok.steelLo)))
            .border(2.dp, Tok.steelEdge, CircleShape)
            .semantics { contentDescription = if (playing) "Stop" else "Play" }
            .clickable(src, null, role = Role.Button, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Canvas(Modifier.size(size * 0.38f)) {
            if (loading) {
                drawCircle(Color(0xFF1A1A1A), style = androidx.compose.ui.graphics.drawscope.Stroke(width = 5f))
            } else if (playing) {
                drawRect(Color(0xFF1A1A1A), size = Size(this.size.width, this.size.height))
            } else {
                val p = androidx.compose.ui.graphics.Path().apply {
                    moveTo(this@Canvas.size.width * 0.12f, 0f); lineTo(this@Canvas.size.width, this@Canvas.size.height / 2); lineTo(this@Canvas.size.width * 0.12f, this@Canvas.size.height); close()
                }
                drawPath(p, Color(0xFF1A1A1A))
            }
        }
    }
}

/** ON AIR sign (HwOnAir). One of the two places ALL CAPS and red are allowed. */
@Composable
fun HwOnAir(modifier: Modifier = Modifier) {
    val glow by rememberInfiniteTransition(label = "onair").animateFloat(0.75f, 1f, infiniteRepeatable(tween(1200, easing = LinearEasing), RepeatMode.Reverse), label = "g")
    Box(
        modifier.clip(RoundedCornerShape(6.dp)).background(Color(0xFF2A0B0A)).border(2.dp, Tok.red.copy(alpha = glow), RoundedCornerShape(6.dp))
            .padding(horizontal = 12.dp, vertical = 4.dp).semantics { contentDescription = "On air" },
    ) { Text("ON AIR", color = Tok.red.copy(alpha = glow), fontWeight = FontWeight.Bold, fontSize = 16.sp) }
}

/** EQ well (HwEq): individually lit cells, green then yellow then red from the bottom (Dec 12). `levels` are 0..1 per column. */
@Composable
fun HwEq(levels: List<Float>, modifier: Modifier = Modifier, rows: Int = 10) {
    Canvas(modifier.fillMaxWidth().height(96.dp).clip(RoundedCornerShape(8.dp)).background(Color(0xFF0B0D0B)).clearAndSetSemantics { }) {
        val cols = levels.size.coerceAtLeast(1)
        val gap = 3f
        val cw = (size.width - gap * (cols + 1)) / cols
        val ch = (size.height - gap * (rows + 1)) / rows
        for (c in 0 until cols) {
            val lit = (levels.getOrElse(c) { 0f }.coerceIn(0f, 1f) * rows).toInt()
            for (r in 0 until rows) {
                val color = when { r >= rows - 2 -> Tok.red; r >= rows - 4 -> Tok.yellow; else -> Tok.lcdGreen }
                val on = r < lit
                drawRect(
                    if (on) color else color.copy(alpha = 0.12f),
                    topLeft = Offset(gap + c * (cw + gap), size.height - gap - (r + 1) * (ch + gap) + gap),
                    size = Size(cw, ch),
                )
            }
        }
    }
}

/** Fake-but-lively EQ levels while no spectrum is available (the Media3 AudioProcessor feed comes later; see inferences.md). */
@Composable
fun rememberAnimatedEq(active: Boolean, columns: Int = 16): List<Float> {
    val t by rememberInfiniteTransition(label = "eq").animateFloat(0f, 1f, infiniteRepeatable(tween(900, easing = LinearEasing), RepeatMode.Restart), label = "t")
    return List(columns) { i ->
        if (!active) 0f else (0.35f + 0.45f * kotlin.math.abs(kotlin.math.sin((t * 2 * PI + i * 0.7).toDouble())).toFloat()).coerceIn(0f, 1f) * (1f - i * 0.025f)
    }
}

/** Volume dial (HwKnob/HwDial). Drag in a circle; value 0..1 maps to -12..+5 dB, double tap returns to 0 dB. */
@Composable
fun HwKnob(value: Float, onChange: (Float) -> Unit, modifier: Modifier = Modifier, size: Dp = 84.dp) {
    val zero = 12f / 17f   // 0 dB on a -12..+5 scale
    Box(
        modifier.size(size).shadow(6.dp, CircleShape).clip(CircleShape)
            .background(Brush.radialGradient(listOf(Tok.steelHi, Tok.steelLo)))
            .border(2.dp, Tok.steelEdge, CircleShape)
            .semantics {
                contentDescription = "Volume"
                stateDescription = "%.0f decibels".format(-12f + value * 17f)
                progressBarRangeInfo = ProgressBarRangeInfo(value.coerceIn(0f, 1f), 0f..1f, 16)
                setProgress { v -> onChange(v.coerceIn(0f, 1f)); true }   // TalkBack swipe up and down adjusts it
            }
            .pointerInput(Unit) { detectTapGestures(onDoubleTap = { onChange(zero) }) }
            .pointerInput(Unit) {
                detectDragGestures { change, _ ->
                    val c = Offset(this.size.width / 2f, this.size.height / 2f)
                    val a = atan2(change.position.y - c.y, change.position.x - c.x) * 180f / PI.toFloat() + 90f   // 0 = up
                    val norm = ((a + 360f) % 360f).let { if (it > 180f) it - 360f else it }       // -180..180
                    onChange(((norm + 135f) / 270f).coerceIn(0f, 1f))
                }
            },
        contentAlignment = Alignment.Center,
    ) {
        Canvas(Modifier.fillMaxSize().padding(10.dp)) {
            val deg = -135f + value * 270f
            rotate(deg) { drawLine(Color(0xFF1A1A1A), Offset(center.x, center.y - 4f), Offset(center.x, 8f), strokeWidth = 7f) }
        }
    }
}

/** Recessed field look for the Live extras (HwField); real text inputs stay Material fields. */
@Composable
fun HwInset(modifier: Modifier = Modifier, content: @Composable BoxScope.() -> Unit) {
    val shape = RoundedCornerShape(10.dp)
    Box(modifier.clip(shape).background(Color(0xFF0E0D0B)).border(1.dp, Color(0xFF3A372F), shape).padding(12.dp), content = content)
}

/** Vinyl record that spins while playing (reduced motion handled by the caller passing spin=false). */
@Composable
fun Record(spin: Boolean, modifier: Modifier = Modifier, labelColor: Color = Tok.orange) {
    val angle by rememberInfiniteTransition(label = "rec").animateFloat(0f, 360f, infiniteRepeatable(tween(3600, easing = LinearEasing)), label = "a")
    Canvas(modifier.rotateIf(spin, angle).clearAndSetSemantics { }) {
        val r = size.minDimension / 2
        drawCircle(Color(0xFF0C0C0C), r)
        for (i in 1..6) drawCircle(Color(0xFF1C1C1C), r * (0.35f + i * 0.1f), style = androidx.compose.ui.graphics.drawscope.Stroke(1.5f))
        drawCircle(labelColor, r * 0.3f)
        drawCircle(Color(0xFF0C0C0C), r * 0.04f)
    }
}

private fun Modifier.rotateIf(on: Boolean, deg: Float) = if (on) this.rotate(deg) else this

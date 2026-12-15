package com.babsonradio.app.ui.live

import android.content.Context
import android.graphics.Bitmap
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.layout.offset
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.palette.graphics.Palette
import coil3.SingletonImageLoader
import coil3.request.ImageRequest
import coil3.request.SuccessResult
import coil3.request.allowHardware
import coil3.toBitmap
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.withContext
import kotlin.random.Random

private data class Drop(val id: Long, val emoji: String, val x: Float, val delayMs: Long, val ms: Int)

/**
 * Emoji rain (B5): each reaction drops a handful of emoji from the top. Purely decorative, hidden from screen readers.
 * `reduceMotion` skips it (spec rule: reduced motion turns off animation).
 */
@Composable
fun EmojiRain(events: Flow<String>, reduceMotion: Boolean, modifier: Modifier = Modifier) {
    val drops = remember { mutableStateListOf<Drop>() }
    var nextId = remember { longArrayOf(0L) }
    LaunchedEffect(events, reduceMotion) {
        if (reduceMotion) return@LaunchedEffect
        events.collect { e ->
            repeat(9) { drops.add(Drop(nextId[0]++, e, Random.nextFloat(), Random.nextLong(0, 600), Random.nextInt(1800, 3000))) }
        }
    }
    BoxWithConstraints(modifier.fillMaxSize().clearAndSetSemantics { }) {
        val wPx = with(LocalDensity.current) { maxWidth.toPx() }
        val hPx = with(LocalDensity.current) { maxHeight.toPx() }
        drops.toList().forEach { d ->
            key(d.id) {
                val progress = remember { Animatable(0f) }
                LaunchedEffect(Unit) {
                    delay(d.delayMs)
                    progress.animateTo(1f, tween(d.ms, easing = LinearEasing))
                    drops.remove(d)
                }
                Text(d.emoji, fontSize = 28.sp, modifier = Modifier.offset { IntOffset((d.x * (wPx - 60f)).toInt(), (progress.value * hPx).toInt() - 60) })
            }
        }
    }
}

/** The cover's dark muted color, for album-hued mode (B11). Null while loading or when off. */
@Composable
fun rememberAlbumColor(url: String, enabled: Boolean): State<Color?> {
    val ctx: Context = LocalContext.current
    return produceState<Color?>(null, url, enabled) {
        value = null
        if (!enabled || !url.startsWith("http")) return@produceState
        val req = ImageRequest.Builder(ctx).data(url).allowHardware(false).size(128).build()
        val res = SingletonImageLoader.get(ctx).execute(req)
        val bmp: Bitmap = (res as? SuccessResult)?.image?.toBitmap() ?: return@produceState
        val rgb = withContext(Dispatchers.Default) {
            val p = Palette.from(bmp).generate()
            p.getDarkMutedColor(p.getMutedColor(p.getDominantColor(0)))
        }
        if (rgb != 0) value = Color(rgb)
    }
}

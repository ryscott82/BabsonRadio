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
import kotlinx.coroutines.launch
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.graphics.asImageBitmap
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

/** How long a missing cover keeps the old one before the default beaver shows (site lib/holdValue.ts, Ryan Dec 15). */
const val COVER_HOLD_MS = 12_000L

/**
 * The now-playing cover, handed on only once it has loaded. The old cover stays meanwhile (no blink to the default between songs);
 * a broken picture never replaces a good one; with no cover for [COVER_HOLD_MS] the result goes null and the default beaver shows,
 * which then stays at least that long and gives the lights its colors. Same rule as the site's useLoadedImage and iOS.
 */
@Composable
fun rememberLoadedCover(url: String): State<androidx.compose.ui.graphics.ImageBitmap?> {
    val ctx: Context = LocalContext.current
    val shown = remember { androidx.compose.runtime.mutableStateOf<androidx.compose.ui.graphics.ImageBitmap?>(null) }
    LaunchedEffect(url) {
        kotlinx.coroutines.coroutineScope {
            // After 12 s with no cover: the default beaver sleeve, and the lights read their colors from it (shared rule, Dec 16).
            val fallback = launch {
                kotlinx.coroutines.delay(COVER_HOLD_MS)
                shown.value = withContext(Dispatchers.Default) { android.graphics.BitmapFactory.decodeResource(ctx.resources, com.babsonradio.app.R.drawable.default_cover)?.asImageBitmap() }
            }
            if (url.startsWith("http")) {
                val req = ImageRequest.Builder(ctx).data(url).allowHardware(false).size(1024).build()
                // wait at most 6 s for a picture; a broken one never replaces a good one
                val bmp = kotlinx.coroutines.withTimeoutOrNull(6_000) { (SingletonImageLoader.get(ctx).execute(req) as? SuccessResult)?.image?.toBitmap() }
                if (bmp != null) { fallback.cancel(); shown.value = bmp.asImageBitmap() }
            }
        }
    }
    return shown
}

/**
 * The cover's dark muted color, for album-hued mode (B11) and club lights. Read from the held cover, so the old color stays until a
 * new cover has loaded and its color is read (never a flash of stock colors). Null only when off or before any cover.
 */
@Composable
fun rememberAlbumColor(cover: androidx.compose.ui.graphics.ImageBitmap?, enabled: Boolean): State<Color?> {
    val held = remember { androidx.compose.runtime.mutableStateOf<Color?>(null) }
    LaunchedEffect(cover, enabled) {
        if (!enabled) { held.value = null; return@LaunchedEffect }
        val bmp = cover?.asAndroidBitmap() ?: return@LaunchedEffect
        val rgb = withContext(Dispatchers.Default) {
            val p = Palette.from(bmp).generate()
            p.getDarkMutedColor(p.getMutedColor(p.getDominantColor(0)))
        }
        if (rgb != 0) held.value = Color(rgb)
    }
    return held
}

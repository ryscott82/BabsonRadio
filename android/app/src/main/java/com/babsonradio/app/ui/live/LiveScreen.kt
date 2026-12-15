package com.babsonradio.app.ui.live

import android.content.Intent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import coil3.compose.AsyncImage
import com.babsonradio.app.audio.ListenGuard
import com.babsonradio.app.audio.PlayerConnection
import com.babsonradio.app.data.AppConfig
import com.babsonradio.app.ui.HwDesk
import com.babsonradio.app.ui.HwEq
import com.babsonradio.app.ui.HwKey
import com.babsonradio.app.ui.HwKnob
import com.babsonradio.app.ui.HwOnAir
import com.babsonradio.app.ui.HwPanel
import com.babsonradio.app.ui.HwRoundKey
import com.babsonradio.app.ui.Record
import com.babsonradio.app.ui.Tok
import com.babsonradio.app.ui.rememberAnimatedEq
import androidx.lifecycle.LifecycleEventObserver
import kotlin.math.pow

/** Live tab (B1 to B9). Phase 1: player, now playing, ON AIR, listener count, volume, reactions, rate song and show, banner, still-listening and takeover prompts. */
@Composable
fun LiveScreen(config: AppConfig, signedIn: Boolean, vm: LiveViewModel = viewModel()) {
    val np by vm.nowPlaying.collectAsStateWithLifecycle()
    val playing by PlayerConnection.playing.collectAsStateWithLifecycle()
    val loading by PlayerConnection.loading.collectAsStateWithLifecycle()
    val guard by ListenGuard.state.collectAsStateWithLifecycle()
    val emojis by vm.emojis.collectAsStateWithLifecycle()
    val toast by vm.toast.collectAsStateWithLifecycle()
    val ctx = LocalContext.current
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    var volume by remember { mutableFloatStateOf(12f / 17f) }
    var showDrawer by remember { mutableStateOf(false) }

    // Poll only while this screen is on top and the app is in the foreground (never from the background).
    DisposableEffect(lifecycle) {
        val obs = LifecycleEventObserver { _, e -> if (e == Lifecycle.Event.ON_START) vm.startPolling(config.limits.nowPlayingPollSec) else if (e == Lifecycle.Event.ON_STOP) vm.stopPolling() }
        lifecycle.addObserver(obs)
        if (lifecycle.currentState.isAtLeast(Lifecycle.State.STARTED)) vm.startPolling(config.limits.nowPlayingPollSec)
        onDispose { lifecycle.removeObserver(obs); vm.stopPolling() }
    }
    LaunchedEffect(signedIn) { if (signedIn) vm.loadEmojis() }

    HwDesk(tint = np.color.takeIf { it.startsWith("#") && it.length == 7 }?.let { runCatching { Color(android.graphics.Color.parseColor(it)) }.getOrNull() }) {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp, vertical = 16.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(16.dp)) {
            val banner = config.text.liveBanner
            if (banner.isNotBlank()) HwPanel(Modifier.fillMaxWidth()) { Text(banner, color = Tok.textDark, style = MaterialTheme.typography.bodyMedium) }

            if (np.isLive || np.isShow) Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                if (np.isLive) HwOnAir()
                Column(Modifier.weight(1f)) {
                    Text(np.showTitle.ifBlank { np.blockTitle }, color = Tok.textDark, style = MaterialTheme.typography.titleMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    if (np.streamer.isNotBlank()) Text("with ${np.streamer}", color = Tok.subDark, style = MaterialTheme.typography.bodyMedium)
                }
            }

            // Sleeve and record: album art big, record peeking out.
            Box(Modifier.fillMaxWidth().height(250.dp), contentAlignment = Alignment.Center) {
                Record(spin = playing, modifier = Modifier.size(220.dp).padding(start = 70.dp))
                Box(Modifier.align(Alignment.CenterStart).padding(start = 8.dp).size(220.dp).shadow(10.dp).clip(androidx.compose.foundation.shape.RoundedCornerShape(4.dp)).background(Tok.leather)) {
                    if (np.art.startsWith("http")) AsyncImage(np.art, contentDescription = "Album art for ${np.title}", contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
                }
            }

            HwPanel(Modifier.fillMaxWidth()) {
                Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(np.title.ifBlank { "Babson Radio" }, color = Tok.textDark, style = MaterialTheme.typography.titleLarge, textAlign = TextAlign.Center, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    if (np.artist.isNotBlank()) Text(np.artist, color = Tok.subDark, style = MaterialTheme.typography.bodyLarge, textAlign = TextAlign.Center, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    np.next?.takeIf { it.title.isNotBlank() }?.let { Text("Next: ${it.title}", color = Tok.subDark, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis) }
                    if (np.listeners > 0) Text("${np.listeners} tuned in", color = Tok.greenDark, style = MaterialTheme.typography.bodySmall)
                }
            }

            if (config.features.eqMode != "off") HwEq(rememberAnimatedEq(playing))

            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceEvenly) {
                HwKnob(volume, { volume = it; PlayerConnection.setVolume((10.0.pow(((-12f + it * 17f) / 20f).toDouble())).toFloat().coerceAtMost(1f)) })
                HwRoundKey(playing = playing, loading = loading, onClick = { PlayerConnection.toggle() })
                IconButton(onClick = {
                    val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, "Listen to Babson Radio live: https://babsonradio.com/live")
                    ctx.startActivity(Intent.createChooser(send, "Share Babson Radio"))
                }, modifier = Modifier.size(56.dp)) { Icon(Icons.Filled.Share, "Share", tint = Tok.textDark) }
            }

            if (signedIn && config.features.reactions && emojis.isNotEmpty()) Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                emojis.forEach { e -> HwKey(e, { vm.react(e) }, description = "React $e") }
            }

            if (signedIn && (config.features.rateSong || config.features.rateShow)) HwKey(if (showDrawer) "Hide ratings" else "Rate this", { showDrawer = !showDrawer })
            if (showDrawer && signedIn) HwPanel(Modifier.fillMaxWidth()) {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (config.features.rateSong && np.title.isNotBlank()) { Text("Rate this song", color = Tok.textDark); Stars { vm.rateSong(it) } }
                    if (config.features.rateShow && np.occId.isNotBlank()) { Text("Rate this show", color = Tok.textDark); Stars { vm.rateShow(it) } }
                }
            }
            if (!signedIn) Text("Sign in to react and rate.", color = Tok.subDark, style = MaterialTheme.typography.bodyMedium)
            if (config.text.quietHoursNotice.isNotBlank()) Text(config.text.quietHoursNotice, color = Tok.subDark, style = MaterialTheme.typography.bodySmall, textAlign = TextAlign.Center)
            toast?.let { Text(it, color = Tok.greenDark, style = MaterialTheme.typography.bodyMedium) }
            Spacer(Modifier.height(8.dp))
        }
    }

    if (guard.asking) AlertDialog(
        onDismissRequest = {}, title = { Text("Still listening?") }, text = { Text("Babson Radio will stop in 2 minutes unless you say yes.") },
        confirmButton = { TextButton({ ListenGuard.markActive() }) { Text("Yes, keep playing") } },
        dismissButton = { TextButton({ PlayerConnection.stop() }) { Text("Stop") } },
    )
    guard.elsewhere?.let { msg -> AlertDialog(
        onDismissRequest = { ListenGuard.clearNotice() }, title = { Text("Playing on another device") }, text = { Text(msg) },
        confirmButton = { TextButton({ ListenGuard.clearNotice(); PlayerConnection.playWithTakeover() }) { Text("Switch to this device") } },
        dismissButton = { TextButton({ ListenGuard.clearNotice() }) { Text("Not now") } },
    ) }
    guard.notice?.let { msg -> AlertDialog(
        onDismissRequest = { ListenGuard.clearNotice() }, title = { Text("Babson Radio") }, text = { Text(msg) },
        confirmButton = { TextButton({ ListenGuard.clearNotice() }) { Text("OK") } },
    ) }
}

@Composable
private fun Stars(onPick: (Int) -> Unit) {
    var picked by remember { mutableStateOf(0) }
    Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        for (i in 1..5) HwKey(if (i <= picked) "★" else "☆", { picked = i; onPick(i) }, description = "$i stars")
    }
}

package com.babsonradio.app.ui.live

import android.content.Intent
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import coil3.compose.AsyncImage
import com.babsonradio.app.audio.ListenGuard
import com.babsonradio.app.audio.PlayerConnection
import com.babsonradio.app.data.AppConfig
import com.babsonradio.app.ui.HwEq
import com.babsonradio.app.ui.HwKey
import com.babsonradio.app.ui.HwKnob
import com.babsonradio.app.ui.HwOnAir
import com.babsonradio.app.ui.HwRoundKey
import com.babsonradio.app.ui.LocalDark
import com.babsonradio.app.ui.HeadFont
import com.babsonradio.app.ui.Tok
import com.babsonradio.app.ui.rememberAnimatedEq
import kotlinx.coroutines.delay
import java.time.Instant
import java.time.LocalDate
import java.time.YearMonth
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.pow

/** Live tab (B1 to B9): the site's phone bookshelf column, option A. Scrolls as one wall unit; nothing is pinned. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LiveScreen(config: AppConfig, signedIn: Boolean, invisible: Boolean = false, vm: LiveViewModel = viewModel()) {
    val np by vm.nowPlaying.collectAsStateWithLifecycle()
    val schedule by vm.schedule.collectAsStateWithLifecycle()
    val playing by PlayerConnection.playing.collectAsStateWithLifecycle()
    val loading by PlayerConnection.loading.collectAsStateWithLifecycle()
    val guard by ListenGuard.state.collectAsStateWithLifecycle()
    val emojis by vm.emojis.collectAsStateWithLifecycle()
    val toast by vm.toast.collectAsStateWithLifecycle()
    val ctx = LocalContext.current
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val dark = LocalDark.current
    val hueOn by com.babsonradio.app.data.Prefs.albumHue.collectAsStateWithLifecycle()
    val hue by rememberAlbumColor(np.art, hueOn && config.features.albumHue)
    val cfg = androidx.compose.ui.platform.LocalConfiguration.current
    // Sideways on a phone: the full screen board (B8). Tablets keep the two-pane layout.
    val landscape = cfg.orientation == android.content.res.Configuration.ORIENTATION_LANDSCAPE && cfg.smallestScreenWidthDp < 600
    val reduceMotion = remember { android.provider.Settings.Global.getFloat(ctx.contentResolver, android.provider.Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f }
    var volume by remember { mutableFloatStateOf(12f / 17f) }
    var sheet by remember { mutableStateOf(false) }

    // Poll only while this screen is on top and the app is in the foreground (never from the background).
    DisposableEffect(lifecycle) {
        val obs = LifecycleEventObserver { _, e -> if (e == Lifecycle.Event.ON_START) vm.startPolling(config.limits.nowPlayingPollSec, config.features.reactions) else if (e == Lifecycle.Event.ON_STOP) vm.stopPolling() }
        lifecycle.addObserver(obs)
        if (lifecycle.currentState.isAtLeast(Lifecycle.State.STARTED)) vm.startPolling(config.limits.nowPlayingPollSec, config.features.reactions)
        onDispose { lifecycle.removeObserver(obs); vm.stopPolling() }
    }
    LaunchedEffect(Unit) { vm.loadSchedule() }
    LaunchedEffect(signedIn) { if (signedIn) vm.loadEmojis() }

    // Progress bar ticks locally between polls.
    val elapsedAtPoll = np.elapsed
    var elapsed by remember(np.title, elapsedAtPoll) { mutableFloatStateOf(elapsedAtPoll.toFloat()) }
    LaunchedEffect(np.title, elapsedAtPoll, playing) { while (playing) { delay(1000); elapsed += 1f } }

    val zone = remember { ZoneId.of("America/New_York") }
    val today = LocalDate.now(zone)
    val timeFmt = remember { DateTimeFormatter.ofPattern("h:mm a", Locale.US) }
    val nowMs = System.currentTimeMillis()
    val upcoming = schedule.filter { it.endAt > nowMs && it.format != "playlist" && it.source != "auto" }.sortedBy { it.startAt }.take(3)
    val todays = schedule.filter { Instant.ofEpochMilli(it.startAt.toLong()).atZone(zone).toLocalDate() == today && it.source != "auto" }
    val featured = schedule.filter { it.source != "auto" && it.format != "playlist" }.distinctBy { it.showSlug.ifBlank { it.title } }.take(6)

    if (landscape) Board(np, emojis, signedIn && config.features.reactions && !invisible, { vm.react(it) }, hue, vm.rain, reduceMotion) else Column(Modifier.fillMaxSize()) {
        Row(Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.surface).padding(horizontal = 16.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("Live", style = MaterialTheme.typography.titleLarge, modifier = Modifier.weight(1f))
            if (np.listeners > 0) Text("${np.listeners} listening", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            IconButton(onClick = {
                val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, "Listen to Babson Radio live: https://babsonradio.com/live")
                ctx.startActivity(Intent.createChooser(send, "Share Babson Radio"))
            }) { Icon(Icons.Filled.Share, "Share") }
        }

        RoomColumn(dark, hue) {
            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(0.dp)) {
                if (config.text.liveBanner.isNotBlank()) Poster(Modifier.padding(12.dp), header = { Text("Station notice", color = Color.White, fontSize = 12.sp) }, body = { Text(config.text.liveBanner, color = PaperInk) })

                // Hero: sleeve, record player, receiver.
                Hero(np.art, playing,
                    art = {
                        if (np.art.startsWith("http")) AsyncImage(np.art, "Album art for ${np.title}", Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                        if (np.isLive) HwOnAir(Modifier.align(Alignment.TopStart).padding(8.dp))
                    },
                    receiver = {
                        ReceiverBody {
                            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                HwKnob(volume, { volume = it; PlayerConnection.setVolume((10.0.pow(((-12f + it * 17f) / 20f).toDouble())).toFloat().coerceAtMost(1f)) }, size = 64.dp)
                                Lcd(Modifier.weight(1f)) {
                                    Column {
                                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) { LcdText("Babson Radio"); LcdText("%.0f dB".format(-12f + volume * 17f)) }
                                        if (config.features.eqMode != "off") HwEq(rememberAnimatedEq(playing, 18), Modifier.padding(top = 4.dp), rows = 6)
                                    }
                                }
                                Column(verticalArrangement = Arrangement.spacedBy(6.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                                    HwRoundKey(playing = playing, loading = loading, onClick = { PlayerConnection.toggle() }, size = 52.dp)
                                    if (signedIn && !np.isLive) Text("Skip", color = Color(0xFFCCCCCC), fontSize = 12.sp, modifier = Modifier.clickable { vm.skip() }.padding(4.dp))
                                }
                            }
                        }
                    },
                )
                Shelf()

                // Now playing poster.
                Poster(Modifier.padding(12.dp),
                    header = { Column { Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) { Text("Now playing", color = Color.White, fontSize = 12.sp); Text("Babson Radio", color = Color.White, fontSize = 12.sp) }; PosterTitle(np.title.ifBlank { "Babson Radio" }) } },
                    body = {
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            if (np.artist.isNotBlank()) Text(np.artist, color = PaperInk, fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 20.sp)
                            if (np.album.isNotBlank()) Text("From ${np.album}", color = PaperSub, fontSize = 13.sp)
                            val show = np.showTitle.ifBlank { np.blockTitle }
                            if (show.isNotBlank()) Text(show + if (np.streamer.isNotBlank()) " with ${np.streamer}" else "", color = PaperSub, fontSize = 13.sp)
                            if (np.duration > 0) {
                                Spacer(Modifier.height(6.dp))
                                val frac = (elapsed / np.duration.toFloat()).coerceIn(0f, 1f)
                                Box(Modifier.fillMaxWidth().height(4.dp).background(Color(0x33000000))) { Box(Modifier.fillMaxWidth(frac).height(4.dp).background(Tok.greenLight)) }
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) { Text(fmt(elapsed.toInt()), fontSize = 11.sp, color = PaperSub); Text(fmt(np.duration.toInt()), fontSize = 11.sp, color = PaperSub) }
                            }
                            np.next?.takeIf { it.title.isNotBlank() }?.let { Text("Next: ${it.title}${if (it.artist.isNotBlank()) " · " + it.artist else ""}", color = PaperSub, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis) }
                        }
                    })

                // Reaction strip (Fire, Love, Beaver, Rock from the server's list).
                if (signedIn && !invisible && config.features.reactions && emojis.isNotEmpty()) Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp), horizontalArrangement = Arrangement.SpaceEvenly) {
                    emojis.forEach { e -> HwKey(e, { vm.react(e) }, description = "React $e") }
                }
                if (signedIn && invisible) Text("Invisible mode is on. Others can't see you tuned in, so reactions are off.", Modifier.padding(12.dp), color = Color(0xFFEFE9D6), fontSize = 13.sp)
                if (!signedIn) Text("Sign in to react and rate.", Modifier.padding(12.dp), color = Color(0xFFEFE9D6), fontSize = 13.sp)
                if (signedIn && (config.features.rateSong || config.features.rateShow)) Box(Modifier.fillMaxWidth().padding(12.dp), contentAlignment = Alignment.Center) { HwKey("Set list and ratings", { sheet = true }) }
                Shelf()

                // Up next clipboard (from the public schedule).
                Clipboard(Modifier.padding(12.dp)) {
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) { Text("Up next", color = PaperInk, fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 22.sp); Text(config.text.quietHoursNotice.ifBlank { "" }, color = PaperSub, fontSize = 11.sp) }
                        if (upcoming.isEmpty()) Text(config.text.emptySchedule, color = PaperSub, fontSize = 13.sp)
                        upcoming.forEach {
                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                Text(Instant.ofEpochMilli(it.startAt.toLong()).atZone(zone).format(timeFmt), color = Tok.red, fontWeight = FontWeight.Bold, fontSize = 13.sp, modifier = Modifier.width(72.dp))
                                Text(it.title, color = PaperInk, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            }
                        }
                    }
                }
                Shelf()

                // Calendar and lamp.
                Row(Modifier.fillMaxWidth().padding(12.dp), horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.Top) {
                    CalendarSheet(YearMonth.from(today), today.dayOfMonth,
                        "${today.format(DateTimeFormatter.ofPattern("MMM d (EEE)", Locale.US))}: " + if (todays.isEmpty()) "No live shows. Music all day." else todays.joinToString(", ") { it.title },
                        Modifier.weight(1f))
                    Lamp(Modifier.size(64.dp, 110.dp))
                }
                Shelf()

                // Featured shows, two per shelf so every sleeve stands on a shelf.
                featured.chunked(2).forEach { pair ->
                    Row(Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 10.dp), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                        pair.forEach { s ->
                            SleeveTile(s.title, Color(0xFF1B5A3B), Modifier.weight(1f)) {
                                if (s.imageUrl.startsWith("http")) AsyncImage(s.imageUrl, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                            }
                        }
                        if (pair.size == 1) Spacer(Modifier.weight(1f))
                    }
                    Shelf()
                }
                toast?.let { Text(it, Modifier.padding(12.dp), color = Tok.greenDark) }
                Spacer(Modifier.height(24.dp))
            }
            EmojiRain(vm.rain, reduceMotion)
        }
    }

    if (sheet) ModalBottomSheet(onDismissRequest = { sheet = false }) {
        Column(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            np.note?.takeIf { it.message.isNotBlank() }?.let { n ->
                if (n.headline.isNotBlank()) Text(n.headline, style = MaterialTheme.typography.titleMedium)
                Text(n.message)
            }
            if (config.features.rateSong && np.title.isNotBlank()) { Text("Rate this song", style = MaterialTheme.typography.titleMedium); Stars { vm.rateSong(it) } }
            if (config.features.rateShow && np.occId.isNotBlank()) { Text("Rate this show", style = MaterialTheme.typography.titleMedium); Stars { vm.rateShow(it) } }
            TextButton({ sheet = false }, Modifier.padding(bottom = 16.dp)) { Text("Close") }
        }
    }

    if (guard.asking) AlertDialog(
        onDismissRequest = {}, title = { Text("Still listening?") }, text = { Text("Babson Radio will stop in 2 minutes unless you say yes.") },
        confirmButton = { TextButton({ ListenGuard.markActive() }) { Text("Yes, keep playing") } },
        dismissButton = { TextButton({ PlayerConnection.stop() }) { Text("Stop") } },
    )
    guard.elsewhere?.let { msg -> AlertDialog(
        onDismissRequest = { ListenGuard.clearNotice() }, title = { Text("Playing on another device") }, text = { Text(msg) },
        confirmButton = { TextButton({ ListenGuard.clearNotice(); PlayerConnection.playWithTakeover() }) { Text("Play here") } },
        dismissButton = { TextButton({ ListenGuard.clearNotice() }) { Text("Not now") } },
    ) }
    guard.notice?.let { msg -> AlertDialog(
        onDismissRequest = { ListenGuard.clearNotice() }, title = { Text("Babson Radio") }, text = { Text(msg) },
        confirmButton = { TextButton({ ListenGuard.clearNotice() }) { Text("OK") } },
    ) }
}

private fun fmt(sec: Int): String = "%d:%02d".format(sec / 60, sec % 60)

@Composable
private fun Stars(onPick: (Int) -> Unit) {
    var picked by remember { mutableStateOf(0) }
    Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        for (i in 1..5) HwKey(if (i <= picked) "★" else "☆", { picked = i; onPick(i) }, description = "$i stars")
    }
}

/** B8: full screen board for a sideways phone: big cover, title, reaction keys and the QR. */
@Composable
private fun Board(np: com.babsonradio.app.data.NowPlaying, emojis: List<String>, canReact: Boolean, onReact: (String) -> Unit, hue: Color?, rain: kotlinx.coroutines.flow.Flow<String>, reduceMotion: Boolean) {
    Box(Modifier.fillMaxSize().background(Color(0xFF0E0E0E)).background(hue?.copy(alpha = 0.4f) ?: Color.Transparent)) {
        Row(Modifier.fillMaxSize().padding(20.dp), horizontalArrangement = Arrangement.spacedBy(24.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.fillMaxHeight().aspectRatio(1f).background(Color(0xFF111111))) {
                if (np.art.startsWith("http")) AsyncImage(np.art, "Album art for ${np.title}", Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                if (np.isLive) HwOnAir()
                Text(np.title.ifBlank { "Babson Radio" }, color = Color.White, fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 40.sp, maxLines = 3)
                if (np.artist.isNotBlank()) Text(np.artist, color = Color(0xFFD8D2BE), fontSize = 22.sp)
                val show = np.showTitle.ifBlank { np.blockTitle }
                if (show.isNotBlank()) Text(show, color = Color(0xFFB1AA94), fontSize = 16.sp)
                if (np.listeners > 0) Text("${np.listeners} listening", color = Tok.greenDark, fontSize = 16.sp)
            }
            Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(10.dp)) {
                if (canReact) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { emojis.take(4).forEach { e -> HwKey(e, { onReact(e) }, description = "React $e") } }
                androidx.compose.foundation.Image(androidx.compose.ui.res.painterResource(com.babsonradio.app.R.drawable.qr_board), "QR code: scan to react", Modifier.size(120.dp))
                Text("Scan to react", color = Color(0xFFB1AA94), fontSize = 13.sp)
            }
        }
        EmojiRain(rain, reduceMotion)
    }
}

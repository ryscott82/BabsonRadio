package com.babsonradio.app.ui.live

import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.draw.rotate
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
import androidx.compose.foundation.layout.offset
import androidx.compose.ui.layout.layout
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.layout.statusBars
import androidx.compose.ui.graphics.Brush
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
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import com.babsonradio.app.ui.room.ruledBox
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
fun LiveScreen(config: AppConfig, signedIn: Boolean, invisible: Boolean = false, canRate: Boolean = signedIn, vm: LiveViewModel = viewModel()) {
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
    // Held cover: the old one stays until the new one has loaded; the default beaver only after 12 s with none (Ryan, Dec 15).
    val cover by rememberLoadedCover(np.art)
    val hue by rememberAlbumColor(cover, hueOn && config.features.albumHue)
    val clubHue by rememberAlbumColor(cover, com.babsonradio.app.ui.room.Club.on)
    LaunchedEffect(clubHue) { com.babsonradio.app.ui.room.Club.cover = clubHue }
    val cfg = androidx.compose.ui.platform.LocalConfiguration.current
    // Sideways on a phone: the full screen board (B8). Tablets keep the two-pane layout.
    val landscape = cfg.orientation == android.content.res.Configuration.ORIENTATION_LANDSCAPE && cfg.smallestScreenWidthDp < 600
    val prompts = remember { ctx.getSharedPreferences("br_prompts", android.content.Context.MODE_PRIVATE) }
    var sleeveSeen by remember { mutableStateOf(prompts.getBoolean("sleeve_seen", false)) }
    var sleeveOpen by remember { mutableStateOf(false) }
    // A Library episode on Live (Ryan, Dec 24): audio runs through the receiver, video plays in a player in the hero.
    val ep by com.babsonradio.app.audio.EpisodeNow.current.collectAsStateWithLifecycle()
    val epFetching by com.babsonradio.app.audio.EpisodeNow.fetching.collectAsStateWithLifecycle()
    val epError by com.babsonradio.app.audio.EpisodeNow.error.collectAsStateWithLifecycle()
    val reduceMotion = remember { android.provider.Settings.Global.getFloat(ctx.contentResolver, android.provider.Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f }
    var volume by remember { mutableFloatStateOf(12f / 17f) }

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

    val label = when {
        np.isLive || np.isShow || np.onAirManual -> (np.showTitle.ifBlank { np.blockTitle }).let { if (it.isNotBlank()) "On air: $it" else "On air" }
        np.blockTitle.isNotBlank() -> "Now playing: " + (if (Regex("\\s|music$", RegexOption.IGNORE_CASE).containsMatchIn(np.blockTitle)) np.blockTitle else "${np.blockTitle} music")
        else -> "Now playing"
    }
    val hasSong = np.configured && np.title.isNotBlank()
    val onAir = np.isLive || np.isShow || np.onAirManual
    val artistLine = when {
        !hasSong -> "Babson College internet radio"
        np.isLive && np.mode == "music" -> np.artist
        onAir && np.showTitle.isNotBlank() && !np.showOnly -> np.showTitle + if (np.streamer.isNotBlank()) " with ${np.streamer}" else ""
        else -> np.artist.ifBlank { "Babson Radio" }
    }
    var pickedDay by remember { mutableStateOf<Int?>(null) }
    val db = -12f + volume * 17f
    val volLabel = if (volume <= 0f) "Off" else "%+.0f dB".format(db).replace("+0 dB", "0 dB")

    if (sleeveOpen) AlbumSleeve(np.title, np.artist, np.album, cover) { sleeveOpen = false }
    if (landscape) Board(np, cover, emojis, signedIn && config.features.reactions && !invisible, { vm.react(it) }, hue, vm.rain, reduceMotion) else Box(Modifier.fillMaxSize()) {
        androidx.compose.runtime.CompositionLocalProvider(com.babsonradio.app.ui.room.LocalRoomHue provides (if (dark) hue else null)) {   // album colors only at night (Ryan)
        com.babsonradio.app.ui.room.ColumnFrame(dark, Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
            // B1 hero: no title bar on Live, the room runs up under the status bar
            // bottom 0: the receiver stands right on the shelf (Ryan, Dec 23)
            com.babsonradio.app.ui.room.Bay(dark, Modifier.windowInsetsPadding(androidx.compose.foundation.layout.WindowInsets.statusBars).padding(top = 4.dp), bottom = 0.dp) {
                androidx.compose.foundation.layout.BoxWithConstraints(Modifier.fillMaxWidth()) {
                    val inner = maxWidth
                    Column {
                        val e = ep
                        // A Library episode (Dec 24, same as iOS): a paper card on the hero shelf above the rig; the sleeve shows the episode thumbnail.
                        if (e != null) EpisodeCard(e, epFetching, epError, Modifier.padding(bottom = 14.dp))
                        if (e != null) {
                            com.babsonradio.app.ui.room.Sleeve(Modifier.fillMaxWidth(.62f), tilt = 5f) {
                                if (e.thumbnailURL.startsWith("http")) AsyncImage(e.thumbnailURL, "Cover for ${e.title}", Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                                else androidx.compose.foundation.Image(androidx.compose.ui.res.painterResource(com.babsonradio.app.R.drawable.default_cover), e.title, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                            }
                        } else
                        // Tap the cover for the album sleeve (tracks, links, credits). The tag shows until it has been opened once; the cover lifts once per new song.
                        Box(Modifier.fillMaxWidth(.62f)) {
                            val lift = remember { androidx.compose.animation.core.Animatable(0f) }
                            LaunchedEffect(np.title) {
                                if (reduceMotion || np.title.isBlank()) return@LaunchedEffect
                                kotlinx.coroutines.delay(1200); lift.animateTo(-8f, androidx.compose.animation.core.tween(380)); lift.animateTo(0f, androidx.compose.animation.core.tween(520))
                            }
                            com.babsonradio.app.ui.room.Sleeve(Modifier.fillMaxWidth().graphicsLayer { translationY = lift.value * density }
                                .clickable(onClickLabel = "Album info") { sleeveOpen = true; if (!sleeveSeen) { sleeveSeen = true; prompts.edit().putBoolean("sleeve_seen", true).apply() } }, tilt = 5f) {
                                if (cover != null) androidx.compose.foundation.Image(cover!!, "Cover for ${np.title}. Tap for album info", Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                                else androidx.compose.foundation.Image(androidx.compose.ui.res.painterResource(com.babsonradio.app.R.drawable.default_cover), "Babson Radio", Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                            }
                            if (!sleeveSeen && hasSong && !np.showOnly) AlbumSleeveTagAt(Modifier.align(Alignment.TopEnd).offset(x = 14.dp, y = 14.dp))
                        }
                        Box(Modifier.layout { m, c -> val pl = m.measure(c); val up = 54.dp.roundToPx(); layout(pl.width, pl.height - up) { pl.place(0, -up) } }) {
                            com.babsonradio.app.ui.room.Rig(inner,
                                art = { if (e != null && e.thumbnailURL.startsWith("http")) AsyncImage(e.thumbnailURL, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop) else if (cover != null) androidx.compose.foundation.Image(cover!!, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop) else androidx.compose.foundation.Image(androidx.compose.ui.res.painterResource(com.babsonradio.app.R.drawable.default_cover), null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop) },
                                s = com.babsonradio.app.ui.room.RigState(playing, loading || epFetching, volume, volLabel,
                                    readout = if (e != null) "Episode · ${e.title}" else if (onAir && np.showTitle.isNotBlank()) "Live · ${np.showTitle}" else "Babson Radio · live",
                                    skipLabel = if (e != null) "Live" else "Skip", skipAsked = false, canSkip = e != null || (signedIn && !onAir), eqOn = config.features.eqMode != "off"),
                                reduceMotion = reduceMotion,
                                onToggle = { if (e != null && !e.audio) com.babsonradio.app.audio.EpisodeNow.backToLive() else PlayerConnection.toggle() }, onSkip = { if (e != null) com.babsonradio.app.audio.EpisodeNow.backToLive() else vm.skip() },
                                onVolume = { v -> volume = v; PlayerConnection.setVolume(if (v <= 0f) 0f else (10.0.pow(((-12f + v * 17f) / 20f).toDouble())).toFloat().coerceAtMost(1f)) })
                        }
                    }
                }
            }
            com.babsonradio.app.ui.room.ShelfBoard(dark)

            // Poster
            com.babsonradio.app.ui.room.Bay(dark) {
                Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    if (config.text.liveBanner.isNotBlank()) com.babsonradio.app.ui.room.PaperCard(dark) { Text(config.text.liveBanner, color = if (dark) com.babsonradio.app.ui.room.InkNight else com.babsonradio.app.ui.room.Ink, fontSize = 16.sp) }
                    com.babsonradio.app.ui.room.Poster(label, if (hasSong) np.title else "Babson Radio") {
                        Text(artistLine, fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 21.sp, lineHeight = 23.sp, color = com.babsonradio.app.ui.room.Ink)
                        if (hasSong && np.album.isNotBlank() && !np.showOnly) Text("From ${np.album}", Modifier.padding(top = 2.dp), fontSize = 15.sp, color = com.babsonradio.app.ui.room.PaperSub2)
                        com.babsonradio.app.ui.room.PosterProgress(if (np.duration > 0) (elapsed / np.duration.toFloat()).coerceIn(0f, 1f) else null, fmt(elapsed.toInt()), fmt(np.duration.toInt()))
                        if (hasSong && !onAir) Row(Modifier.padding(top = 2.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            val q = java.net.URLEncoder.encode("${np.title} ${np.artist}", "UTF-8")
                            com.babsonradio.app.ui.room.InkLink("Apple Music") { ctx.startActivity(Intent(Intent.ACTION_VIEW, android.net.Uri.parse("https://music.apple.com/us/search?term=$q"))) }
                            com.babsonradio.app.ui.room.InkLink("Spotify") { ctx.startActivity(Intent(Intent.ACTION_VIEW, android.net.Uri.parse("https://open.spotify.com/search/$q"))) }
                        }
                        np.next?.takeIf { it.title.isNotBlank() }?.let { Text("Next: ${it.title}${if (it.artist.isNotBlank()) " · " + it.artist else ""}", Modifier.padding(top = 6.dp), fontSize = 14.sp, color = Color(0xFF2B2721), maxLines = 1, overflow = TextOverflow.Ellipsis) }
                        when {
                            signedIn && invisible -> Text("Reactions are off in Invisible mode.", Modifier.padding(top = 14.dp), fontSize = 14.sp, color = Color(0xFF2B2721))
                            !signedIn -> Text("Sign in to react and rate.", Modifier.padding(top = 14.dp), fontSize = 14.sp, color = Color(0xFF2B2721))
                            config.features.reactions && emojis.isNotEmpty() -> com.babsonradio.app.ui.room.TearStrip(emojis.map { it to emojiLabel(it) }, reduceMotion) { vm.react(it) }
                        }
                        // The host's pinned message (it lived in the drawer, which is gone)
                        np.note?.takeIf { it.message.isNotBlank() }?.let { n ->
                            Column(Modifier.padding(top = 12.dp).fillMaxWidth().ruledBox().padding(10.dp)) {
                                if (n.headline.isNotBlank()) Text(n.headline, fontWeight = FontWeight.Bold, fontSize = 15.sp, color = Color(0xFF1B1914))
                                Text(n.message, fontSize = 14.sp, color = Color(0xFF2B2721))
                            }
                        }
                        // No drawer (Ryan, Dec 16): one "Rate this song" row on the poster; signed-in students, songs only (not show-only or live talk).
                        // There is no show rating in the app: the server averages song ratings into the show's rating.
                        if (canRate && config.features.rateSong && hasSong && !np.showOnly) PosterStars(np.title + "|" + np.artist) { vm.rateSong(it) }
                    }
                }
            }
            com.babsonradio.app.ui.room.ShelfBoard(dark)

            // Up next clipboard right above the wall calendar, one bay, so picking a day clearly changes the clipboard (Ryan, Dec 23)
            com.babsonradio.app.ui.room.Bay(dark) {
              Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    com.babsonradio.app.ui.room.Clipboard {
                    val d = pickedDay
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Bottom) {
                        Text(if (d == null || d == today.dayOfMonth) "Up next" else today.withDayOfMonth(d).format(DateTimeFormatter.ofPattern("EEE, MMM d", Locale.US)), Modifier.weight(1f), fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 24.sp, color = com.babsonradio.app.ui.room.Ink)
                    }
                    val dayItems = if (d == null || d == today.dayOfMonth) upcoming else schedule.filter { Instant.ofEpochMilli(it.startAt.toLong()).atZone(zone).toLocalDate() == today.withDayOfMonth(d) && it.source != "auto" }
                    if (dayItems.isEmpty()) Text("Music all day", Modifier.padding(vertical = 6.dp), fontSize = 15.sp, color = com.babsonradio.app.ui.room.Ink)
                    dayItems.forEachIndexed { i, it ->
                        com.babsonradio.app.ui.room.UpNextRow(Instant.ofEpochMilli(it.startAt.toLong()).atZone(zone).format(timeFmt), it.title + if (it.hosts.isNotEmpty()) " with " + it.hosts.joinToString(" and ") else "", live = it.source != "auto", last = i == dayItems.lastIndex)
                    }
                }

                val liveDays = schedule.filter { it.source != "auto" }.map { Instant.ofEpochMilli(it.startAt.toLong()).atZone(zone).toLocalDate() }.filter { YearMonth.from(it) == YearMonth.from(today) }.map { it.dayOfMonth }.toSet()
                val pd = today.withDayOfMonth(pickedDay ?: today.dayOfMonth)
                val those = schedule.filter { Instant.ofEpochMilli(it.startAt.toLong()).atZone(zone).toLocalDate() == pd && it.source != "auto" }
                Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
                    com.babsonradio.app.ui.room.WallCalendar(YearMonth.from(today), pd.dayOfMonth, liveDays,
                        pd.format(DateTimeFormatter.ofPattern("MMM d (EEE)", Locale.US)) + ": " + if (those.isEmpty()) "Music all day." else those.joinToString("; ") { s -> s.title + ", " + Instant.ofEpochMilli(s.startAt.toLong()).atZone(zone).format(timeFmt) } + ". Music the rest of the day.",
                        onPick = { pickedDay = it })
                }
              }
            }
            com.babsonradio.app.ui.room.ShelfBoard(dark, label = "Featured shows")

            // Featured sleeves stand on shelves: one row per bay (2 per row, 3 from 648 dp), two shelves; the last is the white label (Dec 23)
            val perRow = if (androidx.compose.ui.platform.LocalConfiguration.current.screenWidthDp >= 648) 3 else 2
            val tilts = listOf(6f, 4f, 7f, 5f, 4f, 6f)
            val cells: List<com.babsonradio.app.data.ScheduleItem?> = featured.take(perRow * 2 - 1) + listOf(null)
            cells.chunked(perRow).forEachIndexed { r, row ->
                com.babsonradio.app.ui.room.Bay(dark, bottom = 0.dp) {
                    Row(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.Bottom) {
                        row.forEachIndexed { c, s ->
                            val i = r * perRow + c
                            com.babsonradio.app.ui.room.Sleeve(Modifier.weight(1f), tilt = tilts[i % 6], perspective = 900f,
                                bg = if (s == null) null else Brush.linearGradient(listOf(Color(0xFF1D7850), Color(0xFF0F2A1D))), name = s?.title) {
                                if (s == null) com.babsonradio.app.ui.room.WhiteLabel()
                                else if (s.imageUrl.startsWith("http")) AsyncImage(s.imageUrl, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                            }
                        }
                        repeat(perRow - row.size) { Spacer(Modifier.weight(1f)) }
                    }
                }
                com.babsonradio.app.ui.room.ShelfBoard(dark)
            }

            // Plant bay: blue pot with pothos, leaning records
            // Things stand on the shelf (bottom padding 0); the lamp stands between the plant and the records (Ryan's phone review).
            com.babsonradio.app.ui.room.Bay(dark, Modifier.height(230.dp), bottom = 0.dp) {
                Row(Modifier.fillMaxSize(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.Bottom) {
                    com.babsonradio.app.ui.room.PotPlant(Modifier.fillMaxHeight())
                    com.babsonradio.app.ui.room.RoomLamp(dark,
                        onTap = { com.babsonradio.app.ui.room.Club.on = false; com.babsonradio.app.data.Prefs.setTheme(if (dark) "day" else "evening") },
                        onDoubleTap = { com.babsonradio.app.ui.room.Club.on = !com.babsonradio.app.ui.room.Club.on })
                    com.babsonradio.app.ui.room.LeaningRecords()
                }
            }
            // Phones: no footer plaque; the column ends on a walnut plinth (links live in Profile > About).
            com.babsonradio.app.ui.room.WalnutPlinth(dark)
            toast?.let { Text(it, Modifier.padding(12.dp), color = Tok.greenDark) }
        }
        }
        EmojiRain(vm.rain, reduceMotion)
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

private fun emojiLabel(e: String): String = when (e) { "🔥" -> "Fire"; "❤️", "❤" -> "Love"; "🦫", ":br:" -> "Beaver"; "🤘" -> "Rock"; else -> "React" }

private fun fmt(sec: Int): String = "%d:%02d".format(sec / 60, sec % 60)

/** "Rate this song" and five stars on the poster: 22 sp, gold #C9A227 when set, ink 35% when not, 34x44 touch areas. Resets per song. */
@Composable
private fun PosterStars(songKey: String, onPick: (Int) -> Unit) {
    var picked by remember(songKey) { mutableStateOf(0) }
    Row(Modifier.padding(top = 10.dp), verticalAlignment = Alignment.CenterVertically) {
        Text("Rate this song", Modifier.padding(end = 6.dp), fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = Color(0xFF2B2721))
        for (i in 1..5) Box(Modifier.size(34.dp, 44.dp)
            .semantics { role = androidx.compose.ui.semantics.Role.Button; contentDescription = "$i stars"; selected = i <= picked }
            .clickable { picked = i; onPick(i) }, contentAlignment = Alignment.Center) {
            Text(if (i <= picked) "★" else "☆", fontSize = 22.sp, color = if (i <= picked) Color(0xFFC9A227) else Color(0xFF1B1914).copy(.35f))
        }
    }
}

/** B8: full screen board for a sideways phone: big cover, title, reaction keys and the QR. */
@Composable
private fun Board(np: com.babsonradio.app.data.NowPlaying, cover: androidx.compose.ui.graphics.ImageBitmap?, emojis: List<String>, canReact: Boolean, onReact: (String) -> Unit, hue: Color?, rain: kotlinx.coroutines.flow.Flow<String>, reduceMotion: Boolean) {
    Box(Modifier.fillMaxSize().background(Color(0xFF0E0E0E)).background(hue?.copy(alpha = 0.4f) ?: Color.Transparent)) {
        Row(Modifier.fillMaxSize().padding(20.dp), horizontalArrangement = Arrangement.spacedBy(24.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.fillMaxHeight().aspectRatio(1f).background(Color(0xFF111111))) {
                if (cover != null) androidx.compose.foundation.Image(cover, "Album art for ${np.title}", Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                else androidx.compose.foundation.Image(androidx.compose.ui.res.painterResource(com.babsonradio.app.R.drawable.default_cover), "Babson Radio", Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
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

@Composable
private fun AlbumSleeveTagAt(modifier: Modifier) = SleeveTag(modifier.rotate(-4f))

/** A video episode's YouTube player on Live (youtube-nocookie embed, autoplay). */
@android.annotation.SuppressLint("SetJavaScriptEnabled")
@Composable
private fun EpisodeVideo(id: String, modifier: Modifier) {
    var web by remember { mutableStateOf<android.webkit.WebView?>(null) }
    DisposableEffect(id) { onDispose { web?.destroy() } }
    Box(modifier.background(Color.Black), contentAlignment = Alignment.Center) {
        com.babsonradio.app.ui.room.Busy("Loading the video…", dark = true)
        androidx.compose.ui.viewinterop.AndroidView(modifier = Modifier.fillMaxSize(), factory = { c ->
            android.webkit.WebView(c).apply {
                settings.javaScriptEnabled = true
                settings.mediaPlaybackRequiresUserGesture = false
                setBackgroundColor(android.graphics.Color.TRANSPARENT)
                web = this
                loadDataWithBaseURL("https://babsonradio.com", """<html><body style="margin:0;background:transparent"><iframe width="100%" height="100%" src="https://www.youtube-nocookie.com/embed/$id?playsinline=1&rel=0&autoplay=1" frameborder="0" allow="autoplay; encrypted-media" allowfullscreen></iframe></body></html>""", "text/html", "utf-8", null)
            }
        })
    }
}

/**
 * The episode card on the hero shelf (iOS match, Dec 24): the video (YouTube episodes only), "Recorded show", title, show, a seekable bar,
 * Back 15 / Play-Pause / Forward 30, the time, and Back to live. Audio-only episodes never show YouTube.
 */
@Composable
private fun EpisodeCard(e: com.babsonradio.app.data.Episode, fetching: Boolean, error: String?, modifier: Modifier) {
    val ink = com.babsonradio.app.ui.room.Ink
    val playing by PlayerConnection.playing.collectAsStateWithLifecycle()
    var pos by remember(e.id) { mutableFloatStateOf(0f) }
    var dur by remember(e.id) { mutableFloatStateOf((e.duration * 1000).toFloat()) }
    var dragging by remember { mutableStateOf<Float?>(null) }
    if (e.audio) LaunchedEffect(e.id) { while (true) { if (dragging == null) pos = PlayerConnection.position().toFloat(); PlayerConnection.duration().takeIf { it > 0 }?.let { dur = it.toFloat() }; delay(500) } }
    com.babsonradio.app.ui.room.PaperCard(false, modifier) {
        if (!e.audio && e.youtubeID.isNotBlank()) { EpisodeVideo(e.youtubeID, Modifier.fillMaxWidth().aspectRatio(16f / 9f)); Spacer(Modifier.height(12.dp)) }
        Text("Recorded show", fontSize = 13.sp, fontWeight = FontWeight.Bold, color = Color(0xFF0B6B47))
        Text(e.title, fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 22.sp, lineHeight = 24.sp, color = ink)
        if (e.showName.isNotBlank()) Text(e.showName, fontSize = 15.sp, color = Color(0xFF45403A))
        when {
            fetching -> com.babsonradio.app.ui.room.Busy("Loading the episode…", Modifier.padding(top = 8.dp))
            error != null -> Text(error, Modifier.padding(top = 8.dp), fontSize = 14.sp, color = Color(0xFFA3241A))
        }
        if (e.audio) {
            val shown = dragging ?: pos
            androidx.compose.material3.Slider(if (dur > 0) (shown / dur).coerceIn(0f, 1f) else 0f, { dragging = it * dur },
                onValueChangeFinished = { dragging?.let { PlayerConnection.seekTo(it.toLong()); pos = it }; dragging = null },
                enabled = dur > 0, colors = androidx.compose.material3.SliderDefaults.colors(thumbColor = Color(0xFF0B6B47), activeTrackColor = Color(0xFF0B6B47), inactiveTrackColor = ink.copy(.18f)))
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text(fmt((shown / 1000).toInt()), fontSize = 13.sp, color = Color(0xFF45403A))
                Spacer(Modifier.weight(1f))
                Text(if (dur > 0) fmt((dur / 1000).toInt()) else "", fontSize = 13.sp, color = Color(0xFF45403A))
            }
            Row(Modifier.fillMaxWidth().padding(top = 6.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                com.babsonradio.app.ui.auth.SteelKey("Back 15", Modifier.weight(1f)) { PlayerConnection.seekTo((PlayerConnection.position() - 15_000).coerceAtLeast(0)) }
                com.babsonradio.app.ui.auth.SteelKey(if (playing) "Pause" else "Play", Modifier.weight(1f)) { PlayerConnection.toggle() }
                com.babsonradio.app.ui.auth.SteelKey("Forward 30", Modifier.weight(1f)) { PlayerConnection.seekTo(PlayerConnection.position() + 30_000) }
            }
        }
        com.babsonradio.app.ui.auth.SteelKey("Back to live", Modifier.fillMaxWidth().padding(top = 8.dp)) { com.babsonradio.app.audio.EpisodeNow.backToLive() }
    }
}

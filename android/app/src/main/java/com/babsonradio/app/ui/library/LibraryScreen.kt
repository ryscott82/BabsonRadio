package com.babsonradio.app.ui.library

import com.babsonradio.app.ui.room.fillDown
import android.annotation.SuppressLint
import android.webkit.WebView
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.ui.draw.blur
import com.babsonradio.app.ui.room.ruledBox
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.outlined.StarBorder
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import com.babsonradio.app.ui.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.layout.Spacer
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.draw.drawBehind
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.ui.viewinterop.AndroidView
import coil3.compose.AsyncImage
import com.babsonradio.app.audio.PlayerConnection
import com.babsonradio.app.data.AppConfig
import com.babsonradio.app.data.BackendError
import com.babsonradio.app.data.Episode
import com.babsonradio.app.data.EpisodesReply
import com.babsonradio.app.data.LibraryReply
import com.babsonradio.app.data.Net
import com.babsonradio.app.data.OkReply
import com.babsonradio.app.data.obj
import com.babsonradio.app.ui.libraryColor
import com.babsonradio.app.ui.libraryOnColor
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private val CATEGORY_NAMES = mapOf("news" to "News", "talk" to "Talk", "music" to "Music", "interview" to "Interview", "podcast" to "Podcast")

/** Library tab (D1 to D6). Students only: guests and signed-out people see the locked prompt (D6). */
@Composable
fun LibraryScreen(config: AppConfig, isStudent: Boolean, me: com.babsonradio.app.data.Me? = null, onSignIn: () -> Unit) {
    if (!isStudent) { LibraryLocked(signedIn = me != null, me = me, onSignIn = onSignIn); return }

    var category by remember { mutableStateOf<String?>(null) }
    var query by remember { mutableStateOf("") }
    var all by remember { mutableStateOf<EpisodesReply?>(null) }
    var lib by remember { mutableStateOf<LibraryReply?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var open by remember { mutableStateOf<Episode?>(null) }
    var saved by remember { mutableStateOf(setOf<String>()) }
    val scope = rememberCoroutineScope()

    LaunchedEffect(Unit) {
        try {
            lib = Net.get("/api/library", LibraryReply.serializer())
            saved = lib!!.savedIds.toSet()
        } catch (e: BackendError) { error = e.message }
    }
    // Search is a server filter (?q=) after a short pause, at least searchMinChars long.
    LaunchedEffect(query) {
        if (query.length >= config.limits.searchMinChars) {
            delay(350)
            runCatching { Net.get("/api/episodes?q=" + java.net.URLEncoder.encode(query, "UTF-8"), EpisodesReply.serializer()) }.onSuccess { all = it }
        } else if (query.isEmpty() && (category != null) && all == null) {
            runCatching { Net.get("/api/episodes", EpisodesReply.serializer()) }.onSuccess { all = it }
        }
    }
    LaunchedEffect(category) {
        if (category != null && all == null) runCatching { Net.get("/api/episodes", EpisodesReply.serializer()) }.onSuccess { all = it }
    }

    fun toggleSave(e: Episode) {
        val now = e.id !in saved
        saved = if (now) saved + e.id else saved - e.id
        scope.launch { runCatching { Net.post("/api/library", obj("episodeId" to e.id, "saved" to now), OkReply.serializer()) }.onFailure { saved = if (now) saved - e.id else saved + e.id } }
    }


    LaunchedEffect(Unit) { if (all == null) runCatching { Net.get("/api/episodes", EpisodesReply.serializer()) }.onSuccess { all = it } }
    val dark = com.babsonradio.app.ui.LocalDark.current
    val ink = if (dark) com.babsonradio.app.ui.room.InkNight else com.babsonradio.app.ui.room.Ink
    val searching = query.length >= config.limits.searchMinChars
    val cats = config.library.categories.filter { it.visible }.map { it.id }.ifEmpty { CATEGORY_NAMES.keys.toList() }.filter { it in CATEGORY_NAMES }
    val everything = all?.items.orEmpty()
    val list = everything.filter { (searching || category == null || it.category.equals(category, ignoreCase = true)) }

    com.babsonradio.app.ui.room.ColumnFrame(dark, Modifier.fillMaxSize().verticalScroll(androidx.compose.foundation.rememberScrollState())) {
        com.babsonradio.app.ui.room.WalnutCrown(dark)
        com.babsonradio.app.ui.room.Bay(dark, top = com.babsonradio.app.ui.room.FirstBayTop) {
            com.babsonradio.app.ui.room.PaperCard(dark) {
                Text("Library", fontFamily = com.babsonradio.app.ui.HeadFont, fontWeight = FontWeight.Bold, fontSize = 30.sp, color = if (dark) Color(0xFF6FCF93) else Color(0xFF0B6B47))
                // .sbar: 44 tall, radius 12, ink 10 %
                Row(Modifier.padding(top = 10.dp).fillMaxWidth().height(44.dp).clip(RoundedCornerShape(12.dp)).background(ink.copy(.1f)).padding(horizontal = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Filled.Search, null, tint = ink.copy(.6f))
                    androidx.compose.foundation.text.BasicTextField(query, { query = it }, Modifier.weight(1f).padding(start = 8.dp), singleLine = true,
                        textStyle = androidx.compose.ui.text.TextStyle(fontSize = 19.sp, fontWeight = FontWeight.SemiBold, color = ink),
                        decorationBox = { inner -> if (query.isEmpty()) Text("Search shows and episodes", fontSize = 17.sp, color = ink.copy(.5f)); inner() })
                    if (query.isNotEmpty()) Box(Modifier.size(26.dp).clip(CircleShape).background(ink.copy(.35f)).clickable { query = "" }, contentAlignment = Alignment.Center) { Text("×", color = Color.White, fontWeight = FontWeight.Bold) }
                }
                // thin category tabs (Dec 15 ruling)
                Row(Modifier.padding(top = 12.dp).fillMaxWidth().horizontalScroll(androidx.compose.foundation.rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    cats.forEach { id ->
                        val on = category == id
                        Box(Modifier.clip(RoundedCornerShape(topStart = 8.dp, topEnd = 8.dp)).background(libraryColor(id).copy(if (category == null || on) 1f else .45f))
                            .clickable { category = if (on) null else id }.padding(horizontal = 12.dp, vertical = 6.dp)) {
                            Text(CATEGORY_NAMES[id] ?: id, color = libraryOnColor(id), fontWeight = FontWeight.Bold, fontSize = 15.sp)
                        }
                    }
                }
                error?.let { Text(it, Modifier.padding(top = 8.dp), color = Color(0xFFA3241A)) }
                if (searching) {
                    val top = list.take(3)
                    if (all != null && top.isEmpty()) Text("No match. Try a show name or a host.", Modifier.padding(top = 10.dp), color = ink.copy(.8f))
                    top.forEach { e -> PaperRow(e, ink, e.id in saved, { open = e }, { toggleSave(e) }) }
                }
            }
        }
        val shelves = buildList {
            val forYou = lib?.forYou.orEmpty()
            if (!searching && category == null && forYou.isNotEmpty()) add("Based on your interests" to forYou)
            val savedList = lib?.saved.orEmpty().filter { it.id in saved }
            if (!searching && category == null && savedList.isNotEmpty()) add("Saved" to savedList)
            val rest = if (searching) list.drop(3) else list
            if (rest.isNotEmpty()) add((if (category != null) "${CATEGORY_NAMES[category]} shows" else if (searching) "More results" else "All episodes") to rest)
        }
        // Records stand on shelves (Dec 23): one row per bay (2, or 3 from 648 dp) with bottom padding 0, each row ends on a shelf; at least 2 shelves.
        val perRow = if (androidx.compose.ui.platform.LocalConfiguration.current.screenWidthDp >= 648) 3 else 2
        var rowsDrawn = 0
        com.babsonradio.app.ui.room.ShelfBoard(dark, label = shelves.firstOrNull()?.first)
        shelves.forEachIndexed { si, (_, eps) ->
            val rows = eps.take(12).chunked(perRow)
            rows.forEachIndexed { r, row ->
                com.babsonradio.app.ui.room.Bay(dark, bottom = 0.dp) {
                    Row(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.Bottom) {
                        row.forEachIndexed { c, e ->
                            Box(Modifier.weight(1f)) {
                                com.babsonradio.app.ui.room.Sleeve(Modifier.fillMaxWidth().clickable { open = e }, tilt = listOf(6f, 4f, 7f, 5f)[(r * perRow + c) % 4], perspective = 900f,
                                    bg = Brush.linearGradient(listOf(libraryColor(e.category), Color(0xFF1B1B18))), name = e.title) {
                                    if (e.thumbnailURL.startsWith("http")) AsyncImage(e.thumbnailURL, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                                }
                                PlayKey(Modifier.align(Alignment.TopEnd).padding(6.dp)) { open = e }
                            }
                        }
                        repeat(perRow - row.size) { Spacer(Modifier.weight(1f)) }
                    }
                }
                rowsDrawn++
                // the next group's name goes on the shelf this row stands on
                val nextLabel = if (r == rows.lastIndex) shelves.getOrNull(si + 1)?.first else null
                com.babsonradio.app.ui.room.ShelfBoard(dark, label = nextLabel)
            }
        }
        val fillers = (2 - rowsDrawn).coerceAtLeast(0)
        repeat(fillers) { f ->
            com.babsonradio.app.ui.room.Bay(dark, Modifier.height(150.dp), bottom = 0.dp) {}
            com.babsonradio.app.ui.room.ShelfBoard(dark)
        }
        // A short Library still reaches the bottom of the phone: an empty bay and shelf take up the rest, nothing is squeezed (Dec 23).
        com.babsonradio.app.ui.room.Bay(dark, Modifier.fillDown(below = 20.dp), bottom = 0.dp) {}
        com.babsonradio.app.ui.room.ShelfBoard(dark)
    }
    open?.let { first ->
        val eps = everything.filter { it.showSlug.isNotBlank() && it.showSlug == first.showSlug }.ifEmpty { listOf(first) }.sortedByDescending { it.publishedAt }
        ShowSheet(first, eps, saved, { toggleSave(it) }) { open = null }
    }
}

/** Gatefold track key: 44 x 40, radius 8, light steel, with a dark lip (room-native-spec 14). Every show and episode has one. */
@Composable
private fun PlayKey(modifier: Modifier = Modifier, onClick: () -> Unit) {
    Box(modifier.size(44.dp, 40.dp).shadow(3.dp, RoundedCornerShape(8.dp)).clip(RoundedCornerShape(8.dp))
        .background(Brush.verticalGradient(listOf(Color(0xFFE6E8EA), Color(0xFFA2A7AC)))).clickable(onClickLabel = "Play", onClick = onClick), contentAlignment = Alignment.Center) {
        Icon(Icons.Filled.PlayArrow, "Play", tint = Color(0xFF24272A))
    }
}

@Composable
private fun PaperRow(e: Episode, ink: Color, saved: Boolean, onOpen: () -> Unit, onSave: () -> Unit) {
    Row(Modifier.fillMaxWidth().padding(top = 10.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        PlayKey(onClick = onOpen)
        Column(Modifier.weight(1f)) {
            Text(e.title, fontWeight = FontWeight.SemiBold, fontSize = 16.sp, color = ink, maxLines = 2)
            Text(e.showName, fontSize = 13.sp, color = ink.copy(.7f))
        }
        Text("Open", Modifier.clickable(onClick = onOpen).padding(6.dp), color = Color(0xFF083D28), fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
        IconButton(onSave) { Icon(if (saved) Icons.Filled.Star else Icons.Outlined.StarBorder, if (saved) "Remove from saved" else "Save", tint = ink) }
    }
}

@Composable
private fun TextButtonRow(title: String, onBack: () -> Unit) = Row(verticalAlignment = Alignment.CenterVertically) {
    IconButton(onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back to categories") }
    Text(title, style = MaterialTheme.typography.titleLarge)
}

/** Dec 13 tile spec: category color, dark gradient at the bottom, white 19 bold label (dark text on yellow). Brushed-metal grain is a texture asset added later. */
@Composable
private fun CategoryTile(id: String, onClick: () -> Unit) {
    val c = libraryColor(id)
    Box(
        Modifier.fillMaxWidth().aspectRatio(1.5f).clip(RoundedCornerShape(12.dp)).background(c).clickable(onClick = onClick),
        contentAlignment = Alignment.BottomStart,
    ) {
        Box(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color.Transparent, Color(0x99000000)))))
        Text(CATEGORY_NAMES[id] ?: id, Modifier.padding(12.dp), color = libraryOnColor(id), fontSize = 19.sp, fontWeight = FontWeight.Bold)
    }
}

@Composable
private fun EpisodeList(list: List<Episode>, saved: Set<String>, onOpen: (Episode) -> Unit, onSave: (Episode) -> Unit) {
    LazyColumn(Modifier.fillMaxSize()) { items(list, key = { it.id }) { EpisodeRow(it, it.id in saved, { onOpen(it) }, { onSave(it) }); HorizontalDivider() } }
}

@Composable
private fun EpisodeRow(e: Episode, saved: Boolean, onOpen: () -> Unit, onSave: () -> Unit) {
    ListItem(
        headlineContent = { Text(e.title, maxLines = 2) },
        supportingContent = { Text(e.showName) },
        leadingContent = { if (e.thumbnailURL.startsWith("http")) AsyncImage(e.thumbnailURL, null, Modifier.size(64.dp).clip(RoundedCornerShape(6.dp)), contentScale = ContentScale.Crop) },
        trailingContent = { IconButton(onSave) { Icon(if (saved) Icons.Filled.Star else Icons.Outlined.StarBorder, if (saved) "Remove from saved" else "Save", tint = MaterialTheme.colorScheme.primary) } },
        modifier = Modifier.clickable(onClick = onOpen),
    )
}

/**
 * D4: the show opens like the site's gatefold, on paper: cover, show and host, Save and Share, then its episodes ("tracks"), each with
 * a play key and a star. Playing one shows the YouTube player at the top and pauses the live stream; closing resumes it.
 */
@OptIn(ExperimentalMaterial3Api::class)
@SuppressLint("SetJavaScriptEnabled")
@Composable
private fun ShowSheet(first: Episode, eps: List<Episode>, saved: Set<String>, onSave: (Episode) -> Unit, onDismiss: () -> Unit) {
    var playing by remember { mutableStateOf<Episode?>(null) }
    var wasLive by remember { mutableStateOf(false) }
    val ctx = androidx.compose.ui.platform.LocalContext.current
    val paper = com.babsonradio.app.ui.room.tex(com.babsonradio.app.R.drawable.paper, tileW = 300.dp)
    val ink = com.babsonradio.app.ui.room.Ink
    fun close() { if (wasLive && !PlayerConnection.playing.value) PlayerConnection.toggle(); onDismiss() }
    androidx.compose.material3.ModalBottomSheet(onDismissRequest = { close() }, containerColor = Color(0xFFF6F2E6), contentColor = ink) {
        Column(Modifier.fillMaxWidth().background(paper).verticalScroll(androidx.compose.foundation.rememberScrollState()).padding(bottom = 28.dp)) {
            playing?.let { e ->
                if (e.youtubeID.isNotBlank() && !e.audio) {
                    var web by remember { mutableStateOf<WebView?>(null) }
                    DisposableEffect(e.id) { onDispose { web?.destroy() } }
                    AndroidView(modifier = Modifier.fillMaxWidth().aspectRatio(16f / 9f), factory = { c ->
                        WebView(c).apply {
                            settings.javaScriptEnabled = true
                            settings.mediaPlaybackRequiresUserGesture = false
                            web = this
                            loadDataWithBaseURL("https://babsonradio.com", """<html><body style="margin:0;background:#000"><iframe width="100%" height="100%" src="https://www.youtube-nocookie.com/embed/${e.youtubeID}?playsinline=1&rel=0&autoplay=1" frameborder="0" allow="autoplay; encrypted-media" allowfullscreen></iframe></body></html>""", "text/html", "utf-8", null)
                        }
                    }, update = { v -> if (v.tag != e.id) { v.tag = e.id } })
                } else Box(Modifier.fillMaxWidth().height(80.dp), contentAlignment = Alignment.Center) { Text("Audio episodes play from the website for now.", color = ink.copy(.7f)) }
            }
            Column(Modifier.padding(horizontal = 20.dp, vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                    Box(Modifier.size(if (playing == null) 84.dp else 56.dp).shadow(3.dp).background(libraryColor(first.category))) {
                        if (first.thumbnailURL.startsWith("http")) AsyncImage(first.thumbnailURL, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                    }
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(first.showName.ifBlank { first.title }, fontFamily = com.babsonradio.app.ui.HeadFont, fontWeight = FontWeight.Bold, fontSize = 24.sp, color = ink)
                        Text(CATEGORY_NAMES[first.category.lowercase()] ?: first.category, fontSize = 14.sp, color = Color(0xFF45403A))
                        if (playing == null) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            com.babsonradio.app.ui.auth.SteelKey(if (first.id in saved) "★ Saved" else "☆ Save", Modifier.width(96.dp)) { onSave(first) }
                            com.babsonradio.app.ui.auth.SteelKey("Share", Modifier.width(84.dp)) {
                                val url = if (first.showSlug.isNotBlank()) "https://babsonradio.com/shows/${first.showSlug}" else "https://babsonradio.com/library"
                                ctx.startActivity(android.content.Intent.createChooser(android.content.Intent(android.content.Intent.ACTION_SEND).setType("text/plain").putExtra(android.content.Intent.EXTRA_TEXT, url), "Share"))
                            }
                        }
                    }
                }
                if (playing != null) Text("Live radio paused while you watch. It picks up again when you close the video.",
                    Modifier.fillMaxWidth().ruledBox().padding(12.dp), fontSize = 14.sp, color = ink)
                Text("Episodes", fontFamily = com.babsonradio.app.ui.HeadFont, fontWeight = FontWeight.Bold, fontSize = 20.sp, color = Color(0xFF0B5236))
                eps.forEachIndexed { i, e ->
                    val on = playing?.id == e.id
                    Row(Modifier.fillMaxWidth().drawBehind { if (i < eps.lastIndex) drawRect(ink.copy(.18f), androidx.compose.ui.geometry.Offset(0f, size.height - 1f), androidx.compose.ui.geometry.Size(size.width, 1f)) }.padding(vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Box(Modifier.size(34.dp).shadow(2.dp, CircleShape).background(Brush.verticalGradient(listOf(Color(0xFFE6E8EA), Color(0xFFA2A7AC))), CircleShape)
                            .clickable(onClickLabel = "Play ${e.title}") { if (playing == null) wasLive = PlayerConnection.playing.value; PlayerConnection.stop(); playing = e }, contentAlignment = Alignment.Center) {
                            Icon(Icons.Filled.PlayArrow, null, tint = Color(0xFF24272A), modifier = Modifier.size(20.dp))
                        }
                        Column(Modifier.weight(1f)) {
                            Text(e.title + if (on) " · Playing" else "", fontWeight = FontWeight.SemiBold, fontSize = 15.sp, color = if (on) Color(0xFF0B5236) else ink)
                            val date = if (e.publishedAt > 0) java.time.Instant.ofEpochMilli(e.publishedAt.toLong()).atZone(java.time.ZoneId.systemDefault()).format(java.time.format.DateTimeFormatter.ofPattern("MMM d", java.util.Locale.US)) else ""
                            Text(listOf(date, if (e.duration > 0) "${(e.duration / 60).toInt()} min" else "").filter { it.isNotBlank() }.joinToString(" · "), fontSize = 12.sp, color = Color(0xFF45403A))
                        }
                        IconButton({ onSave(e) }) { Icon(if (e.id in saved) Icons.Filled.Star else Icons.Outlined.StarBorder, if (e.id in saved) "Remove from saved" else "Save", tint = if (e.id in saved) Color(0xFFC9A227) else ink.copy(.45f)) }
                    }
                }
            }
        }
    }
}


/**
 * D6: locked for guests. The Library's shelves sit behind frosted glass (blurred sleeves on the shelf, a milky pane over them),
 * with one paper prompt: sign in, or, for a signed-in guest, add a school email (A8).
 */
@Composable
private fun LibraryLocked(signedIn: Boolean, me: com.babsonradio.app.data.Me?, onSignIn: () -> Unit) {
    val dark = com.babsonradio.app.ui.LocalDark.current
    var addEmail by remember { mutableStateOf(false) }
    val ink = if (dark) com.babsonradio.app.ui.room.InkNight else com.babsonradio.app.ui.room.Ink
    com.babsonradio.app.ui.room.ColumnFrame(dark, Modifier.fillMaxSize().verticalScroll(androidx.compose.foundation.rememberScrollState())) {
        com.babsonradio.app.ui.room.WalnutCrown(dark)
        repeat(2) { row ->
            com.babsonradio.app.ui.room.Bay(dark, top = if (row == 0) com.babsonradio.app.ui.room.FirstBayTop else 18.dp) {
                Box(Modifier.fillMaxWidth().height(150.dp)) {
                    Row(Modifier.fillMaxWidth().blur(9.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        listOf("news", "talk", "music", "interview", "podcast").shuffled(kotlin.random.Random(row)).take(3).forEach { c ->
                            Box(Modifier.weight(1f).aspectRatio(1f).shadow(3.dp).background(libraryColor(c)))
                        }
                    }
                    Box(Modifier.matchParentSize().background(Color.White.copy(if (dark) .10f else .28f)))
                }
            }
            com.babsonradio.app.ui.room.ShelfBoard(dark)
        }
        com.babsonradio.app.ui.room.Bay(dark, Modifier.fillDown(below = 0.dp)) {
            com.babsonradio.app.ui.room.PaperCard(dark) {
                Text("The Library is for students", fontFamily = com.babsonradio.app.ui.HeadFont, fontWeight = FontWeight.Bold, fontSize = 24.sp, color = ink)
                Text(if (signedIn) "Add your Babson, Olin or Wellesley email to browse and save shows." else "Sign in with your school email to browse and save shows.",
                    Modifier.padding(top = 6.dp, bottom = 14.dp), fontSize = 15.sp, color = ink.copy(.8f))
                if (signedIn) com.babsonradio.app.ui.auth.GreenKey("Add your school email", Modifier.fillMaxWidth()) { addEmail = true }
                else com.babsonradio.app.ui.auth.GreenKey("Sign in", Modifier.fillMaxWidth()) { onSignIn() }
            }
        }
    }
    if (addEmail) com.babsonradio.app.ui.auth.SchoolEmailSheet(me) { addEmail = false }
}

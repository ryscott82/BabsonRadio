package com.babsonradio.app.ui.library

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
import androidx.compose.material3.OutlinedTextField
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
fun LibraryScreen(config: AppConfig, isStudent: Boolean, onSignIn: () -> Unit) {
    if (!isStudent) {
        Column(Modifier.fillMaxSize().padding(32.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
            Text("The Library is for Babson students", style = MaterialTheme.typography.titleLarge)
            Text("Sign in with your Babson email to browse and save episodes.", Modifier.padding(top = 8.dp, bottom = 16.dp), color = MaterialTheme.colorScheme.onSurfaceVariant)
            androidx.compose.material3.Button(onSignIn) { Text("Sign in") }
        }
        return
    }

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

    open?.let { EpisodeDetail(it, it.id in saved, { toggleSave(it) }) { open = null }; return }

    Column(Modifier.fillMaxSize()) {
        OutlinedTextField(query, { query = it }, Modifier.fillMaxWidth().padding(12.dp), singleLine = true, label = { Text("Search shows and episodes") })
        error?.let { Text(it, Modifier.padding(16.dp), color = MaterialTheme.colorScheme.error) }
        val searching = query.length >= config.limits.searchMinChars
        if (searching || category != null) {
            if (category != null && !searching) TextButtonRow(CATEGORY_NAMES[category] ?: category!!) { category = null }
            val list = (all?.items ?: emptyList()).filter { searching || it.category.equals(category, ignoreCase = true) }
            if (all == null) Box(Modifier.fillMaxWidth().padding(24.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
            else if (list.isEmpty()) Text("Nothing found.", Modifier.padding(24.dp), color = MaterialTheme.colorScheme.onSurfaceVariant)
            EpisodeList(list, saved, { open = it }, { toggleSave(it) })
        } else {
            val cats = config.library.categories.filter { it.visible }.map { it.id }.ifEmpty { CATEGORY_NAMES.keys.toList() }.filter { it in CATEGORY_NAMES }
            LazyVerticalGrid(GridCells.Fixed(2), Modifier.fillMaxSize(), contentPadding = androidx.compose.foundation.layout.PaddingValues(12.dp), horizontalArrangement = Arrangement.spacedBy(10.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                items(cats) { id -> CategoryTile(id) { category = id } }
                val forYou = lib?.forYou.orEmpty()
                if (forYou.isNotEmpty()) {
                    item(span = { androidx.compose.foundation.lazy.grid.GridItemSpan(2) }) { Text("Based on your interests", style = MaterialTheme.typography.titleMedium, modifier = Modifier.padding(top = 8.dp)) }
                    items(forYou.take(6), span = { androidx.compose.foundation.lazy.grid.GridItemSpan(2) }) { e -> EpisodeRow(e, e.id in saved, { open = e }, { toggleSave(e) }) }
                }
                val savedList = lib?.saved.orEmpty()
                if (savedList.isNotEmpty()) {
                    item(span = { androidx.compose.foundation.lazy.grid.GridItemSpan(2) }) { Text("Saved", style = MaterialTheme.typography.titleMedium, modifier = Modifier.padding(top = 8.dp)) }
                    items(savedList.filter { it.id in saved }, span = { androidx.compose.foundation.lazy.grid.GridItemSpan(2) }) { e -> EpisodeRow(e, true, { open = e }, { toggleSave(e) }) }
                }
            }
        }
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

/** D4: YouTube episode in the app. Starting a video stops the live stream (stream pauses while a video plays). */
@OptIn(ExperimentalMaterial3Api::class)
@SuppressLint("SetJavaScriptEnabled")
@Composable
private fun EpisodeDetail(e: Episode, saved: Boolean, onSave: () -> Unit, onBack: () -> Unit) {
    LaunchedEffect(e.id) { PlayerConnection.stop() }
    Column(Modifier.fillMaxSize()) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconButton(onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") }
            Text(e.showName, style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
            IconButton(onSave) { Icon(if (saved) Icons.Filled.Star else Icons.Outlined.StarBorder, if (saved) "Remove from saved" else "Save", tint = MaterialTheme.colorScheme.primary) }
        }
        if (e.youtubeID.isNotBlank() && !e.audio) {
            var web by remember { mutableStateOf<WebView?>(null) }
            DisposableEffect(Unit) { onDispose { web?.destroy() } }
            AndroidView(modifier = Modifier.fillMaxWidth().aspectRatio(16f / 9f), factory = { ctx ->
                WebView(ctx).apply {
                    settings.javaScriptEnabled = true
                    settings.mediaPlaybackRequiresUserGesture = false
                    web = this
                    loadDataWithBaseURL("https://babsonradio.com", """<html><body style="margin:0;background:#000"><iframe width="100%" height="100%" src="https://www.youtube-nocookie.com/embed/${e.youtubeID}?playsinline=1&rel=0" frameborder="0" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe></body></html>""", "text/html", "utf-8", null)
                }
            })
        } else Box(Modifier.fillMaxWidth().height(120.dp), contentAlignment = Alignment.Center) { Text("Audio episodes play from the website for now.", color = MaterialTheme.colorScheme.onSurfaceVariant) }
        Text(e.title, Modifier.padding(16.dp), style = MaterialTheme.typography.titleLarge)
        if (e.description.isNotBlank()) Text(e.description, Modifier.padding(horizontal = 16.dp))
    }
}

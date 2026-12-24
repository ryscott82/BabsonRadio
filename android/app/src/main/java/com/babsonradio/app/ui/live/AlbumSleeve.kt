package com.babsonradio.app.ui.live

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.SubcomposeLayout
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.min
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.babsonradio.app.data.Net
import com.babsonradio.app.ui.HeadFont
import kotlinx.serialization.Serializable

// The sleeve that opens when you tap the Live cover (site AlbumSleeve.tsx, /api/album). Ryan, Dec 24: the credits sit on the right page,
// up front (no tabs); bigger on large screens; never scrolls, the type shrinks instead.

@Serializable data class AlbumTrack(val n: Int = 0, val title: String = "", val length: Int = 0)
@Serializable data class AlbumCredit(val name: String = "", val roles: List<String> = emptyList())
@Serializable data class AlbumInfo(
    val artist: String = "", val album: String = "", val year: String = "", val genre: String = "", val label: String = "",
    val art: String = "", val appleMusic: String = "", val spotify: String = "",
    val tracks: List<AlbumTrack> = emptyList(), val producers: List<String> = emptyList(), val musicians: List<AlbumCredit> = emptyList(),
    val writers: List<String> = emptyList(), val engineers: List<String> = emptyList(), val source: String = "",
)
@Serializable data class AlbumReply(val info: AlbumInfo? = null)

private fun enc(s: String) = java.net.URLEncoder.encode(s, "UTF-8")
private fun norm(s: String) = s.lowercase().replace(Regex("\\s*[(\\[].*?[)\\]]"), "").replace(Regex("[^a-z0-9]+"), " ").trim()
private fun len(sec: Int) = if (sec <= 0) "" else "${sec / 60}:${(sec % 60).toString().padStart(2, '0')}"

/**
 * Fits [content] in the space it is given: measures it at full type size and steps the font scale down (to 55%) until it fits.
 * Nothing scrolls (Ryan, Dec 24).
 */
@Composable
private fun FitColumn(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    val scales = listOf(1f, .92f, .85f, .78f, .71f, .64f, .58f, .55f)
    SubcomposeLayout(modifier) { c ->
        var pick: androidx.compose.ui.layout.Placeable? = null
        for ((i, s) in scales.withIndex()) {
            val d = Density(density, fontScale * s)
            val p = subcompose(i) { CompositionLocalProvider(LocalDensity provides d) { Column(content = content) } }
                .first().measure(Constraints(maxWidth = c.maxWidth))
            pick = p
            if (p.height <= c.maxHeight) break
        }
        layout(c.maxWidth, c.maxHeight) { pick!!.place(0, 0) }
    }
}

@Composable
fun AlbumSleeve(title: String, artist: String, album: String, cover: ImageBitmap?, onClose: () -> Unit) {
    val ctx = LocalContext.current
    var info by remember { mutableStateOf<AlbumInfo?>(null) }
    var done by remember { mutableStateOf(album.isBlank()) }
    LaunchedEffect(artist, album) {
        if (album.isBlank()) return@LaunchedEffect
        info = runCatching { Net.getPublic("/api/album?artist=${enc(artist)}&album=${enc(album)}&title=${enc(title)}", AlbumReply.serializer()).info }.getOrNull()
        done = true
    }
    // The inside is painted from the cover (site sleevePaint): its main color blended toward a second one; ink dark or light, whichever reads.
    val (base, accent) = remember(cover) {
        val p = cover?.let { runCatching { androidx.palette.graphics.Palette.from(it.asAndroidBitmap().copy(android.graphics.Bitmap.Config.ARGB_8888, false)).generate() }.getOrNull() }
        val b = p?.dominantSwatch?.rgb?.let { Color(it) } ?: Color(0xFF1F4A34)
        val a = (p?.vibrantSwatch ?: p?.mutedSwatch)?.rgb?.let { Color(it) } ?: b
        b to a
    }
    val light = base.luminance() > .5f
    val ink = if (light) Color(0xFF1D1B17) else Color.White
    val soft = ink.copy(.74f)
    val line = ink.copy(.2f)
    val i = info
    val shownArtist = i?.artist?.ifBlank { null } ?: artist
    val shownAlbum = i?.album?.ifBlank { null } ?: album.ifBlank { title.ifBlank { "Babson Radio" } }
    val facts = listOf(shownArtist, i?.year.orEmpty(), i?.genre.orEmpty(), if ((i?.tracks?.size ?: 0) > 0) "${i!!.tracks.size} tracks" else "").filter { it.isNotBlank() }.joinToString(" · ")
    fun open(url: String) = runCatching { ctx.startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(url))) }

    Dialog(onClose, DialogProperties(usePlatformDefaultWidth = false)) {
        BoxWithConstraints(Modifier.fillMaxSize().background(Color.Black.copy(.55f))
            .clickable(remember { MutableInteractionSource() }, null) { onClose() }, contentAlignment = Alignment.Center) {
            val wide = maxWidth >= 600.dp
            // Bigger when the screen allows (Ryan): each page up to 520 dp wide on a tablet; a phone uses nearly the whole screen.
            val pageW = if (wide) min((maxWidth - 48.dp) / 2, 520.dp) else maxWidth - 28.dp
            val pageH = if (wide) min(maxHeight - 110.dp, pageW * 1.2f) else (maxHeight - 120.dp) / 2
            val paint = Brush.linearGradient(listOf(base, androidx.compose.ui.graphics.lerp(accent, base, .62f), androidx.compose.ui.graphics.lerp(accent, base, .3f)))
            val page = Modifier.width(pageW).height(pageH).shadow(10.dp, RoundedCornerShape(4.dp)).clip(RoundedCornerShape(4.dp)).background(paint)
                .clickable(remember { MutableInteractionSource() }, null) {}.padding(18.dp)

            val left: @Composable () -> Unit = {
                FitColumn(page) {
                    Row(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.Top) {
                        Box(Modifier.size(if (wide) 120.dp else 84.dp).shadow(4.dp)) {
                            if (cover != null) Image(cover, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                            else Image(androidx.compose.ui.res.painterResource(com.babsonradio.app.R.drawable.default_cover), null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                        }
                        Column(Modifier.weight(1f)) {
                            Text2(shownAlbum, ink, 26, bold = true, head = true)
                            if (facts.isNotBlank()) Text2(facts, soft, 14)
                        }
                    }
                    Row(Modifier.padding(top = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        com.babsonradio.app.ui.auth.SteelKey("Apple Music", Modifier.weight(1f)) { open(i?.appleMusic?.ifBlank { null } ?: "https://music.apple.com/us/search?term=${enc("$shownArtist $shownAlbum")}") }
                        com.babsonradio.app.ui.auth.SteelKey("Spotify", Modifier.weight(1f)) { open(i?.spotify?.ifBlank { null } ?: "https://open.spotify.com/search/${enc("$shownArtist $shownAlbum")}") }
                    }
                    Spacer(Modifier.height(12.dp))
                    Text2("Tracks", ink, 18, bold = true, head = true)
                    if (!done) SleeveBusy("Looking up the track list…", soft) else if (i == null || i.tracks.isEmpty()) Text2("The track list for this album is not available right now.", soft, 14)
                    i?.tracks?.forEach { t ->
                        val on = norm(t.title) == norm(title)
                        Row(Modifier.fillMaxWidth().padding(vertical = 3.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            Text2(if (on) "▶" else "${t.n}", if (on) (if (light) Color(0xFF0B6B47) else Color(0xFF70EE86)) else soft, 14, Modifier.width(22.dp))
                            Text2(t.title + if (on) " · Playing" else "", ink, 15, Modifier.weight(1f), bold = on)
                            Text2(len(t.length), soft, 13)
                        }
                    }
                }
            }
            val right: @Composable () -> Unit = {
                FitColumn(page) {
                    Text2("Credits", ink, 24, bold = true, head = true)
                    Spacer(Modifier.height(6.dp))
                    val rows = buildList {
                        if (i != null) {
                            if (i.producers.isNotEmpty()) add("Produced by" to i.producers.joinToString(", "))
                            if (i.writers.isNotEmpty()) add("Written by" to i.writers.joinToString(", "))
                            if (i.engineers.isNotEmpty()) add("Engineered by" to i.engineers.joinToString(", "))
                            if (i.label.isNotBlank()) add("Label" to i.label)
                        }
                    }
                    when {
                        !done -> SleeveBusy("Looking up credits…", soft)
                        i == null -> Text2("Credits are not available yet.", soft, 15)
                        rows.isEmpty() && i.musicians.isEmpty() -> Text2("Full credits for this album are coming soon.", soft, 15)
                    }
                    rows.forEach { (k, v) ->
                        Column(Modifier.fillMaxWidth().padding(vertical = 5.dp)) {
                            Text2(k, soft, 13, bold = true)
                            Text2(v, ink, 16)
                        }
                    }
                    if (i != null && i.musicians.isNotEmpty()) {
                        Spacer(Modifier.height(8.dp))
                        Text2("Musicians", ink, 18, bold = true, head = true)
                        i.musicians.forEach { m ->
                            Row(Modifier.fillMaxWidth().padding(vertical = 3.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                Text2(m.name, ink, 15, Modifier.weight(1f), bold = true)
                                if (m.roles.isNotEmpty()) Text2(m.roles.joinToString(", "), soft, 14, Modifier.weight(1f))
                            }
                            Box(Modifier.fillMaxWidth().height(1.dp).background(line))
                        }
                    }
                    if (i != null && i.source.isNotBlank()) Text2("Source: ${i.source}", soft, 12, Modifier.padding(top = 8.dp))
                }
            }

            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text("Put it back ×", Modifier.align(Alignment.End).padding(end = 14.dp, bottom = 10.dp).clip(RoundedCornerShape(16.dp))
                    .background(Color.White.copy(.9f)).clickable { onClose() }.padding(horizontal = 14.dp, vertical = 8.dp),
                    fontWeight = FontWeight.SemiBold, fontSize = 15.sp, color = Color(0xFF1D1B17))
                if (wide) Row(horizontalArrangement = Arrangement.spacedBy(2.dp)) { left(); right() }
                else Column(verticalArrangement = Arrangement.spacedBy(10.dp)) { left(); right() }
            }
        }
    }
}

@Composable
private fun Text(text: String, modifier: Modifier, fontWeight: FontWeight, fontSize: androidx.compose.ui.unit.TextUnit, color: Color) =
    androidx.compose.material3.Text(text, modifier, fontWeight = fontWeight, fontSize = fontSize, color = color)

@Composable
private fun Text2(text: String, color: Color, size: Int, modifier: Modifier = Modifier, bold: Boolean = false, head: Boolean = false) =
    androidx.compose.material3.Text(text, modifier, color = color, fontSize = size.sp, lineHeight = (size * 1.22f).sp,
        fontWeight = if (bold) FontWeight.Bold else FontWeight.Normal, fontFamily = if (head) HeadFont else null, overflow = TextOverflow.Clip)

/** The hint on the Live cover (Ryan, Dec 24: show and remind people the album opens): a small paper tag until the sleeve has been opened once. */
@Composable
fun SleeveTag(modifier: Modifier = Modifier) {
    val paper = com.babsonradio.app.ui.room.tex(com.babsonradio.app.R.drawable.paper, tileW = 300.dp)
    androidx.compose.material3.Text("Tap for album info", modifier.shadow(3.dp, RoundedCornerShape(2.dp)).background(Color(0xFFF6F2E6)).background(paper)
        .padding(horizontal = 10.dp, vertical = 5.dp), fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = com.babsonradio.app.ui.room.Ink)
}

@Composable
private fun SleeveBusy(text: String, color: Color) = Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
    androidx.compose.material3.CircularProgressIndicator(Modifier.size(16.dp), color = color, strokeWidth = 2.dp)
    Text2(text, color, 14)
}

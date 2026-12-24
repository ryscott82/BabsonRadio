package com.babsonradio.app.ui.profile

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.babsonradio.app.BuildConfig
import com.babsonradio.app.contacts.ContactSync
import com.babsonradio.app.data.AppConfig
import com.babsonradio.app.data.AuthRepo
import com.babsonradio.app.data.BackendError
import com.babsonradio.app.data.Me
import com.babsonradio.app.data.Net
import com.babsonradio.app.data.OkReply
import com.babsonradio.app.data.PushPrefs
import com.babsonradio.app.data.obj
import com.babsonradio.app.push.PushRegistrar
import com.babsonradio.app.ui.HeadFont
import com.babsonradio.app.ui.OutlinedTextField
import com.babsonradio.app.ui.auth.GreenKey
import com.babsonradio.app.ui.auth.SteelKey
import com.babsonradio.app.ui.room.Bay
import com.babsonradio.app.ui.room.ColumnFrame
import com.babsonradio.app.ui.room.Ink
import com.babsonradio.app.ui.room.InkNight
import com.babsonradio.app.ui.room.PaperCard
import com.babsonradio.app.ui.room.ShelfBoard
import com.google.firebase.messaging.FirebaseMessaging
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import kotlinx.serialization.Serializable

/*
 * Profile and settings (F1 to F10, Dec 15 revision): styled as Babson Radio, not the phone's Settings app.
 * Walnut column, green-wall bays with shelves between them, a paper sheet per group (dark metal at night, brand rule W-3b),
 * green ring icons, our own metal-knob switches, thin tabs. Sub-pages get the native top app bar with a back arrow (Ryan, Dec 13).
 */

private enum class Page(val title: String) {
    Home("Profile"), Edit("Edit profile"), Friends("Friends"), Ratings("My ratings"), Notifications("Notifications"),
    Privacy("Privacy"), Contact("Contact the station"), About("About"), Delete("Delete account")
}

private val LocalNight = staticCompositionLocalOf { false }
@Composable private fun ink() = if (LocalNight.current) InkNight else Ink
@Composable private fun sub() = if (LocalNight.current) Color(0xFFC9C4B8) else Color(0xFF5A544A)
@Composable private fun head() = if (LocalNight.current) Color(0xFF6FCF93) else Color(0xFF0B6B47)
@Composable private fun danger() = if (LocalNight.current) Color(0xFFFF8A73) else Color(0xFFB3261E)

/** The site's avatar colors (lib/profile.ts AVATAR_COLORS). Ids are what the server saves. */
private val AVATARS = listOf(
    "babson-green" to 0xFF006644, "courtyard" to 0xFF597C31, "sherwood" to 0xFF9EB28F, "alfresco" to 0xFF567B8A,
    "bright-gold" to 0xFFDDD055, "mango" to 0xFFEEAF00, "ochre" to 0xFFAD9001, "peacock" to 0xFF368180,
    "summer-nights" to 0xFF005172, "englewood" to 0xFF6C6F70, "daphne" to 0xFFC7D28A, "cedar-key" to 0xFFDAD7CB,
    "blue-heather" to 0xFFC6D3D7, "beach-haven" to 0xFFEDE8C4,
)
private fun avatarColor(id: String) = Color(AVATARS.firstOrNull { it.first == id }?.second ?: 0xFF006644)
/** Dark letters on light picks (the site's avatarInk rule, simplified to luminance). */
private fun avatarInk(c: Color) = if (0.299 * c.red + 0.587 * c.green + 0.114 * c.blue > .62) Color(0xFF1B1914) else Color.White

@Serializable private data class ShowRating(val occId: String = "", val showKey: String = "", val title: String = "", val stars: Int = 0, val at: Double = 0.0)
@Serializable private data class SongRating(val songId: String = "", val title: String = "", val artist: String = "", val stars: Int = 0, val at: Double = 0.0)
@Serializable private data class MyRatings(val shows: List<ShowRating> = emptyList(), val songs: List<SongRating> = emptyList())

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ProfileScreen(config: AppConfig, me: Me?, signedIn: Boolean, onSignIn: () -> Unit) {
    val ctx = LocalContext.current
    val dark = com.babsonradio.app.ui.LocalDark.current
    fun open(url: String) = runCatching { ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }
    var page by rememberSaveable { mutableStateOf(Page.Home) }
    BackHandler(page != Page.Home) { page = if (page == Page.Delete) Page.Privacy else Page.Home }

    // Shared state that survives moving between sub-pages.
    var friends by remember { mutableStateOf<List<String>?>(null) }
    var ratings by remember { mutableStateOf<MyRatings?>(null) }
    var push by remember { mutableStateOf(PushPrefs()) }
    var signOut by remember { mutableStateOf(false) }
    LaunchedEffect(signedIn) {
        if (!signedIn) return@LaunchedEffect
        ratings = runCatching { Net.get("/api/me/ratings", MyRatings.serializer()) }.getOrNull()
        val token = runCatching { FirebaseMessaging.getInstance().token.await() }.getOrNull()
        if (token != null) runCatching { Net.get("/api/me/push?token=" + Uri.encode(token), PushPrefs.serializer()) }.onSuccess { push = it }
    }

    Scaffold(containerColor = Color.Transparent, topBar = {
        // In the sheet: no top bar on the profile home (no title text, Ryan Dec 16); sub-pages get a back arrow and their name.
        if (page != Page.Home) TopAppBar(title = { Text(page.title, fontFamily = HeadFont, fontWeight = FontWeight.Bold) },
            colors = TopAppBarDefaults.topAppBarColors(containerColor = if (dark) Color(0xFF1C1A17) else Color(0xFFF6F2E6)),
            navigationIcon = { if (page != Page.Home) IconButton({ page = if (page == Page.Delete) Page.Privacy else Page.Home }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") } },
            actions = { if (page == Page.Friends) TextButton({
                ctx.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, "Listen to Babson Radio with me: https://babsonradio.com"), "Invite"))
            }) { Text("Invite", color = head()) } })
    }) { pad ->
        CompositionLocalProvider(LocalNight provides dark) {
            ColumnFrame(dark, Modifier.fillMaxSize().padding(pad).verticalScroll(rememberScrollState()), rails = false) {
                if (!signedIn) {
                    Sheet {
                        Text("Sign in to see your profile", fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 24.sp, color = ink())
                        Spacer(Modifier.height(12.dp))
                        GreenKey("Sign in", Modifier.fillMaxWidth()) { onSignIn() }
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) { TextButton({ open(config.links.privacy) }) { Text("Privacy policy", color = head()) } }
                    }
                    return@ColumnFrame
                }
                when (page) {
                    Page.Home -> Home(config, me, friends?.size, ratings, { page = it }, { signOut = true })
                    Page.Edit -> EditProfile(me) { page = Page.Home }
                    Page.Friends -> FriendsPage(config, me, friends) { friends = it }
                    Page.Ratings -> RatingsPage(ratings)
                    Page.Notifications -> NotificationsPage(push) { push = it }
                    Page.Privacy -> PrivacyPage(config, me, friends, { friends = it }, ::open) { page = Page.Delete }
                    Page.Contact -> ContactPage(me)
                    Page.About -> AboutPage(config, ::open)
                    Page.Delete -> DeletePage()
                }
            }
        }
    }
    // F10: one short confirm, Babson Radio keys rather than system text buttons.
    if (signOut) androidx.compose.material3.AlertDialog(onDismissRequest = { signOut = false }, containerColor = Color(0xFFF6F2E6),
        title = { Text("Sign out?", fontFamily = HeadFont, fontWeight = FontWeight.Bold, color = Ink) },
        text = { Text("You can keep listening to Live without an account.", color = Ink) },
        confirmButton = { GreenKey("Sign out", Modifier.width(120.dp), big = false) { signOut = false; AuthRepo.signOut() } },
        dismissButton = { SteelKey("Cancel", Modifier.width(100.dp)) { signOut = false } })
}

// ---------------------------------------------------------------- parts

/** One group: a green-wall bay holding a paper sheet, then a shelf. */
@Composable
private fun Sheet(title: String? = null, content: @Composable ColumnScope.() -> Unit) {
    val dark = LocalNight.current
    Bay(dark) {
        PaperCard(dark) {
            if (title != null) Text(title, Modifier.padding(bottom = 4.dp), fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 20.sp, color = head())
            content()
        }
    }
    ShelfBoard(dark)
}

/** The green ring icon at the start of a row. */
@Composable
private fun Ring(glyph: String, tint: Color) = Box(Modifier.size(28.dp).border(1.5.dp, tint, CircleShape), contentAlignment = Alignment.Center) {
    Text(glyph, fontSize = 13.sp, color = tint)
}

/** A row on the sheet: optional ring, title and sub line, a value or a control, a hairline under it. */
@Composable
private fun SheetRow(title: String, subLine: String? = null, ring: Pair<String, Color>? = null, value: String? = null, color: Color? = null,
                     last: Boolean = false, chevron: Boolean = false, onClick: (() -> Unit)? = null, trailing: (@Composable () -> Unit)? = null) {
    val line = ink().copy(.14f)
    Row(Modifier.fillMaxWidth().heightIn(min = 52.dp)
        .then(if (onClick != null) Modifier.clickable(role = Role.Button) { onClick() } else Modifier)
        .drawBehind { if (!last) drawRect(line, Offset(0f, size.height - 1f), Size(size.width, 1f)) }
        .padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        ring?.let { Ring(it.first, it.second) }
        Column(Modifier.weight(1f)) {
            Text(title, fontSize = 17.sp, fontWeight = FontWeight.Medium, color = color ?: ink())
            if (subLine != null) Text(subLine, fontSize = 13.sp, color = sub(), lineHeight = 17.sp)
        }
        value?.let { Text(it, fontSize = 15.sp, color = sub()) }
        trailing?.invoke()
        if (chevron || (onClick != null && trailing == null)) Text("›", fontSize = 20.sp, color = ink())
    }
}

/** Thin tabs (the Library's .tabs): text with a green underline on the picked one. */
@Composable
private fun ThinTabs(tabs: List<String>, picked: Int, onPick: (Int) -> Unit) {
    val g = head(); val line = ink().copy(.15f)
    Row(Modifier.fillMaxWidth().drawBehind { drawRect(line, Offset(0f, size.height - 1f), Size(size.width, 1f)) }) {
        tabs.forEachIndexed { i, t ->
            Box(Modifier.weight(1f).semantics { role = Role.Tab; selected = i == picked }.clickable { onPick(i) }
                .drawBehind { if (i == picked) drawRect(g, Offset(0f, size.height - 3.dp.toPx()), Size(size.width, 3.dp.toPx())) }
                .padding(vertical = 10.dp), contentAlignment = Alignment.Center) {
                Text(t, fontSize = 16.sp, fontWeight = if (i == picked) FontWeight.Bold else FontWeight.Medium, color = if (i == picked) ink() else sub())
            }
        }
    }
}

@Composable
private fun Avatar(name: String, colorId: String, size: Int = 72) {
    val c = avatarColor(colorId)
    val initials = name.split(" ").filter { it.isNotBlank() }.take(2).joinToString("") { it.first().uppercase() }.ifBlank { "?" }
    Box(Modifier.size(size.dp).shadow(3.dp, CircleShape).background(c, CircleShape), contentAlignment = Alignment.Center) {
        Text(initials, fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = (size * .36).sp, color = avatarInk(c))
    }
}

@Composable
private fun Pill(text: String) = Text(text, Modifier.clip(RoundedCornerShape(12.dp)).background(head().copy(.16f)).padding(horizontal = 9.dp, vertical = 3.dp),
    fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = head())

/** The room's metal-knob switch: a recessed track (green when on) with a brushed-steel knob. */
@Composable
private fun MetalSwitch(checked: Boolean, enabled: Boolean = true, onCheckedChange: (Boolean) -> Unit) {
    val x by androidx.compose.animation.core.animateDpAsState(if (checked) 22.dp else 2.dp, label = "knob")
    Box(Modifier.size(52.dp, 30.dp)
        .semantics { role = Role.Switch; stateDescription = if (checked) "On" else "Off" }
        .then(if (enabled) Modifier.clickable { onCheckedChange(!checked) } else Modifier)
        .clip(RoundedCornerShape(15.dp))
        .background(if (checked) Color(0xFF0B6B47).copy(if (enabled) 1f else .5f) else Color(0xFF6B6F74))
        .drawWithContent { drawContent(); drawRect(Brush.verticalGradient(listOf(Color.Black.copy(.45f), Color.Transparent), 0f, 6.dp.toPx())) }) {
        Box(Modifier.offset(x = x, y = 2.dp).size(26.dp).shadow(3.dp, CircleShape)
            .background(Brush.radialGradient(listOf(Color(0xFFF4F5F6), Color(0xFF8D9094))), CircleShape))
    }
}

@Composable
private fun Note(text: String, error: Boolean = false) = Text(text, Modifier.fillMaxWidth().padding(vertical = 6.dp), fontSize = 14.sp, color = if (error) danger() else head())

// ---------------------------------------------------------------- F1 home

@Composable
private fun Home(config: AppConfig, me: Me?, friendCount: Int?, ratings: MyRatings?, go: (Page) -> Unit, onSignOut: () -> Unit) {
    val name = listOf(me?.firstName, me?.lastName).filter { !it.isNullOrBlank() }.joinToString(" ").ifBlank { "Your profile" }
    Sheet {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(16.dp)) {
            Avatar(name, me?.avatarColor ?: "babson-green")
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(name, fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 24.sp, color = ink())
                val year = me?.gradYear?.takeIf { it.matches(Regex("\\d{4}")) }?.let { "Class of $it" }
                Text(listOfNotNull(me?.username?.takeIf { it.isNotBlank() }, year).joinToString(" · ").ifBlank { me?.email ?: "" }, fontSize = 14.sp, color = sub())
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    if (me?.studioTrained == true) Pill("Studio trained")
                    if (me?.radioTrained == true) Pill("Radio host")
                }
            }
        }
    }
    val g = head()
    var addEmail by remember { mutableStateOf(false) }
    if (me != null && me.level == "guest") Sheet {
        SheetRow("Add your school email", "Students get the Library and the studio.", ring = "@" to g, last = true, onClick = { addEmail = true })
    }
    if (addEmail) com.babsonradio.app.ui.auth.SchoolEmailSheet(me) { addEmail = false }
    Sheet {
        SheetRow("Edit profile", ring = "✎" to g, onClick = { go(Page.Edit) })
        if (config.features.contactSuggestions && me?.isStudent == true)
            SheetRow("Friends", ring = "☺" to Color(0xFF4A97D4), value = friendCount?.toString(), onClick = { go(Page.Friends) })
        SheetRow("My ratings", ring = "★" to Color(0xFFC4BD3D), value = ratings?.let { (it.shows.size + it.songs.size).toString() }, last = true, onClick = { go(Page.Ratings) })
    }
    Sheet("Settings") {
        SheetRow("Notifications", ring = "♪" to Color(0xFFDD6849), onClick = { go(Page.Notifications) })
        if (config.features.albumHue) {
            val hue by com.babsonradio.app.data.Prefs.albumHue.collectAsStateWithLifecycle()
            SheetRow("Album colors at night", "Tint the Live room with the cover's color.", ring = "☾" to ink()) {
                MetalSwitch(hue) { com.babsonradio.app.data.Prefs.setAlbumHue(it) }
            }
        }
        SheetRow("Privacy", ring = "⚿" to ink(), last = true, onClick = { go(Page.Privacy) })
    }
    Sheet {
        SheetRow("Contact the station", ring = "✉" to g, onClick = { go(Page.Contact) })
        SheetRow("About", ring = "i" to ink(), last = true, onClick = { go(Page.About) })
    }
    Sheet { SheetRow("Sign out", color = danger(), last = true, onClick = onSignOut) }
}

// ---------------------------------------------------------------- F2 edit profile

@Composable
private fun EditProfile(me: Me?, onDone: () -> Unit) {
    var first by remember { mutableStateOf(me?.firstName ?: "") }
    var last by remember { mutableStateOf(me?.lastName ?: "") }
    var color by remember { mutableStateOf(me?.avatarColor ?: "babson-green") }
    var year by remember { mutableStateOf(me?.gradYear ?: "") }
    var busy by remember { mutableStateOf(false) }
    var err by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    val base = java.time.LocalDate.now().let { if (it.monthValue >= 7) it.year + 1 else it.year }
    Sheet {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) { Avatar("$first $last", color, 84) }
        Spacer(Modifier.height(12.dp))
        Text("Color", fontWeight = FontWeight.SemiBold, color = ink())
        androidx.compose.foundation.layout.FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            AVATARS.forEach { (id, hex) ->
                Box(Modifier.size(34.dp).semantics { selected = id == color; role = Role.RadioButton }.clickable { color = id }
                    .then(if (id == color) Modifier.border(2.5.dp, ink(), CircleShape) else Modifier).padding(4.dp).background(Color(hex), CircleShape))
            }
        }
        Spacer(Modifier.height(12.dp))
        OutlinedTextField(first, { first = it }, Modifier.fillMaxWidth(), label = { Text("First name") }, singleLine = true)
        OutlinedTextField(last, { last = it }, Modifier.fillMaxWidth(), label = { Text("Last name") }, singleLine = true)
        Spacer(Modifier.height(8.dp))
        Text("Class of", fontWeight = FontWeight.SemiBold, color = ink())
        androidx.compose.foundation.layout.FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            ((base - 1..base + 3).map { it.toString() } + listOf("alumni", "staff")).forEach { y ->
                val on = y == year
                Text(y.replaceFirstChar { it.uppercase() }, Modifier.clip(RoundedCornerShape(16.dp)).background(if (on) head() else ink().copy(.08f))
                    .semantics { selected = on }.clickable { year = if (on) "" else y }.padding(horizontal = 12.dp, vertical = 6.dp),
                    color = if (on) Color.White else ink(), fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
            }
        }
        err?.let { Note(it, error = true) }
        Spacer(Modifier.height(12.dp))
        GreenKey("Save", Modifier.fillMaxWidth(), enabled = !busy && first.isNotBlank() && last.isNotBlank(), busy = busy) {
            busy = true; err = null
            scope.launch {
                try {
                    Net.post("/api/me", obj("firstName" to first.trim(), "lastName" to last.trim(), "avatarColor" to color, "gradYear" to year), OkReply.serializer())
                    AuthRepo.refreshMe(); onDone()
                } catch (e: BackendError) { err = e.message } finally { busy = false }
            }
        }
    }
}

// ---------------------------------------------------------------- F3 friends

@Composable
private fun FriendsPage(config: AppConfig, me: Me?, friends: List<String>?, setFriends: (List<String>) -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var tab by remember { mutableStateOf(0) }
    var err by remember { mutableStateOf<String?>(null) }
    val granted = ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_CONTACTS) == PackageManager.PERMISSION_GRANTED
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
        if (ok) scope.launch { runCatching { ContactSync.sync(ctx) }.onSuccess(setFriends).onFailure { err = (it as? BackendError)?.message ?: "Couldn't check contacts." } }
        else err = "Contacts are off. You can turn them on in Android settings."
    }
    LaunchedEffect(granted) { if (granted && friends == null) runCatching { ContactSync.sync(ctx) }.onSuccess(setFriends) }
    Sheet { ThinTabs(listOf("Friends", "Suggestions"), tab) { tab = it } }
    if (me?.invisible == true) Sheet { Text("You're in invisible mode, so friends can't see you and suggestions are off.", fontSize = 15.sp, color = ink()) }
    else if (tab == 0) Sheet(friends?.let { "${it.size} friends" } ?: "Friends") {
        err?.let { Note(it, error = true) }
        when {
            friends == null && !granted -> {
                Text("We use your contacts to help connect you with your friends, and people in Babson Sound with similar interests.", fontSize = 15.sp, color = ink())
                Spacer(Modifier.height(10.dp))
                GreenKey("Find friends", Modifier.fillMaxWidth(), big = false) { launcher.launch(Manifest.permission.READ_CONTACTS) }
            }
            friends.isNullOrEmpty() -> Text("No friends on Babson Radio yet.", fontSize = 15.sp, color = sub())
            else -> friends.orEmpty().let { fl -> fl.forEachIndexed { i, n ->
                Row(Modifier.fillMaxWidth().padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Avatar(n, AVATARS[(n.hashCode() and 0x7fffffff) % AVATARS.size].first, 40)
                    Text(n, Modifier.weight(1f), fontSize = 16.sp, fontWeight = FontWeight.Medium, color = ink())
                }
                if (i < fl.lastIndex) Box(Modifier.fillMaxWidth().height(1.dp).background(ink().copy(.14f))) }
            }
        }
    } else Sheet("People you may know") {
        // The server has no friend requests or suggestion list yet; contact matches are the only source (logged in inferences.md).
        Text("Suggestions come from your contacts when Find friends is on in Privacy.", fontSize = 15.sp, color = sub())
        Spacer(Modifier.height(10.dp))
        SteelKey("Invite a friend", Modifier.fillMaxWidth()) {
            ctx.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, "Listen to Babson Radio with me: https://babsonradio.com"), "Invite"))
        }
    }
}

// ---------------------------------------------------------------- F4 ratings

@Composable
private fun RatingsPage(r: MyRatings?) {
    var tab by remember { mutableStateOf(0) }
    val fmt = java.time.format.DateTimeFormatter.ofPattern("MMM d", java.util.Locale.US)
    fun date(ms: Double) = if (ms > 0) java.time.Instant.ofEpochMilli(ms.toLong()).atZone(java.time.ZoneId.systemDefault()).format(fmt) else ""
    Sheet { ThinTabs(listOf("Songs", "Shows"), tab) { tab = it } }
    Sheet {
        val rows: List<Triple<String, String, Int>> = if (tab == 0) r?.songs?.map { Triple(it.title, listOf(it.artist, date(it.at)).filter { s -> s.isNotBlank() }.joinToString(" · "), it.stars) } ?: emptyList()
            else r?.shows?.map { Triple(it.title.ifBlank { "Show" }, date(it.at), it.stars) } ?: emptyList()
        if (r == null) com.babsonradio.app.ui.room.Busy("Loading your ratings…")
        else if (rows.isEmpty()) Text(if (tab == 0) "Songs you rate on Live show up here." else "Shows you rate show up here.", fontSize = 15.sp, color = sub())
        rows.forEachIndexed { i, (t, s, stars) ->
            SheetRow(t, s.ifBlank { null }, last = i == rows.lastIndex) {
                Text("★".repeat(stars.coerceIn(0, 5)) + "☆".repeat(5 - stars.coerceIn(0, 5)), color = Color(0xFFC9A227), fontSize = 16.sp,
                    modifier = Modifier.semantics(mergeDescendants = true) { stateDescription = "$stars of 5 stars" })
            }
        }
    }
}

// ---------------------------------------------------------------- F5 notifications

@Composable
private fun NotificationsPage(push: PushPrefs, setPush: (PushPrefs) -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val notifLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { PushRegistrar.registerCurrent() }
    fun set(birthday: Boolean? = null, announcements: Boolean? = null) {
        if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) notifLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        val task = runCatching { FirebaseMessaging.getInstance().token }.getOrNull() ?: return
        task.addOnSuccessListener { t -> scope.launch { runCatching { Net.post("/api/me/push", obj("token" to t, "birthday" to birthday, "announcements" to announcements), PushPrefs.serializer()) }.onSuccess(setPush) } }
    }
    // Only these two kinds are per-person on the server today (USER_KINDS). Reminders are set one show at a time; strikes always arrive.
    Sheet("Shows") {
        SheetRow("Reminders I set", "10 minutes before. Set them on any show in Schedule.", last = true)
    }
    Sheet("Studio") {
        SheetRow("Strikes and warnings", "Always on", last = true)
    }
    Sheet("Babson Sound") {
        SheetRow("News from the station") { MetalSwitch(push.announcements) { set(announcements = it) } }
        SheetRow("Birthday message", last = true) { MetalSwitch(push.birthday) { set(birthday = it) } }
    }
    Sheet {
        SheetRow("Sounds and banners", "Android settings for each kind", last = true, onClick = {
            ctx.startActivity(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, ctx.packageName))
        })
    }
}

// ---------------------------------------------------------------- F6 privacy

@Composable
private fun PrivacyPage(config: AppConfig, me: Me?, friends: List<String>?, setFriends: (List<String>) -> Unit, open: (String) -> Unit, onDelete: () -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var invisible by remember(me?.invisible) { mutableStateOf(me?.invisible == true) }
    var contacts by remember { mutableStateOf(ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_CONTACTS) == PackageManager.PERMISSION_GRANTED) }
    var msg by remember { mutableStateOf<Pair<String, Boolean>?>(null) }
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
        contacts = ok
        if (ok) scope.launch { runCatching { ContactSync.sync(ctx) }.onSuccess(setFriends) } else msg = "Contacts are off. You can turn them on in Android settings." to true
    }
    Sheet {
        if (config.features.invisibleMode) SheetRow("Invisible mode", "Friends don't see what you listen to") {
            MetalSwitch(invisible) { v -> invisible = v; scope.launch { runCatching { Net.post("/api/me", obj("invisible" to v), OkReply.serializer()); AuthRepo.refreshMe() }.onFailure { invisible = !v } } }
        }
        if (config.features.contactSuggestions && me?.isStudent == true) SheetRow("Find friends from my contacts", "We use your contacts to help connect you with your friends, and people in Babson Sound with similar interests.", last = true) {
            MetalSwitch(contacts) { on ->
                if (on) launcher.launch(Manifest.permission.READ_CONTACTS)
                else ctx.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + ctx.packageName)))
            }
        }
    }
    Sheet("Your data") {
        msg?.let { Note(it.first, it.second) }
        SheetRow("Download my data", "Emailed to you, within 30 days", onClick = {
            scope.launch {
                msg = try { Net.post("/api/me/export", obj(), OkReply.serializer()); "We'll email it to ${me?.email ?: "your account email"} within 30 days." to false }
                catch (e: BackendError) { when (e.status) { 404 -> "Data download isn't switched on yet."; 401 -> "Sign in again, then try once more."; 429 -> "You already asked today. Try again tomorrow."; else -> e.message ?: "Something went wrong." } to true }
            }
        })
        SheetRow("Ask us to correct something", onClick = { open("mailto:${config.text.supportEmail}?subject=" + Uri.encode("Correct my data")) })
        SheetRow("Privacy policy", color = head(), last = true, onClick = { open(config.links.privacy) })
    }
    Sheet { SheetRow("Delete account", color = danger(), last = true, onClick = onDelete) }
}

// ---------------------------------------------------------------- F7 contact the station

@Composable
private fun ContactPage(me: Me?) {
    var tab by remember { mutableStateOf(1) }
    var text by remember { mutableStateOf("") }
    var device by remember { mutableStateOf(true) }
    var busy by remember { mutableStateOf(false) }
    var sent by remember { mutableStateOf(false) }
    var err by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    if (sent) {
        Sheet {
            Column(Modifier.fillMaxWidth().padding(vertical = 24.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Box(Modifier.size(64.dp).background(Color(0xFF0B6B47), CircleShape), contentAlignment = Alignment.Center) { Text("✓", fontSize = 30.sp, color = Color.White) }
                Text("Sent", fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 24.sp, color = ink())
                Text("Thanks. We read every message.", fontSize = 15.sp, color = sub(), textAlign = TextAlign.Center)
            }
        }
        return
    }
    Sheet {
        Text("Talk to the station or report a problem.", fontSize = 14.sp, color = sub())
        ThinTabs(listOf("Message", "Problem", "Idea"), tab) { tab = it }
        Spacer(Modifier.height(10.dp))
        Text(when (tab) { 0 -> "Your message"; 1 -> "What happened?"; else -> "What should we add?" }, fontWeight = FontWeight.SemiBold, color = ink())
        OutlinedTextField(text, { if (it.length <= 2000) text = it }, Modifier.fillMaxWidth().heightIn(min = 140.dp), minLines = 5)
        Text("The box grows as you type.", fontSize = 12.sp, color = sub())
        if (tab == 1) Row(Modifier.padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            MetalSwitch(device) { device = it }
            Text("Include app version and phone model", fontSize = 14.sp, color = ink())
        }
        err?.let { Note(it, error = true) }
        Spacer(Modifier.height(12.dp))
        GreenKey("Send", Modifier.fillMaxWidth(), enabled = !busy && text.trim().length >= 5, busy = busy) {
            busy = true; err = null
            // The site's /api/feedback takes bug or feature; a plain message goes in as a bug-type note marked "Message" (logged in inferences.md).
            val type = if (tab == 2) "feature" else "bug"
            val body = (if (tab == 0) "[Message] " else "") + text.trim()
            scope.launch {
                try {
                    Net.post("/api/feedback", obj("type" to type, "message" to body, "platform" to "android",
                        "appVersion" to if (device && tab == 1) "Android ${BuildConfig.VERSION_NAME} · ${Build.MANUFACTURER} ${Build.MODEL} · API ${Build.VERSION.SDK_INT}" else BuildConfig.VERSION_NAME,
                        "page" to "app/profile"), OkReply.serializer())
                    sent = true
                } catch (e: BackendError) { err = e.message } finally { busy = false }
            }
        }
    }
}

// ---------------------------------------------------------------- F8 about

@Composable
private fun AboutPage(config: AppConfig, open: (String) -> Unit) {
    val ctx = LocalContext.current
    Sheet {
        Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
            androidx.compose.foundation.Image(androidx.compose.ui.res.painterResource(com.babsonradio.app.R.drawable.beaver), "Babson Radio beaver", Modifier.size(96.dp))
            Text("Babson Radio", fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 24.sp, color = ink())
            Text("Version ${BuildConfig.VERSION_NAME}", fontSize = 14.sp, color = sub())
        }
    }
    Sheet {
        SheetRow("Terms of use", onClick = { open(config.links.terms) })
        SheetRow("Privacy policy", onClick = { open(config.links.privacy) })
        SheetRow("Open-source licenses", onClick = { open("https://babsonradio.com/terms#licenses") })
        SheetRow("Support", onClick = { open(config.links.support) })
        SheetRow("Rate the app", onClick = { open("market://details?id=" + ctx.packageName) })
        SheetRow("Babson Sound on Instagram", last = true, onClick = { open("https://instagram.com/babson.sound") })
    }
    Text("Designed by Ryan Edward Media Group", Modifier.fillMaxWidth().clickable { open("https://ryanedwardmediagroup.com") }.padding(vertical = 14.dp),
        textAlign = TextAlign.Center, fontSize = 13.sp, color = Color(0xFFE9E6DF).copy(.8f))
}

// ---------------------------------------------------------------- F9 delete

@Composable
private fun DeletePage() {
    var pw by remember { mutableStateOf("") }
    var sure by remember { mutableStateOf(false) }
    var err by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    Sheet("What happens") {
        Text("• Your profile, ratings, saved shows and friends are removed.", fontSize = 15.sp, color = ink())
        Text("• Shows you hosted stay in the Library without your name.", fontSize = 15.sp, color = ink())
        Text("• Records the station must keep are deleted within a year.", fontSize = 15.sp, color = ink())
    }
    Sheet {
        OutlinedTextField(pw, { pw = it }, Modifier.fillMaxWidth(), label = { Text("Password") }, singleLine = true, visualTransformation = PasswordVisualTransformation())
        Row(Modifier.fillMaxWidth().clickable { sure = !sure }.padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            MetalSwitch(sure) { sure = it }
            Text("I understand this can't be undone", fontSize = 14.sp, color = ink())
        }
        err?.let { Note(it, error = true) }
        Spacer(Modifier.height(8.dp))
        // The one orange-red element on this page.
        Box(Modifier.fillMaxWidth().height(48.dp).shadow(if (sure && pw.isNotEmpty()) 3.dp else 0.dp, RoundedCornerShape(8.dp)).clip(RoundedCornerShape(8.dp))
            .background(Brush.verticalGradient(listOf(Color(0xFFF0846A), Color(0xFFD4452B))).let { it })
            .then(if (sure && pw.isNotEmpty() && !busy) Modifier.clickable(role = Role.Button) {
                busy = true; err = null
                scope.launch { try { AuthRepo.deleteAccount(pw) } catch (e: BackendError) { err = e.message } finally { busy = false } }
            } else Modifier), contentAlignment = Alignment.Center) {
            Text(if (busy) "Deleting…" else "Delete my account", fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 17.sp,
                color = Color.White.copy(if (sure && pw.isNotEmpty()) 1f else .6f))
        }
    }
}


/** Your picture, 38 dp, top right on every tab (navigation like the website). Opens Profile. */
@Composable
fun MeAvatar(me: Me?, onClick: () -> Unit) {
    val name = listOf(me?.firstName, me?.lastName).filter { !it.isNullOrBlank() }.joinToString(" ")
    Box(Modifier.size(38.dp).shadow(4.dp, CircleShape).background(Color.White, CircleShape).padding(2.dp)
        .semantics { role = Role.Button; contentDescription = "Your profile" }
        .clickable { onClick() }, contentAlignment = Alignment.Center) {
        Avatar(name.ifBlank { me?.username ?: "" }, me?.avatarColor ?: "babson-green", 34)
    }
}

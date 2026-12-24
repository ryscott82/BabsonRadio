package com.babsonradio.app.ui

import kotlinx.coroutines.launch
import android.Manifest
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.size
import androidx.compose.ui.draw.drawBehind
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.LibraryMusic
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Radio
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material.icons.filled.Close
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.fillMaxHeight
import com.babsonradio.app.ui.room.drywall
import androidx.compose.foundation.layout.statusBars
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.babsonradio.app.BabsonApp
import com.babsonradio.app.BuildConfig
import com.babsonradio.app.data.AuthRepo
import com.babsonradio.app.data.Session
import com.babsonradio.app.ui.auth.AuthFlow
import com.babsonradio.app.ui.auth.VerifyScreen
import com.babsonradio.app.ui.library.LibraryScreen
import com.babsonradio.app.ui.live.LiveScreen
import com.babsonradio.app.ui.members.MembersScreen
import com.babsonradio.app.ui.profile.ProfileScreen
import com.babsonradio.app.ui.schedule.ScheduleScreen
import com.babsonradio.app.ui.system.Maintenance
import com.babsonradio.app.ui.system.UpdateNeeded

private data class TabDef(val id: String, val label: String, val icon: ImageVector)
private val ALL_TABS = listOf(
    TabDef("live", "Live", Icons.Filled.Radio),
    TabDef("schedule", "Schedule", Icons.Filled.CalendarMonth),
    TabDef("library", "Library", Icons.Filled.LibraryMusic),
    TabDef("members", "Studio", Icons.Filled.Mic),
).associateBy { it.id }

/**
 * Gate order: maintenance and update gate (from app config), then auth flow or guest, then the tabs (spec section 2).
 * Navigation like the website (Ryan, Dec 16, option 1): four tabs (Live, Schedule, Library, Studio; Members renamed Dec 16), no title text in any top bar,
 * and your picture top right on every tab, which opens Profile as a paper sheet. Profile is no longer a tab.
 */
@Composable
fun AppRoot(app: BabsonApp) {
    val config by app.configStore.config.collectAsStateWithLifecycle()
    val session by AuthRepo.session.collectAsStateWithLifecycle()
    val guest by AuthRepo.guestMode.collectAsStateWithLifecycle()
    val me by AuthRepo.me.collectAsStateWithLifecycle()
    var laterVerify by rememberSaveable { mutableStateOf(false) }
    var wantsSignIn by rememberSaveable { mutableStateOf(false) }
    var setupOpen by rememberSaveable { mutableStateOf(false) }
    var profileOpen by rememberSaveable { mutableStateOf(false) }
    var setupLater by rememberSaveable { mutableStateOf(false) }

    LaunchedEffect(session) { if (session is Session.SignedIn) AuthRepo.refreshMe() }
    // A1: the walnut splash; the lamp glow switches on when the app is ready
    var splash by rememberSaveable { mutableStateOf(true) }
    LaunchedEffect(Unit) { kotlinx.coroutines.delay(900); splash = false }
    if (splash) { WalnutSplash(); return }

    if (config.maintenance.on) { Maintenance(config) { /* config refreshes on resume; retry forces it */ }; return }
    if (BuildConfig.VERSION_CODE < config.update.minVersion) { UpdateNeeded(config); return }

    val signedIn = session as? Session.SignedIn
    if (signedIn == null && !guest) { AuthFlow(config, startOnSignIn = wantsSignIn); return }
    // No verify wall (sign-in plan 2): listening, schedule and library never need it. Only a top banner, which opens the verify sheet.
    var showVerify by rememberSaveable { mutableStateOf(false) }
    if (signedIn != null && showVerify && !signedIn.verified) { VerifyScreen(signedIn.user.email.orEmpty()) { showVerify = false }; return }

    // Contacts are asked right at first open (Ryan, Dec 23), students only; the notification ask waits until that is answered.
    var contactsDone by remember { mutableStateOf(false) }
    ContactsAsk(enabled = me?.isStudent == true && config.features.contactSuggestions) { contactsDone = true }
    NotificationAsk(enabled = signedIn != null && me != null && (contactsDone || me?.isStudent != true || !config.features.contactSuggestions))
    if (setupOpen) me?.let { m -> com.babsonradio.app.ui.auth.SetupSheet(m) { setupOpen = false; setupLater = true } }
    DoorLink(signedIn != null)

    val tabs = config.visibleTabs().mapNotNull { ALL_TABS[it] }.let { list ->
        // Guests only get Live (existing iOS rule); anything else sends them to sign in.
        if (signedIn == null) list.filter { it.id == "live" } else list
    }
    // Tablets and foldables (spec section 2): Live stays on the left half, the other tabs fill the right half.
    val wide = androidx.compose.ui.platform.LocalConfiguration.current.smallestScreenWidthDp >= 600 && signedIn != null
    val navTabs = if (wide) tabs.filter { it.id != "live" }.ifEmpty { tabs } else tabs
    var current by rememberSaveable { mutableStateOf("live") }
    // Playing a Library episode takes you to Live, where it runs (Ryan, Dec 24).
    androidx.compose.runtime.LaunchedEffect(Unit) { com.babsonradio.app.audio.EpisodeNow.current.collect { if (it != null) current = "live" } }
    if (navTabs.none { it.id == current }) current = navTabs.first().id
    val isStudent = me?.isStudent == true

    @Composable
    fun NativeTab(id: String) {
        when (id) {
            "live" -> LiveScreen(config, signedIn != null, me?.invisible == true, canRate = me?.isStudent == true)
            "schedule" -> ScheduleScreen(config, signedIn != null)
            "library" -> if (config.features.library) LibraryScreen(config, isStudent, me) { AuthRepo.guestMode.value = false } else Unit
            "members" -> MembersScreen(config, me, isStudent) { AuthRepo.guestMode.value = false }
            "profile" -> ProfileScreen(config, me, signedIn != null) { AuthRepo.guestMode.value = false }
        }
    }

    @Composable
    fun Content(id: String) = NativeTab(id)


    Scaffold(
        topBar = {
            // Banners sit under a walnut strip in the status bar, so the clock and icons stay light on dark wood (Dec 23 contrast check).
            if (signedIn != null && !signedIn.verified && !laterVerify) androidx.compose.foundation.layout.Column { com.babsonradio.app.ui.room.WalnutCrown(LocalDark.current); Surface(color = MaterialTheme.colorScheme.secondaryContainer, modifier = Modifier.fillMaxWidth()) {
                Row(Modifier.padding(start = 16.dp, end = 4.dp), verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                    Text("Verify your email to book the studio.", Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
                    TextButton({ showVerify = true }) { Text("Verify") }
                    IconButton({ laterVerify = true }) { Icon(Icons.Filled.Close, "Dismiss") }
                }
            } }
            // A7: the Complete Sign Up banner stays on Live until the open setup steps are done (one prompt per visit).
            else if (signedIn != null && current == "live" && !setupLater) androidx.compose.foundation.layout.Column { com.babsonradio.app.ui.auth.SetupBanner(me) { setupOpen = true } }
        },
        bottomBar = {
            val cfg = androidx.compose.ui.platform.LocalConfiguration.current
            val boardMode = !wide && current == "live" && cfg.orientation == android.content.res.Configuration.ORIENTATION_LANDSCAPE
            if (boardMode) Unit else if (navTabs.size > 1) NavigationBar { navTabs.forEach { t ->
                NavigationBarItem(selected = current == t.id, onClick = { current = t.id }, icon = { Icon(t.icon, null) }, label = { Text(t.label) })
            } } else if (signedIn == null) NavigationBar { NavigationBarItem(selected = true, onClick = {}, icon = { Icon(Icons.Filled.Radio, null) }, label = { Text("Live") })
                NavigationBarItem(selected = false, onClick = { AuthRepo.guestMode.value = false; wantsSignIn = true }, icon = { Icon(Icons.Filled.Person, null) }, label = { Text("Sign in") }) }
        },
        contentWindowInsets = WindowInsets(0),
    ) { pad ->
        // App Store contrast (Dec 23, matches iOS): on shelf pages the walnut crown stays pinned behind the status bar and the icons are
        // white; Live has no crown, so its icons go dark on the lit day wall and white in evening and club lights.
        val darkNow = LocalDark.current
        val view = androidx.compose.ui.platform.LocalView.current
        val banner = signedIn != null && ((!signedIn.verified && !laterVerify) || (current == "live" && !setupLater && com.babsonradio.app.ui.auth.setupBannerShows(me)))
        val lightIcons = current != "live" || darkNow || banner
        androidx.compose.runtime.SideEffect {
            (view.context as? android.app.Activity)?.window?.let { w -> androidx.core.view.WindowCompat.getInsetsController(w, view).isAppearanceLightStatusBars = !lightIcons }
        }
        val avatar: @Composable androidx.compose.foundation.layout.BoxScope.() -> Unit = {
            if (current != "live") Box(Modifier.align(androidx.compose.ui.Alignment.TopStart).fillMaxWidth()) { com.babsonradio.app.ui.room.WalnutCrown(darkNow, widen = false) }
            if (signedIn != null) Box(Modifier.align(androidx.compose.ui.Alignment.TopEnd).windowInsetsPadding(WindowInsets.statusBars).padding(top = 8.dp, end = 12.dp)) {
                com.babsonradio.app.ui.profile.MeAvatar(me) { profileOpen = true }
            }
        }
        if (wide) Row(Modifier.fillMaxSize().drywall(LocalDark.current, com.babsonradio.app.ui.room.drywallTex()).padding(pad)) {
            Box(Modifier.weight(1f).fillMaxSize()) { Content("live") }
            androidx.compose.foundation.layout.BoxWithConstraints(Modifier.weight(1f).fillMaxSize()) { androidx.compose.runtime.CompositionLocalProvider(com.babsonradio.app.ui.room.LocalViewH provides maxHeight) { Content(current) }; avatar() }
        } else Box(Modifier.fillMaxSize().drywall(LocalDark.current, com.babsonradio.app.ui.room.drywallTex()).padding(pad)) { androidx.compose.foundation.layout.BoxWithConstraints(Modifier.fillMaxSize()) { androidx.compose.runtime.CompositionLocalProvider(com.babsonradio.app.ui.room.LocalViewH provides maxHeight) { Content(current) } }; avatar() }
    }
    if (profileOpen) androidx.compose.material3.ModalBottomSheet(onDismissRequest = { profileOpen = false },
        sheetState = androidx.compose.material3.rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = androidx.compose.ui.graphics.Color(0xFF1F4A34)) {
        Box(Modifier.fillMaxWidth().fillMaxHeight(.94f).drywall(LocalDark.current, com.babsonradio.app.ui.room.drywallTex())) {
            ProfileScreen(config, me, signedIn != null) { profileOpen = false; AuthRepo.guestMode.value = false; wantsSignIn = true }
        }
    }
}

/** A10: a short explanation before the Android 13+ system prompt, once, after sign-in. */
@Composable
private fun ContactsAsk(enabled: Boolean, onDone: () -> Unit) {
    val ctx = LocalContext.current
    val prefs = remember { ctx.getSharedPreferences("br_prompts", android.content.Context.MODE_PRIVATE) }
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
        if (ok) scope.launch { runCatching { com.babsonradio.app.contacts.ContactSync.sync(ctx) } }
        onDone()
    }
    androidx.compose.runtime.LaunchedEffect(enabled) {
        if (!enabled) return@LaunchedEffect
        val has = androidx.core.content.ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_CONTACTS) == android.content.pm.PackageManager.PERMISSION_GRANTED
        if (has || prefs.getBoolean("contacts_asked", false)) { onDone(); return@LaunchedEffect }
        prefs.edit().putBoolean("contacts_asked", true).apply()
        launcher.launch(Manifest.permission.READ_CONTACTS)   // the system prompt alone, no pre-popup (Ryan removed it)
    }
}

@Composable
private fun NotificationAsk(enabled: Boolean) {
    val ctx = LocalContext.current
    val prefs = remember { ctx.getSharedPreferences("br_prompts", android.content.Context.MODE_PRIVATE) }
    var show by remember(enabled) { mutableStateOf(enabled && Build.VERSION.SDK_INT >= 33 && !prefs.getBoolean("notif_asked", false)) }
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { com.babsonradio.app.push.PushRegistrar.registerCurrent() }
    if (show) AlertDialog(
        onDismissRequest = {}, title = { Text("Stay in the loop?") },
        text = { Text("Get show reminders and station announcements. You can pick what you get in Profile.") },
        confirmButton = { TextButton({ prefs.edit().putBoolean("notif_asked", true).apply(); show = false; launcher.launch(Manifest.permission.POST_NOTIFICATIONS) }) { Text("Continue") } },
        dismissButton = { TextButton({ prefs.edit().putBoolean("notif_asked", true).apply(); show = false }) { Text("Not now") } },
    )
}

/** A scan of the studio door QR: sign-in required, then ask the studio PC to sign the person in. */
@Composable
private fun DoorLink(signedIn: Boolean) {
    val pending by com.babsonradio.app.data.DoorSignIn.pendingLink.collectAsStateWithLifecycle()
    var text by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(pending, signedIn) {
        if (pending && signedIn) { text = com.babsonradio.app.data.DoorSignIn.run(); com.babsonradio.app.data.DoorSignIn.pendingLink.value = false }
        else if (pending) text = "Sign in to your Babson Radio account first, then scan the code again."
    }
    text?.let { AlertDialog({ text = null; com.babsonradio.app.data.DoorSignIn.pendingLink.value = false }, title = { Text("Studio door") }, text = { Text(it) }, confirmButton = { TextButton({ text = null; com.babsonradio.app.data.DoorSignIn.pendingLink.value = false }) { Text("OK") } }) }
}

/** A1: one full-screen walnut splash on both platforms, beaver in the middle; a warm lamp glow fades in when ready. */
@Composable
private fun WalnutSplash() {
    val wood = com.babsonradio.app.ui.room.tex(com.babsonradio.app.R.drawable.walnut_v, tileH = 1300.dp)
    val glow = remember { androidx.compose.animation.core.Animatable(0f) }
    LaunchedEffect(Unit) { kotlinx.coroutines.delay(350); glow.animateTo(1f, androidx.compose.animation.core.tween(450)) }
    Box(Modifier.fillMaxSize().background(androidx.compose.ui.graphics.Color(0xFF4A2D1B)).background(wood)
        .drawBehind { drawRect(androidx.compose.ui.graphics.Brush.radialGradient(listOf(androidx.compose.ui.graphics.Color(0xFFFFAA5F).copy(.35f * glow.value), androidx.compose.ui.graphics.Color.Transparent), center, size.maxDimension * .6f)) },
        contentAlignment = androidx.compose.ui.Alignment.Center) {
        androidx.compose.foundation.Image(androidx.compose.ui.res.painterResource(com.babsonradio.app.R.drawable.beaver), "Babson Radio", Modifier.size(160.dp))
    }
}

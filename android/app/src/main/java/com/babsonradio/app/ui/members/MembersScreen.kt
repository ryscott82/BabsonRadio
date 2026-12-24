package com.babsonradio.app.ui.members

import com.babsonradio.app.ui.room.fillDown
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import com.babsonradio.app.ui.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TimePicker
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.babsonradio.app.data.AppConfig
import com.babsonradio.app.data.BackendError
import com.babsonradio.app.data.Me
import com.babsonradio.app.data.Net
import com.babsonradio.app.data.OkReply
import com.babsonradio.app.data.obj
import com.babsonradio.app.ui.Tok
import com.babsonradio.app.ui.LocalDark
import com.babsonradio.app.ui.HeadFont
import com.babsonradio.app.ui.room.Bay
import com.babsonradio.app.ui.room.ColumnFrame
import com.babsonradio.app.ui.room.Ink
import com.babsonradio.app.ui.room.InkNight
import com.babsonradio.app.ui.room.PaperCard
import com.babsonradio.app.ui.room.ShelfBoard
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

@Serializable
data class Booking(val id: String = "", val startAt: Double = 0.0, val endAt: Double = 0.0, val status: String = "", val kind: String = "")

@Serializable
data class MyBookings(val upcoming: List<Booking> = emptyList(), val past: List<Booking> = emptyList(), val held: Int = 0, val maxHolds: Int = 2)

@Serializable
data class BookReply(val id: String = "", val startAt: Double = 0.0, val endAt: Double = 0.0, val quiet: Boolean = false, val warning: String? = null)

private enum class Sub { Home, Book, Mine, Training, Slots, Host }

/**
 * Members tab (E1 to E10), the front desk. The SERVER is the only authority on booking limits and quiet hours; this screen shows what the API
 * returns and never repeats those numbers. Slot requests, host panel and training quiz are wired on the website first and arrive in the next phase.
 */
@Composable
fun MembersScreen(config: AppConfig, me: Me?, isStudent: Boolean, onSignIn: () -> Unit) {
    val night = LocalDark.current
    var sub by remember { mutableStateOf(Sub.Home) }
    var tab by rememberSaveable { mutableStateOf(0) }
    var onAir by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { onAir = runCatching { Net.getPublic("/api/nowplaying", com.babsonradio.app.data.NowPlaying.serializer()).isLive }.getOrDefault(false) }
    BackHandler(sub != Sub.Home) { sub = Sub.Home }
    val title = when (sub) { Sub.Home -> "Studio"; Sub.Book -> "Book the studio"; Sub.Mine -> "My bookings"; Sub.Training -> "Studio training"; Sub.Slots -> "My shows"; Sub.Host -> "Host panel" }
    ColumnFrame(night, Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
        com.babsonradio.app.ui.room.WalnutCrown(night)
        // E1 top: the booth PC holds every Members screen
        Bay(night, top = com.babsonradio.app.ui.room.FirstBayTop) {
            Monitor(night, title, onAir) {
                if (!isStudent) { Locked(onSignIn); return@Monitor }
                if (sub == Sub.Home) Seg(listOf("Bookings", "Shows", "Training"), tab, { tab = it }, Modifier.fillMaxWidth())
                else ScreenKey("Back", Modifier.fillMaxWidth()) { sub = Sub.Home }
                when (sub) {
                    Sub.Home -> HomeTab(config, me, tab, { sub = it })
                    Sub.Book -> BookStudio(me) { sub = Sub.Home }
                    Sub.Mine -> MyBookingsList { sub = Sub.Home }
                    Sub.Training -> TrainingScreen { sub = Sub.Home }
                    Sub.Slots -> SlotsScreen { sub = Sub.Home }
                    Sub.Host -> HostScreen { sub = Sub.Home }
                }
            }
        }
        ShelfBoard(night)
        // E1 wall: studio pass (tablets; phones leave it out per desk.css), shortcuts paper with badges
        if (isStudent && sub == Sub.Home) {
            Bay(night) {
                Column(verticalArrangement = Arrangement.spacedBy(22.dp)) {
                    if (LocalConfiguration.current.screenWidthDp >= 600) StudioPass(me)
                    Shortcuts(night, me, config, { sub = it })
                }
            }
            ShelfBoard(night)
        }
        Bay(night, Modifier.heightIn(min = 120.dp).fillDown(below = 0.dp)) {
            if (config.text.quietHoursNotice.isNotBlank()) PaperCard(night) {
                Text("Studio rules", fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 20.sp, color = if (night) InkNight else Ink)
                Text(config.text.quietHoursNotice, fontSize = 14.sp, color = if (night) InkNight else Ink)
            }
        }
    }
}

@Composable
private fun Locked(onSignIn: () -> Unit) {
    Well {
        WellTitle("Add your school email")
        DeskText("Babson, Olin and Wellesley students can book the studio and host shows.", sub = true)
    }
    ScreenKey("Sign in or add your school email", Modifier.fillMaxWidth(), primary = true, onClick = onSignIn)
}

@Composable
private fun HomeTab(config: AppConfig, me: Me?, tab: Int, go: (Sub) -> Unit) {
    val visible = config.members.sections.filter { it.visible }.map { it.id }.toSet().ifEmpty { setOf("book", "training", "slots", "host", "events") }
    when (tab) {
        0 -> {
            var next by remember { mutableStateOf<Booking?>(null) }
            var count by remember { mutableStateOf(0) }
            LaunchedEffect(Unit) { runCatching { Net.get("/api/studio/mine", MyBookings.serializer()) }.onSuccess { next = it.upcoming.firstOrNull(); count = it.upcoming.size } }
            Well {
                WellTitle("Next booking")
                DeskLcd {
                    val n = next
                    if (n == null) LcdLine("No bookings yet", dim = true)
                    else {
                        val z = ZoneId.systemDefault()
                        val s = Instant.ofEpochMilli(n.startAt.toLong()).atZone(z); val e = Instant.ofEpochMilli(n.endAt.toLong()).atZone(z)
                        LcdLine(s.format(DateTimeFormatter.ofPattern("EEE MMM d · h:mm", Locale.US)) + "–" + e.format(DateTimeFormatter.ofPattern("h:mm a", Locale.US)))
                        LcdLine("Studio booking" + if (count > 1) " · $count coming up" else "", dim = true)
                    }
                }
            }
            if (config.features.slotRequests && "slots" in visible)
                BigKey("Host a show", "Put your show on the air. Pick a time, then tell us about it.", live = true) { go(Sub.Slots) }
            if (config.features.studioBooking && "book" in visible) {
                if (me?.studioTrained == true) BigKey("Book the studio", "Reserve the room to practice, record or hang out.") { go(Sub.Book) }
                else Well { WellTitle("Finish studio training to book"); ScreenKey("Start training", Modifier.fillMaxWidth(), primary = true) { go(Sub.Training) } }
            }
        }
        1 -> {
            if ("slots" in visible) BigKey("My shows", "Your shows, requests and their status.") { go(Sub.Slots) }
            if ("host" in visible) BigKey("Host panel", "Your countdown, listeners and the show message while you're on.") { go(Sub.Host) }
        }
        else -> {
            Well {
                WellTitle("Training")
                DeskLcd {
                    LcdLine("Radio  " + if (me?.radioTrained == true) "done" else "not yet", dim = me?.radioTrained != true)
                    LcdLine("Studio " + if (me?.studioTrained == true) "done" else "not yet", dim = me?.studioTrained != true)
                }
            }
            if (me?.studioTrained != true && "training" in visible) ScreenKey("Start studio training", Modifier.fillMaxWidth(), primary = true) { go(Sub.Training) }
        }
    }
}

/** k-pass: the printed studio pass on its lanyard (tablets). */
@Composable
private fun StudioPass(me: Me?) {
    Column(Modifier.widthIn(max = 260.dp).fillMaxWidth().rotate(-3f).shadow(12.dp, RoundedCornerShape(10.dp)).clip(RoundedCornerShape(10.dp)).background(Color(0xFFF7F7F4))) {
        Row(Modifier.fillMaxWidth().background(Color(0xFF0B5236)).padding(start = 12.dp, end = 12.dp, top = 22.dp, bottom = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            androidx.compose.foundation.Image(androidx.compose.ui.res.painterResource(com.babsonradio.app.R.drawable.beaver), null, Modifier.size(30.dp).clip(RoundedCornerShape(6.dp)).background(Color.White).padding(2.dp))
            Column { Text("Babson Radio", color = Color.White, fontSize = 14.sp); Text("Studio pass", color = Color.White, fontSize = 17.sp, fontWeight = FontWeight.Bold) }
        }
        Row(Modifier.padding(12.dp), horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
            val initials = ((me?.firstName?.take(1) ?: "") + (me?.lastName?.take(1) ?: "")).uppercase()
            Box(Modifier.size(58.dp, 70.dp).clip(RoundedCornerShape(4.dp)).background(Color(0xFF4A97D4)), contentAlignment = Alignment.Center) { Text(initials, color = Color.White, fontSize = 24.sp, fontWeight = FontWeight.Bold) }
            Column { Text("${me?.firstName.orEmpty()} ${me?.lastName.orEmpty()}".trim(), fontSize = 18.sp, fontWeight = FontWeight.Bold, color = Ink); Text(me?.username.orEmpty(), fontSize = 14.sp, color = Color(0xFF45403A)) }
        }
        val ok = me?.studioTrained == true
        Text(if (ok) "Trained" else "Not trained", Modifier.padding(start = 12.dp, bottom = 12.dp).rotate(-6f).border(2.dp, if (ok) Color(0xFF0B5236) else Color(0xFFA3241A), RoundedCornerShape(4.dp)).padding(horizontal = 8.dp, vertical = 2.dp),
            color = if (ok) Color(0xFF0B5236) else Color(0xFFA3241A), fontWeight = FontWeight.Bold, fontSize = 14.sp)
    }
}

/** E1 "Shortcuts" paper with status badges. */
@Composable
private fun Shortcuts(night: Boolean, me: Me?, config: AppConfig, go: (Sub) -> Unit) {
    val ink = if (night) InkNight else Ink
    val green = if (night) Tok.greenDark else Color(0xFF0B6B47)
    var door by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    PaperCard(night) {
        Text("Shortcuts", fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 22.sp, color = green)
        @Composable fun Item(t: String, s: String, onClick: () -> Unit) {
            Row(Modifier.fillMaxWidth().clickable(onClick = onClick).padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) { Text(t, fontWeight = FontWeight.SemiBold, fontSize = 16.sp, color = green); Text(s, fontSize = 13.sp, color = ink.copy(.75f)) }
                Text("›", fontSize = 20.sp, color = ink.copy(.6f))
            }
            HorizontalDivider(color = ink.copy(.15f))
        }
        Item("My bookings", "Upcoming and past") { go(Sub.Mine) }
        if (config.features.slotRequests) Item("My shows", "Requests and status") { go(Sub.Slots) }
        Item("Sign in at the studio door", "Scan the QR code by the door") { scope.launch { door = com.babsonradio.app.data.DoorSignIn.run() } }
        Item("Report damage", "Goes straight to the E-board") { /* opens the support page with the damage form */ }
        Row(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            if (me?.studioTrained == true) Badge("Studio trained", green)
            if (me?.radioTrained == true) Badge("Radio host", green)
        }
    }
    door?.let { m -> AlertDialog({ door = null }, title = { Text("Studio door") }, text = { Text(m) }, confirmButton = { TextButton({ door = null }) { Text("OK") } }) }
}

@Composable
private fun Badge(t: String, c: Color) = Text(t, Modifier.border(1.5.dp, c, RoundedCornerShape(3.dp)).padding(horizontal = 10.dp, vertical = 3.dp), color = c, fontWeight = FontWeight.Bold, fontSize = 13.sp)

@Composable
private fun MyBookingsList(onBack: () -> Unit) {
    var data by remember { mutableStateOf<MyBookings?>(null) }
    var err by remember { mutableStateOf<String?>(null) }
    var cancelling by remember { mutableStateOf<String?>(null) }
    if (data == null && err == null) DeskBusy("Loading your bookings…")
    val scope = rememberCoroutineScope()
    suspend fun load() { try { data = Net.get("/api/studio/mine", MyBookings.serializer()) } catch (e: BackendError) { err = e.message } }
    LaunchedEffect(Unit) { load() }
    val fmt = DateTimeFormatter.ofPattern("EEE, MMM d · h:mm a", Locale.US)
    val zone = ZoneId.systemDefault()
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        ScreenTitle("My bookings")
        err?.let { DeskErr(it) }
        val d = data
        Well {
            if (d != null && d.upcoming.isEmpty()) DeskText("No upcoming bookings.", sub = true)
            d?.upcoming?.forEach { b ->
                DeskRow(Instant.ofEpochMilli(b.startAt.toLong()).atZone(zone).format(fmt), "${((b.endAt - b.startAt) / 60000).toInt()} minutes" + if (cancelling == b.id) " · late cancels go to the E-board" else "") {
                    if (cancelling == b.id) Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        ScreenKey("Cancel it") { cancelling = null; scope.launch { runCatching { Net.post("/api/studio/cancel", obj("id" to b.id), OkReply.serializer()) }; load() } }
                        ScreenKey("Keep") { cancelling = null }
                    } else ScreenKey("Cancel") { cancelling = b.id }
                }
            }
        }
    }
}

@Serializable data class Span(val startAt: Double = 0.0, val endAt: Double = 0.0)
@Serializable data class GridRules(val openHour: Int = 7, val closeHour: Int = 23, val stepMinutes: Int = 30, val minMinutes: Int = 30, val maxMinutes: Int = 90, val capacity: Int = 12, val lookAheadDays: Int = 14)
@Serializable data class OpenGrid(val ranges: List<Span> = emptyList(), val quietRanges: List<Span> = emptyList(), val warning: String = "", val rules: GridRules = GridRules())
@Serializable data class Suggestion(val id: String = "", val name: String = "", val emailMasked: String = "", val trained: Boolean? = null)
@Serializable data class SuggestReply(val results: List<Suggestion> = emptyList())
private data class Guest(val name: String, val id: String? = null, val email: String? = null, val trained: Boolean? = null)

/** E3: one day at a time; tap a start pad, then an end pad (30 to 90 minutes). The server is the only authority on rules. */
@Composable
private fun BookStudio(me: Me?, onBack: () -> Unit) {
    val zone = ZoneId.systemDefault()
    val today = LocalDate.now(zone)
    var day by remember { mutableStateOf(today) }
    var grid by remember { mutableStateOf<OpenGrid?>(null) }
    var start by remember { mutableStateOf<Long?>(null) }; var end by remember { mutableStateOf<Long?>(null) }
    val guests = remember { mutableStateListOf<Guest>() }
    var query by remember { mutableStateOf("") }; var sugg by remember { mutableStateOf<List<Suggestion>>(emptyList()) }
    var reason by remember { mutableStateOf("") }; var ack by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }; var err by remember { mutableStateOf<String?>(null) }; var done by remember { mutableStateOf<BookReply?>(null) }
    val scope = rememberCoroutineScope()
    val step = 30 * 60_000L

    LaunchedEffect(Unit) {
        val from = today.atStartOfDay(zone).toInstant().toEpochMilli()
        grid = runCatching { Net.get("/api/studio/open?from=$from&to=${from + 7 * 86_400_000L}", OpenGrid.serializer()) }.getOrNull()
    }
    LaunchedEffect(query) {
        if (query.trim().length < 2 || query.contains("@")) { sugg = emptyList(); return@LaunchedEffect }
        kotlinx.coroutines.delay(300)
        sugg = runCatching { Net.get("/api/people/suggest?q=" + java.net.URLEncoder.encode(query.trim(), "UTF-8"), SuggestReply.serializer()).results }.getOrDefault(emptyList())
    }

    done?.let { r ->
        Column(Modifier.fillMaxWidth().padding(vertical = 16.dp), verticalArrangement = Arrangement.spacedBy(12.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            BigTick()
            WellTitle("You're approved.")
            DeskLcd { LcdLine(Instant.ofEpochMilli(r.startAt.toLong()).atZone(zone).format(DateTimeFormatter.ofPattern("EEE MMM d · h:mm a", Locale.US))) }
            r.warning?.takeIf { it.isNotBlank() }?.let { Text(it, color = DeskInk.err(), fontWeight = FontWeight.Bold, fontSize = 14.sp) }
            ScreenKey("Done", Modifier.fillMaxWidth(), primary = true, onClick = onBack)
        }
        return
    }

    val rules = grid?.rules ?: GridRules()
    if (grid == null) DeskBusy("Loading open times…")
    fun inAny(t: Long, list: List<Span>) = list.any { t >= it.startAt.toLong() && t < it.endAt.toLong() }
    // day chips: the next 7 days
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(3.dp)) {
        (0L until 7L).forEach { i ->
            val d = today.plusDays(i); val on = d == day
            Column(Modifier.weight(1f).clip(RoundedCornerShape(5.dp))
                .background(if (on) LcdGreen else Color.Black.copy(if (LocalDeskNight.current) .3f else .08f))
                .clickable { day = d; start = null; end = null }.padding(vertical = 4.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Text(d.format(DateTimeFormatter.ofPattern("EEE", Locale.US)), fontSize = 11.sp, fontWeight = FontWeight.Bold, color = if (on) Color(0xFF0A2A12) else DeskInk.text())
                Text("${d.dayOfMonth}", fontSize = 11.sp, color = if (on) Color(0xFF0A2A12) else DeskInk.sub())
            }
        }
    }
    DeskText(when { start == null -> "Tap a start time"; end == null -> "Now tap the end"; else -> "Picked" }, sub = true)
    Well {
        val dayStart = day.atStartOfDay(zone).toInstant().toEpochMilli()
        val now = System.currentTimeMillis()
        for (h in rules.openHour until rules.closeHour) {
            Row(verticalAlignment = Alignment.Top) {
                Text(java.time.LocalTime.of(h, 0).format(DateTimeFormatter.ofPattern("h a", Locale.US)), Modifier.width(44.dp).padding(end = 6.dp), fontSize = 12.sp, fontWeight = FontWeight.Bold, color = DeskInk.text(), textAlign = androidx.compose.ui.text.style.TextAlign.End)
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    for (half in 0..1) {
                        val t = dayStart + h * 3_600_000L + half * step
                        val g = grid
                        val st = when {
                            t + step <= now -> PadState.Past
                            g != null && inAny(t, g.ranges.map { it }) -> PadState.Booked
                            start != null && t >= start!! && t < (end ?: (start!! + step)) -> PadState.Selected
                            g != null && inAny(t, g.quietRanges) -> PadState.Quiet
                            else -> PadState.Free
                        }
                        val label = java.time.Instant.ofEpochMilli(t).atZone(zone).format(DateTimeFormatter.ofPattern("h:mm a", Locale.US))
                        Pad(st, label, onClick = {
                            val s0 = start
                            if (s0 == null || end != null || t < s0) { start = t; end = null }
                            else {
                                val e = t + step
                                val mins = (e - s0) / 60_000
                                if (mins in rules.minMinutes..rules.maxMinutes && (s0 until e step step).none { x -> grid?.ranges?.let { inAny(x, it) } == true }) end = e
                                else { start = t; end = null }
                            }
                        }, height = 18.dp)
                    }
                }
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
            @Composable fun Key(c: Color, t: String) = Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) { Box(Modifier.size(12.dp, 6.dp).background(c, RoundedCornerShape(2.dp))); Text(t, fontSize = 11.sp, color = DeskInk.text()) }
            Key(LcdGreen, "Yours"); Key(Color(0xFFF2C94C), "Picking"); Key(Color(0xFF6A2A1C), "Booked"); Key(Color(0xFF4A4E55), "Quiet hours")
        }
    }
    val s0 = start; val e0 = end
    if (s0 != null && e0 != null) Well {
        WellTitle("Studio booking")
        DeskLcd {
            val a = Instant.ofEpochMilli(s0).atZone(zone); val b = Instant.ofEpochMilli(e0).atZone(zone)
            LcdLine(a.format(DateTimeFormatter.ofPattern("EEE MMM d · h:mm", Locale.US)) + "–" + b.format(DateTimeFormatter.ofPattern("h:mm a", Locale.US)))
            LcdLine("${(e0 - s0) / 60_000} min", dim = true)
        }
        DeskText("Who's coming (up to ${rules.capacity})")
        androidx.compose.foundation.layout.FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            guests.forEach { g -> DeskChip(g.name + "  ×", ok = g.trained) { guests.remove(g) } }
        }
        OutlinedTextField(query, { query = it }, Modifier.fillMaxWidth(), label = { Text("Name or Babson email") }, singleLine = true,
            keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(imeAction = androidx.compose.ui.text.input.ImeAction.Done),
            keyboardActions = androidx.compose.foundation.text.KeyboardActions(onDone = {
                val q = query.trim()
                if (q.contains("@") && guests.size < rules.capacity - 1) { guests.add(Guest(q.substringBefore("@"), email = q)); query = "" }
            }))
        sugg.forEach { sg ->
            Column(Modifier.fillMaxWidth().clickable { if (guests.none { it.id == sg.id } && guests.size < rules.capacity - 1) guests.add(Guest(sg.name, id = sg.id, trained = sg.trained)); query = ""; sugg = emptyList() }.padding(vertical = 6.dp)) {
                Text(sg.name, fontWeight = FontWeight.SemiBold, fontSize = 15.sp, color = DeskInk.text())
                Text(sg.emailMasked + when (sg.trained) { true -> " · trained"; false -> " · not trained"; null -> "" }, fontSize = 12.sp, color = DeskInk.sub())
            }
        }
        guests.filter { it.trained == false }.forEach { Text("${it.name} has not done the training. Everyone in the studio must be trained.", color = DeskInk.err(), fontWeight = FontWeight.Bold, fontSize = 14.sp) }
        OutlinedTextField(reason, { if (it.length <= 200) reason = it }, Modifier.fillMaxWidth(), label = { Text("Reason for booking") }, singleLine = true)
        DeskCheck(ack, "I have entered all people that will be attending with me.") { ack = it }
        err?.let { Text(it, color = DeskInk.err(), fontWeight = FontWeight.Bold, fontSize = 14.sp) }
        KeyRow {
            BookKey(Modifier.weight(1f), enabled = ack && !busy && guests.none { it.trained == false }) {
                busy = true; err = null
                val body = buildJsonObject {
                    put("startAt", s0); put("durationMin", (e0 - s0) / 60_000); put("justMe", guests.isEmpty()); put("policyAck", true); put("kind", "studio"); put("reason", reason)
                    put("guests", buildJsonArray { guests.forEach { g -> add(buildJsonObject { if (g.id != null) put("id", g.id) else { put("name", g.name); put("email", g.email ?: "") } }) } })
                }
                scope.launch { try { done = Net.post("/api/studio/book", body, BookReply.serializer()) } catch (e: BackendError) { err = e.message } finally { busy = false } }
            }
            ScreenKey("Clear") { start = null; end = null; guests.clear(); reason = ""; ack = false }
        }
    }
}

/** The one orange-red key on the page (brand rule: one orange-red element per page). */
@Composable
private fun BookKey(modifier: Modifier, enabled: Boolean, onClick: () -> Unit) {
    Box(modifier.heightIn(min = 44.dp).shadow(if (enabled) 3.dp else 0.dp, RoundedCornerShape(8.dp)).clip(RoundedCornerShape(8.dp))
        .background(androidx.compose.ui.graphics.Brush.verticalGradient(listOf(Color(0xFFF0846A), Color(0xFFD4452B))).let { it })
        .then(if (enabled) Modifier.clickable(onClick = onClick) else Modifier), contentAlignment = Alignment.Center) {
        Text("Book the studio", fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 16.sp, color = Color.White.copy(if (enabled) 1f else .55f))
    }
}

package com.babsonradio.app.ui.schedule

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Notifications
import androidx.compose.material3.Icon
import com.babsonradio.app.ui.HeadFont
import com.babsonradio.app.ui.room.Bay
import com.babsonradio.app.ui.room.ColumnFrame
import com.babsonradio.app.ui.room.Ink
import com.babsonradio.app.ui.room.InkNight
import com.babsonradio.app.ui.room.PaperCard
import com.babsonradio.app.ui.room.ShelfBoard
import com.babsonradio.app.ui.room.WallCalendar
import com.babsonradio.app.data.AppConfig
import com.babsonradio.app.data.BackendError
import com.babsonradio.app.data.Net
import com.babsonradio.app.data.OkReply
import com.babsonradio.app.data.ScheduleItem
import com.babsonradio.app.data.ScheduleReply
import com.babsonradio.app.data.obj
import kotlinx.coroutines.launch
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.Spacer
import kotlinx.serialization.Serializable
import androidx.compose.ui.layout.positionInParent
import androidx.compose.ui.layout.onGloballyPositioned
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.TextStyle
import java.util.Locale

/** Schedule tab (C1 to C4). Platform list and chips; shows come from /api/schedule in the station's time zone. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ScheduleScreen(config: AppConfig, signedIn: Boolean) {
    var reply by remember { mutableStateOf<ScheduleReply?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var selected by remember { mutableStateOf<LocalDate?>(null) }
    var detail by remember { mutableStateOf<ScheduleItem?>(null) }
    val scope = rememberCoroutineScope()

    LaunchedEffect(Unit) {
        try { reply = Net.get("/api/schedule?days=28", ScheduleReply.serializer(), anonymous = !signedIn) }
        catch (e: BackendError) { error = e.message }
    }

    val r = reply
    val dark = com.babsonradio.app.ui.LocalDark.current
    val ink = if (dark) InkNight else Ink
    val green = if (dark) Color(0xFF6FCF93) else Color(0xFF0B6B47)
    var weekOff by remember { mutableStateOf(0) }
    var showMusic by remember { mutableStateOf(true) }
    val zone = runCatching { ZoneId.of(r?.timezone ?: "America/New_York") }.getOrDefault(ZoneId.of("America/New_York"))
    fun day(it: ScheduleItem) = Instant.ofEpochMilli(it.startAt.toLong()).atZone(zone).toLocalDate()
    val today = LocalDate.now(zone)
    val sel = selected ?: today
    val items = r?.items.orEmpty()
    val timeFmt = DateTimeFormatter.ofPattern("h:mm a", Locale.US)
    val weekStart = today.minusDays((today.dayOfWeek.value % 7).toLong()).plusWeeks(weekOff.toLong())
    val week = (0L until 7L).map { weekStart.plusDays(it) }
    val liveDays = items.filter { it.source != "auto" }.map { day(it) }.toSet()
    val dayList = items.filter { day(it) == sel && (showMusic || it.source != "auto") }.sortedBy { it.startAt }
    val ctx = androidx.compose.ui.platform.LocalContext.current

    val scroll = rememberScrollState()
    var eventsY by remember { mutableStateOf(0) }
    var events by remember { mutableStateOf<List<SoundEvent>?>(null) }
    var event by remember { mutableStateOf<SoundEvent?>(null) }
    LaunchedEffect(Unit) { events = runCatching { Net.get("/api/events/all", EventsReply.serializer(), anonymous = true).events }.getOrDefault(emptyList()) }

    ColumnFrame(dark, Modifier.fillMaxSize().verticalScroll(scroll)) {
        com.babsonradio.app.ui.room.WalnutCrown(dark)
        Bay(dark) {
            PaperCard(dark) {
                Text("Schedule", fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 30.sp, color = green)
                Row(Modifier.fillMaxWidth().padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("‹", Modifier.clickable(enabled = weekOff > 0) { weekOff-- }.padding(horizontal = 12.dp, vertical = 6.dp), fontSize = 20.sp, color = ink)
                    Text((if (weekOff == 0) "This week · " else "") + week.first().format(DateTimeFormatter.ofPattern("MMM d", Locale.US)) + " to " + week.last().format(DateTimeFormatter.ofPattern(if (week.first().month == week.last().month) "d" else "MMM d", Locale.US)),
                        Modifier.weight(1f), fontWeight = FontWeight.Bold, fontSize = 15.sp, color = ink, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                    Text("›", Modifier.clickable(enabled = weekOff < 3) { weekOff++ }.padding(horizontal = 12.dp, vertical = 6.dp), fontSize = 20.sp, color = ink)
                }
                Row(Modifier.fillMaxWidth().padding(top = 6.dp), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    week.forEach { d ->
                        val picked = d == sel; val isToday = d == today
                        Column(Modifier.weight(1f).clip(RoundedCornerShape(6.dp)).background(if (picked) Color(0xFF0B5236) else Color.Transparent)
                            .then(if (isToday && !picked) Modifier.border(2.dp, Color(0xFF0B5236), RoundedCornerShape(6.dp)) else Modifier)
                            .clickable { selected = d }.padding(vertical = 6.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                            Text(d.dayOfWeek.getDisplayName(TextStyle.SHORT, Locale.US), fontSize = 12.sp, color = if (picked) Color.White else ink.copy(.8f))
                            Text("${d.dayOfMonth}", fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 18.sp, color = if (picked) Color.White else ink)
                            Box(Modifier.padding(top = 2.dp).size(5.dp).background(if (d in liveDays) (if (picked) Color.White else Color(0xFFC22F22)) else Color.Transparent, CircleShape))
                        }
                    }
                }
                Row(Modifier.fillMaxWidth().padding(top = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                    Row(Modifier.weight(1f).clickable { showMusic = !showMusic }.padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Box(Modifier.size(22.dp).border(2.dp, Color(0xFF3A362E), RoundedCornerShape(2.dp)).background(Color.White.copy(.4f)), contentAlignment = Alignment.Center) {
                            if (showMusic) Text("✓", color = Color(0xFF1D6B4A), fontWeight = FontWeight.Bold)
                        }
                        Text("Show music", fontSize = 15.sp, color = ink)
                    }
                    Text("Events", Modifier.clickable { scope.launch { scroll.animateScrollTo(eventsY) } }.padding(6.dp),
                        fontWeight = FontWeight.SemiBold, fontSize = 14.sp, color = if (dark) green else Color(0xFF083D28))
                }
            }
        }
        ShelfBoard(dark)
        Bay(dark) {
            PaperCard(dark) {
                Text(if (sel == today) "Today" else sel.format(DateTimeFormatter.ofPattern("EEEE, MMM d", Locale.US)), fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 20.sp, color = green)
                when {
                    r == null && error != null -> Text(error!!, Modifier.padding(top = 8.dp), color = Color(0xFFA3241A))
                    r == null -> Text("Loading…", Modifier.padding(top = 8.dp), color = ink.copy(.7f))
                    dayList.isEmpty() -> Text(config.text.emptySchedule, Modifier.padding(top = 8.dp), color = ink.copy(.8f))
                }
                dayList.forEachIndexed { i, it ->
                    val live = it.source != "auto"
                    Row(Modifier.fillMaxWidth().clickable { detail = it }.drawBehind { if (i < dayList.lastIndex) drawRect(ink.copy(.18f), Offset(0f, size.height - 1f), Size(size.width, 1f)) }.padding(vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text(Instant.ofEpochMilli(it.startAt.toLong()).atZone(zone).format(timeFmt), Modifier.width(70.dp), fontWeight = FontWeight.Bold, fontSize = 15.sp, color = if (live) Color(0xFFC0392B).let { c -> if (dark) Color(0xFFFF8A73) else Color(0xFFA3241A) } else ink)
                        Text(it.title + (if (it.hosts.isNotEmpty()) " with " + it.hosts.joinToString(" and ") else "") + if (!live && !it.title.endsWith("music", true)) " music" else "",
                            Modifier.weight(1f), fontSize = 15.sp, color = ink)
                        if (live && signedIn && config.features.reminders && it.reminderKey.isNotBlank()) Icon(Icons.Outlined.Notifications, "Remind me", tint = ink.copy(.7f), modifier = Modifier.size(20.dp))
                    }
                }
            }
        }
        ShelfBoard(dark)
        // C5: Events (Babson Sound and Campus Groups) are a second paper on the Schedule tab; the Events link scrolls here.
        Bay(dark, Modifier.onGloballyPositioned { eventsY = it.positionInParent().y.toInt() }) {
            PaperCard(dark) {
                Text("Events", fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 28.sp, color = green)
                Text("From Campus Groups and Babson Sound.", fontSize = 14.sp, color = ink.copy(.75f))
                Spacer(Modifier.height(8.dp))
                val ev = events
                when {
                    ev == null -> Text("Loading…", color = ink.copy(.7f))
                    ev.isEmpty() -> Text("No events coming up.", fontSize = 15.sp, color = ink.copy(.8f))
                }
                ev.orEmpty().take(12).forEachIndexed { i, e ->
                    Row(Modifier.fillMaxWidth().clickable { event = e }.drawBehind { if (i < ev!!.size.coerceAtMost(12) - 1) drawRect(ink.copy(.18f), Offset(0f, size.height - 1f), Size(size.width, 1f)) }.padding(vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Flyer(e, Modifier.size(50.dp, 62.dp), small = true)
                        Column(Modifier.weight(1f)) {
                            Text(eventWhen(e, zone, today), fontSize = 12.sp, fontWeight = FontWeight.Bold, color = green)
                            Text(e.title, fontSize = 16.sp, fontWeight = FontWeight.Bold, color = ink, lineHeight = 19.sp)
                            if (e.place.isNotBlank()) Text(e.place, fontSize = 13.sp, color = ink.copy(.75f))
                        }
                        Icon(Icons.Outlined.Notifications, "Add to my calendar", tint = ink.copy(.7f), modifier = Modifier.size(20.dp).clickable { addToCalendar(ctx, e) })
                    }
                }
                Spacer(Modifier.height(8.dp))
                com.babsonradio.app.ui.room.InkLink("Add all to my calendar") { ctx.startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse("webcal://babsonradio.com/api/events.ics"))) }
            }
        }
        ShelfBoard(dark)
        Bay(dark) {
            Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
                WallCalendar(java.time.YearMonth.from(sel), sel.dayOfMonth, liveDays.filter { java.time.YearMonth.from(it) == java.time.YearMonth.from(sel) }.map { it.dayOfMonth }.toSet(),
                    sel.format(DateTimeFormatter.ofPattern("MMM d (EEE)", Locale.US)) + ": " + items.filter { day(it) == sel && it.source != "auto" }.let { l -> if (l.isEmpty()) "Music all day." else l.joinToString("; ") { x -> x.title + ", " + Instant.ofEpochMilli(x.startAt.toLong()).atZone(zone).format(timeFmt) } + ". Music the rest of the day." },
                    onPick = { d -> selected = sel.withDayOfMonth(d) })
            }
        }
    }

    event?.let { e -> EventSheet(e, zone, today) { event = null } }

    detail?.let { item ->
        var on by remember(item.id) { mutableStateOf(false) }
        val paper = com.babsonradio.app.ui.room.tex(com.babsonradio.app.R.drawable.paper, tileW = 300.dp)
        val live = item.source != "auto"
        val now = System.currentTimeMillis()
        val isOn = item.startAt <= now && item.endAt > now
        // C2: a paper sheet in both themes (Android bottom sheet)
        ModalBottomSheet(onDismissRequest = { detail = null }, containerColor = Color(0xFFF6F2E6), contentColor = Ink) {
            Column(Modifier.fillMaxWidth().background(paper).padding(horizontal = 20.dp).padding(bottom = 28.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                    Box(Modifier.size(84.dp).shadow(3.dp).background(Color(0xFF1D7850))) {
                        if (item.imageUrl.startsWith("http")) coil3.compose.AsyncImage(item.imageUrl, null, Modifier.fillMaxSize(), contentScale = androidx.compose.ui.layout.ContentScale.Crop)
                    }
                    Column(Modifier.weight(1f)) {
                        Text(item.title, fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 24.sp, color = Ink)
                        val t = Instant.ofEpochMilli(item.startAt.toLong()).atZone(zone); val e = Instant.ofEpochMilli(item.endAt.toLong()).atZone(zone)
                        Text(t.format(DateTimeFormatter.ofPattern("EEE, MMM d · h:mm", Locale.US)) + " to " + e.format(timeFmt) + (if (item.category.isNotBlank()) " · " + item.category.replaceFirstChar { it.uppercase() } else ""), fontSize = 14.sp, color = Color(0xFF45403A))
                        if (item.hosts.isNotEmpty()) Text("Host: " + item.hosts.joinToString(", "), fontSize = 14.sp, color = Color(0xFF45403A))
                    }
                }
                if (item.description.isNotBlank()) Text(item.description, fontSize = 16.sp, color = Ink)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (isOn) com.babsonradio.app.ui.auth.GreenKey("▶ Listen live", Modifier.weight(1f), big = false) { com.babsonradio.app.audio.PlayerConnection.let { if (!it.playing.value) it.toggle() }; detail = null }
                    if (live && signedIn && config.features.reminders && item.reminderKey.isNotBlank() && !isOn)
                        com.babsonradio.app.ui.auth.SteelKey(if (on) "🔔 Reminder on" else "🔔 Remind me", Modifier.weight(1f)) {
                            val v = !on; on = v
                            scope.launch { runCatching { Net.post("/api/reminders", obj("key" to item.reminderKey, "on" to v), OkReply.serializer()) }.onFailure { on = !v } }
                        }
                    com.babsonradio.app.ui.auth.SteelKey("Share", Modifier.weight(.7f)) {
                        val url = if (item.showSlug.isNotBlank()) "https://babsonradio.com/shows/${item.showSlug}" else "https://babsonradio.com/schedule"
                        ctx.startActivity(android.content.Intent.createChooser(android.content.Intent(android.content.Intent.ACTION_SEND).setType("text/plain").putExtra(android.content.Intent.EXTRA_TEXT, "${item.title} on Babson Radio: $url"), "Share"))
                    }
                }
                if (item.showSlug.isNotBlank()) Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                    com.babsonradio.app.ui.room.InkLink("See the show") { ctx.startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse("https://babsonradio.com/shows/${item.showSlug}"))) }
                    com.babsonradio.app.ui.room.InkLink("Past episodes") { ctx.startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse("https://babsonradio.com/shows/${item.showSlug}#episodes"))) }
                }
            }
        }
    }
}


@Serializable data class SoundEvent(val id: String = "", val title: String = "", val startAt: Double = 0.0, val endAt: Double = 0.0,
    val place: String = "", val details: String = "", val source: String = "club", val belongUrl: String = "")
@Serializable data class EventsReply(val events: List<SoundEvent> = emptyList())

/** "Tonight 7:30 PM", "Thu 6:00 PM", "Dec 22 6:00 PM" (the Events kicker). */
private fun eventWhen(e: SoundEvent, zone: ZoneId, today: LocalDate): String {
    val t = Instant.ofEpochMilli(e.startAt.toLong()).atZone(zone)
    val time = t.format(DateTimeFormatter.ofPattern("h:mm a", Locale.US))
    val d = t.toLocalDate()
    return when {
        d == today -> if (t.hour >= 17) "Tonight $time" else "Today $time"
        d == today.plusDays(1) -> "Tomorrow $time"
        d.isBefore(today.plusDays(7)) -> t.format(DateTimeFormatter.ofPattern("EEE", Locale.US)) + " " + time
        else -> t.format(DateTimeFormatter.ofPattern("MMM d", Locale.US)) + " " + time
    }
}

/** Events have no images on the server, so the flyer is a colored card: Babson Sound green for ours, Campus Groups blue for Belong's. */
@Composable
private fun Flyer(e: SoundEvent, modifier: Modifier, small: Boolean) {
    val c = if (e.source == "belong") listOf(Color(0xFF4A97D4), Color(0xFF1D5E8C)) else listOf(Color(0xFF1D7850), Color(0xFF0B4D33))
    Box(modifier.shadow(if (small) 2.dp else 0.dp).background(androidx.compose.ui.graphics.Brush.linearGradient(c)), contentAlignment = Alignment.Center) {
        Text(if (small) "Flyer" else e.title.split(":").first(), Modifier.padding(8.dp), fontFamily = HeadFont, fontWeight = FontWeight.Bold,
            fontSize = if (small) 12.sp else 34.sp, color = Color.White, textAlign = androidx.compose.ui.text.style.TextAlign.Center, maxLines = 2)
    }
}

private fun addToCalendar(ctx: android.content.Context, e: SoundEvent) = runCatching {
    ctx.startActivity(android.content.Intent(android.content.Intent.ACTION_INSERT).setData(android.provider.CalendarContract.Events.CONTENT_URI)
        .putExtra(android.provider.CalendarContract.Events.TITLE, e.title)
        .putExtra(android.provider.CalendarContract.Events.EVENT_LOCATION, e.place)
        .putExtra(android.provider.CalendarContract.Events.DESCRIPTION, e.details)
        .putExtra(android.provider.CalendarContract.EXTRA_EVENT_BEGIN_TIME, e.startAt.toLong())
        .putExtra(android.provider.CalendarContract.EXTRA_EVENT_END_TIME, e.endAt.toLong()))
}

/** C5 detail: paper sheet in day colors with the flyer on top (room-native-spec change log). */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun EventSheet(e: SoundEvent, zone: ZoneId, today: LocalDate, onDismiss: () -> Unit) {
    val ctx = androidx.compose.ui.platform.LocalContext.current
    val paper = com.babsonradio.app.ui.room.tex(com.babsonradio.app.R.drawable.paper, tileW = 300.dp)
    val s = Instant.ofEpochMilli(e.startAt.toLong()).atZone(zone); val en = Instant.ofEpochMilli(e.endAt.toLong()).atZone(zone)
    val tf = DateTimeFormatter.ofPattern("h:mm a", Locale.US)
    val now = System.currentTimeMillis()
    ModalBottomSheet(onDismissRequest = onDismiss, containerColor = Color(0xFFF6F2E6), contentColor = Ink) {
        Column(Modifier.fillMaxWidth().background(paper).padding(bottom = 28.dp)) {
            Flyer(e, Modifier.fillMaxWidth().height(150.dp), small = false)
            Column(Modifier.padding(horizontal = 20.dp, vertical = 14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(e.title, fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 24.sp, color = Ink)
                val day = when (s.toLocalDate()) { today -> if (s.hour >= 17) "Tonight" else "Today"; else -> s.format(DateTimeFormatter.ofPattern("EEE, MMM d", Locale.US)) }
                Text(listOf(day, s.format(tf) + " to " + en.format(tf), e.place).filter { it.isNotBlank() }.joinToString(" · "), fontSize = 14.sp, color = Color(0xFF45403A))
                if (e.details.isNotBlank()) Text(e.details, fontSize = 16.sp, color = Ink)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (e.startAt <= now && e.endAt > now) com.babsonradio.app.ui.auth.GreenKey("▶ Listen live", Modifier.weight(1f), big = false) {
                        com.babsonradio.app.audio.PlayerConnection.let { if (!it.playing.value) it.toggle() }; onDismiss()
                    }
                    com.babsonradio.app.ui.auth.SteelKey("🔔 Remind me", Modifier.weight(1f)) { addToCalendar(ctx, e) }
                    if (e.place.isNotBlank()) com.babsonradio.app.ui.auth.SteelKey("Directions", Modifier.weight(1f)) {
                        runCatching { ctx.startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse("geo:0,0?q=" + android.net.Uri.encode(e.place + ", Babson College")))) }
                    }
                }
                if (e.belongUrl.isNotBlank()) com.babsonradio.app.ui.room.InkLink("Open in Campus Groups") { ctx.startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(e.belongUrl))) }
            }
        }
    }
}

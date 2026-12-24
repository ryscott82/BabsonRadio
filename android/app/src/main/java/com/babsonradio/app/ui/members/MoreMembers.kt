package com.babsonradio.app.ui.members

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TimePicker
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.babsonradio.app.data.BackendError
import com.babsonradio.app.data.Net
import com.babsonradio.app.data.OkReply
import com.babsonradio.app.data.obj
import com.babsonradio.app.ui.HeadFont
import com.babsonradio.app.ui.OutlinedTextField
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.Locale

/*
 * Booth PC sub-screens (E2, E6-E8, E4), drawn on the monitor with the desk parts (desk-native-spec.md):
 * a big screen title, Wells for groups, the LCD for status lines, DeskCheck ticks, DeskChip choices, ScreenKeys for actions.
 * Confirmations happen inline in the row (the booth app has no pop-up dialogs); only the date and time pickers stay system dialogs.
 */

/** The screen title on a sub-page (.k-h). */
@Composable
internal fun ScreenTitle(text: String) = Text(text, fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 26.sp, color = DeskInk.text())

@Composable
internal fun DeskErr(text: String) = Text(text, fontSize = 14.sp, color = DeskInk.err())

@Composable
internal fun DeskOk(text: String) = Text(text, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = DeskInk.ok())

/** .k-radio: a round answer key in the quiz. */
@Composable
private fun DeskRadio(checked: Boolean, label: String, onPick: () -> Unit) {
    val night = LocalDeskNight.current
    Row(Modifier.fillMaxWidth().semantics(mergeDescendants = true) { role = Role.RadioButton; selected = checked }.clickable { onPick() }.padding(vertical = 6.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(20.dp).clip(CircleShape).background(if (night) Color(0xFF16171A) else Color(0xFFF4F5F6))
            .border(1.dp, Color.Black.copy(if (night) .6f else .3f), CircleShape), contentAlignment = Alignment.Center) {
            if (checked) Box(Modifier.size(10.dp).background(if (night) LcdGreen else Color(0xFF0B5236), CircleShape))
        }
        Text(label, Modifier.weight(1f), fontSize = 15.sp, color = DeskInk.text())
    }
}

/** A row on the screen: two lines on the left, an action on the right, a thin rule under it. */
@Composable
internal fun DeskRow(top: String, sub: String, tag: String? = null, action: (@Composable () -> Unit)? = null) {
    Row(Modifier.fillMaxWidth().padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        Column(Modifier.weight(1f)) {
            if (tag != null) Text(tag.uppercase(), fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp, color = DeskInk.sub())
            Text(top, fontWeight = FontWeight.SemiBold, fontSize = 15.sp, color = DeskInk.text())
            Text(sub, fontSize = 13.sp, color = DeskInk.sub())
        }
        action?.invoke()
    }
    Box(Modifier.fillMaxWidth().height(1.dp).background(DeskInk.text().copy(.12f)))
}

// ---------- Training (E2): check-in, then the quiz once an admin confirms ----------

@Serializable data class QuizQ(val id: String = "", val q: String = "", val options: List<String> = emptyList())
@Serializable data class Training(
    val trained: Boolean = false, val staff: Boolean = false, val requested: Boolean = false, val passPercent: Int = 80,
    val checkIn: String = "none", val conductSigned: Boolean = false, val questions: List<QuizQ> = emptyList(),
)
@Serializable data class WrongQ(val id: String = "", val why: String = "")
@Serializable data class QuizResult(val passed: Boolean = false, val percent: Int = 0, val passPercent: Int = 80, val wrong: List<WrongQ> = emptyList())

@Composable
fun TrainingScreen(onBack: () -> Unit) {
    var t by remember { mutableStateOf<Training?>(null) }
    var err by remember { mutableStateOf<String?>(null) }
    var result by remember { mutableStateOf<QuizResult?>(null) }
    if (t == null && err == null) DeskBusy("Loading training…")
    val answers = remember { mutableStateMapOf<String, Int>() }
    val scope = rememberCoroutineScope()
    val ctx = androidx.compose.ui.platform.LocalContext.current
    suspend fun load() { try { t = Net.get("/api/training", Training.serializer()) } catch (e: BackendError) { err = e.message } }
    LaunchedEffect(Unit) { load() }
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        ScreenTitle("Studio training")
        err?.let { DeskErr(it) }
        val tr = t
        // Training is online only (Ryan, Dec 15): agreement, then the video, then the quiz last. The server decides which step is open.
        if (tr != null) when {
            tr.trained -> { DeskLcd { LcdLine("TRAINED"); LcdLine("You can book the studio.", dim = true) } }
            result?.passed == true -> { Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) { BigTick() }; DeskOk("Passed with ${result!!.percent}%. You're trained.") }
            tr.questions.isNotEmpty() -> {
                DeskLcd { LcdLine("QUIZ  ${answers.size}/${tr.questions.size}"); LcdLine("Pass mark ${tr.passPercent}%", dim = true) }
                result?.let { r -> Well { WellTitle("Not yet: ${r.percent}%"); r.wrong.forEach { DeskText("• ${it.why}", sub = true) }; DeskText("Fix the ones above and send again.") } }
                tr.questions.forEachIndexed { n, q ->
                    Well {
                        WellTitle("${n + 1}. ${q.q}")
                        q.options.forEachIndexed { i, o -> DeskRadio(answers[q.id] == i, o) { answers[q.id] = i } }
                    }
                }
                ScreenKey("Send answers", Modifier.fillMaxWidth(), enabled = answers.size == tr.questions.size, primary = true) {
                    scope.launch {
                        try { val body = buildJsonObject { put("answers", buildJsonObject { answers.forEach { (k, v) -> put(k, v) } }) }; result = Net.post("/api/training", body, QuizResult.serializer()); load() }
                        catch (e: BackendError) { err = e.message }
                    }
                }
            }
            tr.checkIn == "pending" -> DeskLcd { LcdLine("CHECKED IN"); LcdLine("The quiz opens here once staff confirm.", dim = true) }
            else -> Well {
                WellTitle("Before you book")
                DeskText("Sign the studio agreement and watch the training video on babsonradio.com, then the quiz opens here.")
                KeyRow {
                    ScreenKey("Open training", Modifier.weight(1f), primary = true) { ctx.startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse("https://babsonradio.com/training"))) }
                    ScreenKey("I'm done", Modifier.weight(1f)) { scope.launch { load() } }
                }
            }
        }
    }
}

// ---------- Slots (E6, E7): request an on-air time, see my requests ----------

@Serializable data class SlotRow(val id: String = "", val title: String = "", val startAt: Double = 0.0, val endAt: Double = 0.0, val durationMin: Int = 0, val status: String = "", val autoBlockedReason: String = "")
@Serializable data class SlotsMine(val requests: List<SlotRow> = emptyList())
@Serializable data class SlotReply(val id: String = "", val skipped: List<String> = emptyList(), val needsAgreement: Boolean = false, val quiet: Boolean = false, val warning: String? = null)

private val CATEGORIES = listOf("music", "talk", "interview", "news", "podcast", "other")

@Composable
fun SlotsScreen(onBack: () -> Unit) {
    val zone = ZoneId.systemDefault()
    var mine by remember { mutableStateOf<SlotsMine?>(null) }
    var creating by remember { mutableStateOf(false) }
    var err by remember { mutableStateOf<String?>(null) }
    var cancel by remember { mutableStateOf<String?>(null) }
    if (mine == null && err == null) DeskBusy("Loading your shows…")
    val scope = rememberCoroutineScope()
    suspend fun load() { try { mine = Net.get("/api/slots/mine", SlotsMine.serializer()) } catch (e: BackendError) { err = e.message } }
    LaunchedEffect(Unit) { load() }
    val fmt = DateTimeFormatter.ofPattern("EEE, MMM d · h:mm a", Locale.US)

    if (creating) { NewSlot(onDone = { creating = false; scope.launch { load() } }, onBack = { creating = false }); return }

    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        ScreenTitle("My shows")
        BigKey("Request a show", "Live or pre-recorded, 30 to 90 minutes") { creating = true }
        err?.let { DeskErr(it) }
        Well {
            WellTitle("My requests")
            val rs = mine?.requests
            if (rs != null && rs.isEmpty()) DeskText("No requests yet.", sub = true)
            rs?.forEach { r ->
                DeskRow(r.title, Instant.ofEpochMilli(r.startAt.toLong()).atZone(zone).format(fmt) + " · ${r.durationMin} min", tag = r.status) {
                    if (r.status == "pending" || r.status == "approved") {
                        if (cancel == r.id) Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            ScreenKey("Cancel it") { cancel = null; scope.launch { runCatching { Net.post("/api/slots/cancel", obj("id" to r.id), OkReply.serializer()) }; load() } }
                            ScreenKey("Keep") { cancel = null }
                        } else ScreenKey("Cancel") { cancel = r.id }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun NewSlot(onDone: () -> Unit, onBack: () -> Unit) {
    val zone = ZoneId.systemDefault()
    var title by remember { mutableStateOf("") }; var desc by remember { mutableStateOf("") }
    var live by remember { mutableStateOf(true) }; var cat by remember { mutableStateOf("music") }
    var date by remember { mutableStateOf(LocalDate.now(zone).plusDays(2)) }; var time by remember { mutableStateOf(LocalTime.of(18, 0)) }
    var duration by remember { mutableStateOf(60) }; var repeat by remember { mutableStateOf(0) }
    var policy by remember { mutableStateOf(false) }; var gear by remember { mutableStateOf(false) }; var content by remember { mutableStateOf(false) }
    var showDate by remember { mutableStateOf(false) }; var showTime by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }; var err by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        ScreenTitle("Request a show")
        Well {
            WellTitle("The show")
            OutlinedTextField(title, { title = it }, Modifier.fillMaxWidth(), label = { Text("Show title") }, singleLine = true)
            OutlinedTextField(desc, { desc = it }, Modifier.fillMaxWidth(), label = { Text("What is it about?") }, minLines = 2)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { DeskChip("Live", ok = if (live) true else null) { live = true }; DeskChip("Pre-recorded", ok = if (!live) true else null) { live = false } }
            Row(Modifier.horizontalScroll(rememberScrollState()).fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                CATEGORIES.forEach { c -> DeskChip(c.replaceFirstChar { it.uppercase() }, ok = if (cat == c) true else null) { cat = c } }
            }
        }
        Well {
            WellTitle("When")
            DeskLcd {
                LcdLine(date.format(DateTimeFormatter.ofPattern("EEE MMM d", Locale.US)).uppercase() + "  " + time.format(DateTimeFormatter.ofPattern("h:mm a", Locale.US)))
                LcdLine("$duration MIN" + if (repeat > 0) "  ·  +$repeat WEEKS" else "", dim = true)
            }
            KeyRow { ScreenKey("Pick day", Modifier.weight(1f)) { showDate = true }; ScreenKey("Pick time", Modifier.weight(1f)) { showTime = true } }
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) { listOf(30, 60, 90).forEach { m -> DeskChip("$m min", ok = if (duration == m) true else null) { duration = m } } }
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                DeskText("Repeat"); (0..3).forEach { w -> DeskChip(if (w == 0) "No" else "+$w wk", ok = if (repeat == w) true else null) { repeat = w } }
            }
        }
        Well {
            DeskCheck(policy, "I agree to the studio and show policy") { policy = it }
            DeskCheck(gear, "I agree to the gear policy") { gear = it }
            DeskCheck(content, "I agree to the content requirements") { content = it }
        }
        err?.let { DeskErr(it) }
        KeyRow {
            ScreenKey("Cancel", Modifier.weight(1f)) { onBack() }
            ScreenKey(if (busy) "Sending…" else "Send request", Modifier.weight(1.4f), primary = true, enabled = !busy && title.isNotBlank() && desc.length >= 10 && policy && gear && content) {
                busy = true; err = null
                val start = date.atTime(time).atZone(zone).toInstant().toEpochMilli()
                val body = buildJsonObject {
                    put("title", title.trim()); put("description", desc.trim()); put("type", if (live) "live" else "prerecorded"); put("category", cat)
                    put("startAt", start); put("durationMin", duration); put("repeatWeeks", repeat)
                    put("policyAck", true); put("gearAck", true); put("contentAck", true); put("justMe", true)
                }
                scope.launch { try { Net.post("/api/slots/request", body, SlotReply.serializer()); onDone() } catch (e: BackendError) { err = e.message } finally { busy = false } }
            }
        }
    }
    if (showDate) {
        val st = rememberDatePickerState(initialSelectedDateMillis = date.atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli())
        DatePickerDialog({ showDate = false }, confirmButton = { TextButton({ st.selectedDateMillis?.let { date = Instant.ofEpochMilli(it).atZone(ZoneOffset.UTC).toLocalDate() }; showDate = false }) { Text("OK") } }, dismissButton = { TextButton({ showDate = false }) { Text("Cancel") } }) { DatePicker(st) }
    }
    if (showTime) {
        val st = rememberTimePickerState(time.hour, time.minute, false)
        AlertDialog({ showTime = false }, confirmButton = { TextButton({ time = LocalTime.of(st.hour, if (st.minute < 15) 0 else if (st.minute < 45) 30 else 0); showTime = false }) { Text("OK") } }, dismissButton = { TextButton({ showTime = false }) { Text("Cancel") } }, text = { TimePicker(st) })
    }
}

// ---------- Host panel (E8): controls only while a show's window is open ----------

@Serializable data class HostShow(val id: String = "", val title: String = "", val open: Boolean = false)
@Serializable data class HostStatus(val hosting: Boolean = false, val controlsOpen: Boolean = false, val shows: List<HostShow> = emptyList())

@Composable
fun HostScreen(onBack: () -> Unit) {
    var st by remember { mutableStateOf<HostStatus?>(null) }
    var err by remember { mutableStateOf<String?>(null) }
    var msg by remember { mutableStateOf<String?>(null) }
    if (st == null && err == null) DeskBusy("Loading the host panel…")
    var headline by remember { mutableStateOf("") }; var message by remember { mutableStateOf("") }; var staffText by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()
    LaunchedEffect(Unit) { try { st = Net.get("/api/host/status", HostStatus.serializer()) } catch (e: BackendError) { err = e.message } }
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        ScreenTitle("Host panel")
        err?.let { DeskErr(it) }
        msg?.let { DeskOk(it) }
        val s = st
        if (s != null) {
            val open = s.shows.firstOrNull { it.open }
            DeskLcd {
                if (open != null) { LcdLine("ON NOW  ${open.title.uppercase()}") ; LcdLine(if (s.controlsOpen) "Controls open" else "Controls closed", dim = true) }
                else if (s.shows.isEmpty()) LcdLine("NO SHOWS YET", dim = true)
                else { LcdLine("OFF AIR"); LcdLine("Controls open 4 h before your show", dim = true) }
            }
            if (s.shows.isNotEmpty()) Well { WellTitle("My shows"); s.shows.forEach { DeskText(it.title + if (it.open) "  · on now" else "") } }
            if (s.controlsOpen && open != null) {
                Well {
                    WellTitle("Pin a message to ${open.title}")
                    OutlinedTextField(headline, { headline = it }, Modifier.fillMaxWidth(), label = { Text("Headline") }, singleLine = true)
                    OutlinedTextField(message, { message = it }, Modifier.fillMaxWidth(), label = { Text("Message") }, minLines = 2)
                    KeyRow {
                        ScreenKey("Clear", Modifier.weight(1f)) { headline = ""; message = ""; scope.launch { msg = try { Net.post("/api/live/note", obj("occId" to open.id, "headline" to "", "message" to ""), OkReply.serializer()); "Cleared." } catch (e: BackendError) { e.message } } }
                        ScreenKey("Pin message", Modifier.weight(1.4f), primary = true) { scope.launch { msg = try { Net.post("/api/live/note", obj("occId" to open.id, "headline" to headline, "message" to message), OkReply.serializer()); "Pinned." } catch (e: BackendError) { e.message } } }
                    }
                }
                Well {
                    WellTitle("Message the station staff")
                    OutlinedTextField(staffText, { staffText = it }, Modifier.fillMaxWidth(), label = { Text("Short note") }, minLines = 2)
                    ScreenKey("Send to staff", Modifier.fillMaxWidth(), enabled = staffText.isNotBlank()) { scope.launch { msg = try { Net.post("/api/host/staff-message", obj("text" to staffText), OkReply.serializer()); staffText = ""; "Sent." } catch (e: BackendError) { e.message } } }
                }
            }
        }
    }
}

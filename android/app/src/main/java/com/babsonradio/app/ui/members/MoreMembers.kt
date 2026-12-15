package com.babsonradio.app.ui.members

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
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
import androidx.compose.ui.unit.dp
import com.babsonradio.app.data.BackendError
import com.babsonradio.app.data.Net
import com.babsonradio.app.data.OkReply
import com.babsonradio.app.data.obj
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
    val answers = remember { mutableStateMapOf<String, Int>() }
    val scope = rememberCoroutineScope()
    suspend fun load() { try { t = Net.get("/api/training", Training.serializer()) } catch (e: BackendError) { err = e.message } }
    LaunchedEffect(Unit) { load() }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        TextButton(onBack) { Text("Back") }
        Text("Studio training", style = MaterialTheme.typography.headlineMedium)
        err?.let { Text(it, color = MaterialTheme.colorScheme.error) }
        val tr = t
        if (tr != null) when {
            tr.trained -> Text("You're trained. Thank you.", color = MaterialTheme.colorScheme.primary)
            result?.passed == true -> Text("Passed with ${result!!.percent}%. You're trained.", color = MaterialTheme.colorScheme.primary)
            tr.questions.isNotEmpty() -> {
                Text("Answer every question. You need ${tr.passPercent}% to pass.", color = MaterialTheme.colorScheme.onSurfaceVariant)
                result?.let { r -> Text("Not yet: ${r.percent}%. Review the ones marked and try again.", color = MaterialTheme.colorScheme.error); r.wrong.forEach { Text("• ${it.why}", style = MaterialTheme.typography.bodySmall) } }
                tr.questions.forEach { q ->
                    Text(q.q, style = MaterialTheme.typography.titleMedium)
                    q.options.forEachIndexed { i, o -> Row(Modifier.fillMaxWidth().clickable { answers[q.id] = i }, verticalAlignment = Alignment.CenterVertically) { RadioButton(answers[q.id] == i, { answers[q.id] = i }); Text(o, Modifier.weight(1f)) } }
                }
                Button({
                    scope.launch {
                        try { val body = buildJsonObject { put("answers", buildJsonObject { answers.forEach { (k, v) -> put(k, v) } }) }; result = Net.post("/api/training", body, QuizResult.serializer()); load() }
                        catch (e: BackendError) { err = e.message }
                    }
                }, Modifier.fillMaxWidth(), enabled = answers.size == tr.questions.size) { Text("Submit answers") }
            }
            tr.checkIn == "pending" -> Text("You're checked in. An admin will confirm you're at training, then the quiz opens here.")
            else -> {
                Text("Come to an in-person training, then tap check in. An admin confirms you're there and the quiz opens.")
                Button({ scope.launch { try { Net.post("/api/training/checkin", obj(), OkReply.serializer()); load() } catch (e: BackendError) { err = e.message } } }, Modifier.fillMaxWidth()) { Text("I'm at training") }
            }
        }
    }
}

// ---------- Slots (E6, E7): request an on-air time, see my requests ----------

@Serializable data class SlotRow(val id: String = "", val title: String = "", val startAt: Double = 0.0, val endAt: Double = 0.0, val durationMin: Int = 0, val status: String = "", val autoBlockedReason: String = "")
@Serializable data class SlotsMine(val requests: List<SlotRow> = emptyList())
@Serializable data class SlotReply(val id: String = "", val skipped: List<String> = emptyList(), val needsAgreement: Boolean = false, val quiet: Boolean = false, val warning: String? = null)

private val CATEGORIES = listOf("music", "talk", "interview", "news", "podcast", "other")

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SlotsScreen(onBack: () -> Unit) {
    val zone = ZoneId.systemDefault()
    var mine by remember { mutableStateOf<SlotsMine?>(null) }
    var creating by remember { mutableStateOf(false) }
    var err by remember { mutableStateOf<String?>(null) }
    var cancel by remember { mutableStateOf<SlotRow?>(null) }
    val scope = rememberCoroutineScope()
    suspend fun load() { try { mine = Net.get("/api/slots/mine", SlotsMine.serializer()) } catch (e: BackendError) { err = e.message } }
    LaunchedEffect(Unit) { load() }
    val fmt = DateTimeFormatter.ofPattern("EEE, MMM d · h:mm a", Locale.US)

    if (creating) { NewSlot(onDone = { creating = false; scope.launch { load() } }, onBack = { creating = false }); return }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
        TextButton(onBack) { Text("Back") }
        Text("My shows", Modifier.padding(horizontal = 16.dp), style = MaterialTheme.typography.headlineMedium)
        Button({ creating = true }, Modifier.fillMaxWidth().padding(16.dp)) { Text("Request a show slot") }
        err?.let { Text(it, Modifier.padding(16.dp), color = MaterialTheme.colorScheme.error) }
        mine?.requests?.let { rs -> if (rs.isEmpty()) Text("No requests yet.", Modifier.padding(16.dp), color = MaterialTheme.colorScheme.onSurfaceVariant) else rs.forEach { r ->
            ListItem(
                overlineContent = { Text(r.status) },
                headlineContent = { Text(r.title) },
                supportingContent = { Text(Instant.ofEpochMilli(r.startAt.toLong()).atZone(zone).format(fmt) + " · ${r.durationMin} min") },
                trailingContent = { if (r.status == "pending" || r.status == "approved") TextButton({ cancel = r }) { Text("Cancel") } },
            ); HorizontalDivider()
        } }
    }
    cancel?.let { r -> AlertDialog({ cancel = null }, title = { Text("Cancel this show request?") },
        confirmButton = { TextButton({ cancel = null; scope.launch { runCatching { Net.post("/api/slots/cancel", obj("id" to r.id), OkReply.serializer()) }; load() } }) { Text("Cancel request") } },
        dismissButton = { TextButton({ cancel = null }) { Text("Keep it") } }) }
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
    var busy by remember { mutableStateOf(false) }; var err by remember { mutableStateOf<String?>(null) }; var note by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        TextButton(onBack) { Text("Back") }
        Text("Request a show slot", style = MaterialTheme.typography.headlineMedium)
        OutlinedTextField(title, { title = it }, Modifier.fillMaxWidth(), label = { Text("Show title") }, singleLine = true)
        OutlinedTextField(desc, { desc = it }, Modifier.fillMaxWidth(), label = { Text("What is it about?") }, minLines = 2)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { FilterChip(live, { live = true }, { Text("Live") }); FilterChip(!live, { live = false }, { Text("Pre-recorded") }) }
        Row(Modifier.horizontalScroll(rememberScrollState()).fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) { CATEGORIES.forEach { c -> FilterChip(cat == c, { cat = c }, { Text(c.replaceFirstChar { it.uppercase() }) }) } }
        OutlinedButton({ showDate = true }, Modifier.fillMaxWidth()) { Text(date.format(DateTimeFormatter.ofPattern("EEEE, MMM d", Locale.US))) }
        OutlinedButton({ showTime = true }, Modifier.fillMaxWidth()) { Text(time.format(DateTimeFormatter.ofPattern("h:mm a", Locale.US))) }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { listOf(30, 60, 90).forEach { m -> FilterChip(duration == m, { duration = m }, { Text("$m min") }) } }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) { Text("Repeat"); (0..3).forEach { w -> FilterChip(repeat == w, { repeat = w }, { Text(if (w == 0) "No" else "+$w wk") }) } }
        Row(Modifier.clickable { policy = !policy }, verticalAlignment = Alignment.CenterVertically) { Checkbox(policy, { policy = it }); Text("I agree to the studio and show policy", Modifier.weight(1f)) }
        Row(Modifier.clickable { gear = !gear }, verticalAlignment = Alignment.CenterVertically) { Checkbox(gear, { gear = it }); Text("I agree to the gear policy", Modifier.weight(1f)) }
        Row(Modifier.clickable { content = !content }, verticalAlignment = Alignment.CenterVertically) { Checkbox(content, { content = it }); Text("I agree to the content requirements", Modifier.weight(1f)) }
        err?.let { Text(it, color = MaterialTheme.colorScheme.error) }
        note?.let { Text(it, color = MaterialTheme.colorScheme.primary) }
        Button({
            busy = true; err = null
            val start = date.atTime(time).atZone(zone).toInstant().toEpochMilli()
            val body = buildJsonObject {
                put("title", title.trim()); put("description", desc.trim()); put("type", if (live) "live" else "prerecorded"); put("category", cat)
                put("startAt", start); put("durationMin", duration); put("repeatWeeks", repeat)
                put("policyAck", true); put("gearAck", true); put("contentAck", true); put("justMe", true)
            }
            scope.launch { try { val r = Net.post("/api/slots/request", body, SlotReply.serializer()); note = r.warning ?: "Requested. Staff approve it, or it approves itself within a day."; onDone() } catch (e: BackendError) { err = e.message } finally { busy = false } }
        }, Modifier.fillMaxWidth(), enabled = !busy && title.isNotBlank() && desc.length >= 10 && policy && gear && content) { Text("Send request") }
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
    var headline by remember { mutableStateOf("") }; var message by remember { mutableStateOf("") }; var staffText by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()
    LaunchedEffect(Unit) { try { st = Net.get("/api/host/status", HostStatus.serializer()) } catch (e: BackendError) { err = e.message } }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        TextButton(onBack) { Text("Back") }
        Text("Host panel", style = MaterialTheme.typography.headlineMedium)
        err?.let { Text(it, color = MaterialTheme.colorScheme.error) }
        msg?.let { Text(it, color = MaterialTheme.colorScheme.primary) }
        val s = st
        if (s != null) {
            if (s.shows.isEmpty()) Text("You have no shows yet.", color = MaterialTheme.colorScheme.onSurfaceVariant)
            s.shows.forEach { Text(it.title + if (it.open) "  (on now)" else "") }
            val open = s.shows.firstOrNull { it.open }
            if (s.controlsOpen && open != null) {
                HorizontalDivider()
                Text("Pin a message to ${open.title}", style = MaterialTheme.typography.titleMedium)
                OutlinedTextField(headline, { headline = it }, Modifier.fillMaxWidth(), label = { Text("Headline") }, singleLine = true)
                OutlinedTextField(message, { message = it }, Modifier.fillMaxWidth(), label = { Text("Message") }, minLines = 2)
                Button({ scope.launch { msg = try { Net.post("/api/live/note", obj("occId" to open.id, "headline" to headline, "message" to message), OkReply.serializer()); "Pinned." } catch (e: BackendError) { e.message } } }, Modifier.fillMaxWidth()) { Text("Pin message") }
                OutlinedButton({ headline = ""; message = ""; scope.launch { msg = try { Net.post("/api/live/note", obj("occId" to open.id, "headline" to "", "message" to ""), OkReply.serializer()); "Cleared." } catch (e: BackendError) { e.message } } }, Modifier.fillMaxWidth()) { Text("Clear pinned message") }
                HorizontalDivider()
                Text("Message the station staff", style = MaterialTheme.typography.titleMedium)
                OutlinedTextField(staffText, { staffText = it }, Modifier.fillMaxWidth(), label = { Text("Short note") }, minLines = 2)
                Button({ scope.launch { msg = try { Net.post("/api/host/staff-message", obj("text" to staffText), OkReply.serializer()); staffText = ""; "Sent." } catch (e: BackendError) { e.message } } }, Modifier.fillMaxWidth(), enabled = staffText.isNotBlank()) { Text("Send to staff") }
            } else if (s.shows.isNotEmpty()) Text("Controls open 4 hours before your show and close 4 hours after.", color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

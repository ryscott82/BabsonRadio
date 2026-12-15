package com.babsonradio.app.ui.members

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
import androidx.compose.material3.OutlinedTextField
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
    if (!isStudent) {
        Column(Modifier.fillMaxSize().padding(32.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
            Text("Members is for Babson students", style = MaterialTheme.typography.titleLarge)
            Text("Sign in with your Babson email to book the studio and request show slots.", Modifier.padding(top = 8.dp, bottom = 16.dp), color = MaterialTheme.colorScheme.onSurfaceVariant)
            Button(onSignIn) { Text("Sign in") }
        }
        return
    }
    var sub by remember { mutableStateOf(Sub.Home) }
    when (sub) {
        Sub.Home -> Home(config, me, { sub = Sub.Book }, { sub = Sub.Mine }, { sub = Sub.Training }, { sub = Sub.Slots }, { sub = Sub.Host })
        Sub.Book -> BookStudio(me) { sub = Sub.Home }
        Sub.Mine -> MyBookingsList { sub = Sub.Home }
        Sub.Training -> TrainingScreen { sub = Sub.Home }
        Sub.Slots -> SlotsScreen { sub = Sub.Home }
        Sub.Host -> HostScreen { sub = Sub.Home }
    }
}

@Composable
private fun Home(config: AppConfig, me: Me?, onBook: () -> Unit, onMine: () -> Unit, onTraining: () -> Unit, onSlots: () -> Unit, onHost: () -> Unit) {
    val visible = config.members.sections.filter { it.visible }.map { it.id }.toSet().ifEmpty { setOf("book", "training", "slots", "host", "events") }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("Front desk", style = MaterialTheme.typography.headlineMedium)
        Text("Radio training: " + if (me?.radioTrained == true) "done" else "not yet", color = if (me?.radioTrained == true) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant)
        Text("Studio training: " + if (me?.studioTrained == true) "done" else "not yet", color = if (me?.studioTrained == true) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant)
        if ("training" in visible && me?.studioTrained != true) Button(onTraining, Modifier.fillMaxWidth()) { Text("Studio training") }
        if (config.features.studioBooking && "book" in visible) {
            if (me?.studioTrained == true) {
                Button(onBook, Modifier.fillMaxWidth()) { Text("Book the studio") }
                OutlinedButton(onMine, Modifier.fillMaxWidth()) { Text("My bookings") }
            } else Text("Finish studio training to book the room.", color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        if (config.features.slotRequests && "slots" in visible) OutlinedButton(onSlots, Modifier.fillMaxWidth()) { Text("My shows and slot requests") }
        if ("host" in visible) OutlinedButton(onHost, Modifier.fillMaxWidth()) { Text("Host panel") }
        val ctx = androidx.compose.ui.platform.LocalContext.current
        var door by remember { mutableStateOf<String?>(null) }
        val scope = rememberCoroutineScope()
        OutlinedButton({ scope.launch { door = com.babsonradio.app.data.DoorSignIn.run() } }, Modifier.fillMaxWidth()) { Text("Sign in at the studio door") }
        door?.let { m -> AlertDialog({ door = null }, title = { Text("Studio door") }, text = { Text(m) }, confirmButton = { TextButton({ door = null }) { Text("OK") } }) }
        if (config.text.quietHoursNotice.isNotBlank()) Text(config.text.quietHoursNotice, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
private fun MyBookingsList(onBack: () -> Unit) {
    var data by remember { mutableStateOf<MyBookings?>(null) }
    var err by remember { mutableStateOf<String?>(null) }
    var cancelling by remember { mutableStateOf<Booking?>(null) }
    val scope = rememberCoroutineScope()
    suspend fun load() { try { data = Net.get("/api/studio/mine", MyBookings.serializer()) } catch (e: BackendError) { err = e.message } }
    LaunchedEffect(Unit) { load() }
    val fmt = DateTimeFormatter.ofPattern("EEE, MMM d · h:mm a", Locale.US)
    val zone = ZoneId.systemDefault()
    Column(Modifier.fillMaxSize()) {
        TextButton(onBack) { Text("Back") }
        err?.let { Text(it, Modifier.padding(16.dp), color = MaterialTheme.colorScheme.error) }
        val d = data
        if (d != null && d.upcoming.isEmpty()) Text("No upcoming bookings.", Modifier.padding(16.dp), color = MaterialTheme.colorScheme.onSurfaceVariant)
        d?.upcoming?.forEach { b ->
            ListItem(
                headlineContent = { Text(Instant.ofEpochMilli(b.startAt.toLong()).atZone(zone).format(fmt)) },
                supportingContent = { Text("${((b.endAt - b.startAt) / 60000).toInt()} minutes") },
                trailingContent = { TextButton({ cancelling = b }) { Text("Cancel") } },
            )
            HorizontalDivider()
        }
    }
    cancelling?.let { b ->
        AlertDialog(onDismissRequest = { cancelling = null }, title = { Text("Cancel this booking?") },
            text = { Text("Cancelling late may be flagged for the E-board to review.") },
            confirmButton = { TextButton({ cancelling = null; scope.launch { runCatching { Net.post("/api/studio/cancel", obj("id" to b.id), OkReply.serializer()) }; load() } }) { Text("Cancel booking") } },
            dismissButton = { TextButton({ cancelling = null }) { Text("Keep it") } })
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun BookStudio(me: Me?, onBack: () -> Unit) {
    val zone = ZoneId.systemDefault()
    var date by remember { mutableStateOf(LocalDate.now(zone)) }
    var time by remember { mutableStateOf(LocalTime.now(zone).hour.let { h -> if (h in 7..21) LocalTime.of(h + 1, 0) else LocalTime.of(9, 0) }) }
    var duration by remember { mutableStateOf(60) }
    var justMe by remember { mutableStateOf(true) }
    val guests = remember { mutableStateListOf<Pair<String, String>>() }
    var ack by remember { mutableStateOf(false) }
    var showDate by remember { mutableStateOf(false) }; var showTime by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }; var err by remember { mutableStateOf<String?>(null) }; var done by remember { mutableStateOf<BookReply?>(null) }
    val scope = rememberCoroutineScope()

    done?.let { r ->
        Column(Modifier.fillMaxSize().padding(24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text("Booked", style = MaterialTheme.typography.headlineMedium, color = MaterialTheme.colorScheme.primary)
            Text(Instant.ofEpochMilli(r.startAt.toLong()).atZone(zone).format(DateTimeFormatter.ofPattern("EEEE, MMM d · h:mm a", Locale.US)))
            r.warning?.takeIf { it.isNotBlank() }?.let { Text(it, color = Tok.orange) }   // quiet hours warn, never block
            Button(onBack) { Text("Done") }
        }
        return
    }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        TextButton(onBack) { Text("Back") }
        Text("Book the studio", style = MaterialTheme.typography.headlineMedium)
        OutlinedButton({ showDate = true }, Modifier.fillMaxWidth()) { Text(date.format(DateTimeFormatter.ofPattern("EEEE, MMM d", Locale.US))) }
        OutlinedButton({ showTime = true }, Modifier.fillMaxWidth()) { Text(time.format(DateTimeFormatter.ofPattern("h:mm a", Locale.US))) }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { listOf(30, 60, 90).forEach { m -> FilterChip(duration == m, { duration = m }, { Text("$m min") }) } }
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.clickable { justMe = !justMe }) { Checkbox(justMe, { justMe = it }); Text("Just me") }
        if (!justMe) {
            guests.forEachIndexed { i, g ->
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(g.first, { guests[i] = it to g.second }, Modifier.weight(1f), label = { Text("Name") }, singleLine = true)
                    OutlinedTextField(g.second, { guests[i] = g.first to it }, Modifier.weight(1f), label = { Text("Email") }, singleLine = true)
                }
            }
            TextButton({ guests.add("" to "") }) { Text("Add a guest") }
        }
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.clickable { ack = !ack }) { Checkbox(ack, { ack = it }); Text("I have entered everyone coming with me", Modifier.weight(1f)) }
        err?.let { Text(it, color = MaterialTheme.colorScheme.error) }
        Button({
            busy = true; err = null
            val start = date.atTime(time).atZone(zone).toInstant().toEpochMilli()
            val body = buildJsonObject {
                put("startAt", start); put("durationMin", duration); put("justMe", justMe); put("policyAck", true); put("kind", "studio")
                put("guests", buildJsonArray { if (!justMe) guests.filter { it.first.isNotBlank() }.forEach { add(buildJsonObject { put("name", it.first); put("email", it.second) }) } })
            }
            scope.launch { try { done = Net.post("/api/studio/book", body, BookReply.serializer()) } catch (e: BackendError) { err = e.message } finally { busy = false } }
        }, Modifier.fillMaxWidth(), enabled = !busy && ack) { Text("Book it") }
    }

    if (showDate) {
        val st = rememberDatePickerState(initialSelectedDateMillis = date.atStartOfDay(java.time.ZoneOffset.UTC).toInstant().toEpochMilli())
        DatePickerDialog({ showDate = false }, confirmButton = { TextButton({ st.selectedDateMillis?.let { date = Instant.ofEpochMilli(it).atZone(java.time.ZoneOffset.UTC).toLocalDate() }; showDate = false }) { Text("OK") } }, dismissButton = { TextButton({ showDate = false }) { Text("Cancel") } }) { DatePicker(st) }
    }
    if (showTime) {
        val st = rememberTimePickerState(time.hour, time.minute, false)
        AlertDialog({ showTime = false }, confirmButton = { TextButton({ time = LocalTime.of(st.hour, if (st.minute < 15) 0 else if (st.minute < 45) 30 else 0); showTime = false }) { Text("OK") } }, dismissButton = { TextButton({ showTime = false }) { Text("Cancel") } }, text = { TimePicker(st) })
    }
}

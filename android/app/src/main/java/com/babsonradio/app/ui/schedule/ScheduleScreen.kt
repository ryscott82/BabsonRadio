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
import com.babsonradio.app.data.AppConfig
import com.babsonradio.app.data.BackendError
import com.babsonradio.app.data.Net
import com.babsonradio.app.data.OkReply
import com.babsonradio.app.data.ScheduleItem
import com.babsonradio.app.data.ScheduleReply
import com.babsonradio.app.data.obj
import kotlinx.coroutines.launch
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
    if (r == null) { Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) { if (error != null) Text(error!!, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(24.dp)) else CircularProgressIndicator() }; return }

    val zone = runCatching { ZoneId.of(r.timezone) }.getOrDefault(ZoneId.of("America/New_York"))
    fun day(it: ScheduleItem) = Instant.ofEpochMilli(it.startAt.toLong()).atZone(zone).toLocalDate()
    val today = LocalDate.now(zone)
    val days = (0 until 28).map { today.plusDays(it.toLong()) }
    val sel = selected ?: today
    val todays = r.items.filter { day(it) == sel }.sortedBy { it.startAt }
    val timeFmt = DateTimeFormatter.ofPattern("h:mm a", Locale.US)

    Column(Modifier.fillMaxSize()) {
        LazyRow(contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            items(days) { d ->
                FilterChip(selected = d == sel, onClick = { selected = d }, label = {
                    Text(if (d == today) "Today" else d.dayOfWeek.getDisplayName(TextStyle.SHORT, Locale.US) + " " + d.dayOfMonth)
                })
            }
        }
        HorizontalDivider()
        if (todays.isEmpty()) Text(config.text.emptySchedule, Modifier.padding(24.dp), color = MaterialTheme.colorScheme.onSurfaceVariant)
        LazyColumn(Modifier.fillMaxSize()) {
            items(todays, key = { it.id + it.startAt }) { it ->
                val start = Instant.ofEpochMilli(it.startAt.toLong()).atZone(zone).format(timeFmt)
                ListItem(
                    headlineContent = { Text(it.title) },
                    supportingContent = { Text(listOfNotNull(it.hosts.takeIf { h -> h.isNotEmpty() }?.joinToString(", "), it.category.takeIf { c -> c.isNotBlank() }).joinToString(" · ")) },
                    overlineContent = { Text(start) },
                    modifier = Modifier.clickable { detail = it },
                )
                HorizontalDivider()
            }
        }
    }

    detail?.let { item ->
        var on by remember(item.id) { mutableStateOf(false) }
        ModalBottomSheet(onDismissRequest = { detail = null }) {
            Column(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(item.title, style = MaterialTheme.typography.titleLarge)
                val t = Instant.ofEpochMilli(item.startAt.toLong()).atZone(zone)
                Text(t.format(DateTimeFormatter.ofPattern("EEEE, MMM d · h:mm a", Locale.US)), color = MaterialTheme.colorScheme.onSurfaceVariant)
                if (item.hosts.isNotEmpty()) Text("With " + item.hosts.joinToString(", "))
                if (item.description.isNotBlank()) Text(item.description)
                if (signedIn && config.features.reminders && item.reminderKey.isNotBlank()) Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("Remind me 5 minutes before")
                    Switch(on, { v -> on = v; scope.launch { runCatching { Net.post("/api/reminders", obj("key" to item.reminderKey, "on" to v), OkReply.serializer()) }.onFailure { on = !v } } })
                }
                TextButton({ detail = null }, Modifier.padding(bottom = 16.dp)) { Text("Close") }
            }
        }
    }
}

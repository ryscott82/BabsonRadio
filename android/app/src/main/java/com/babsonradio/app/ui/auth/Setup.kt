package com.babsonradio.app.ui.auth

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Checkbox
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.babsonradio.app.R
import com.babsonradio.app.data.AuthRepo
import com.babsonradio.app.data.BackendError
import com.babsonradio.app.data.Me
import com.babsonradio.app.data.Net
import com.babsonradio.app.data.SetupReply
import com.babsonradio.app.data.obj
import com.babsonradio.app.ui.HeadFont
import com.babsonradio.app.ui.OutlinedTextField
import com.babsonradio.app.ui.room.Ink
import com.babsonradio.app.ui.room.tex
import kotlinx.coroutines.launch
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.Locale

/*
 * A7 progressive setup (lib/setup.ts on the server): one prompt per visit, never a wall of forms. The "Complete Sign Up" banner sits on
 * top of Live (brushed light metal strip) until the open steps are done; Continue opens a paper bottom sheet for the server's `next`
 * step. "Skip for now" rests a step for 2 days (3 skips and it stops asking). Email verification has its own banner, so it isn't here.
 * Ryan, Dec 15: no age-range or guardian step; birthday with an optional "I'm 18 or older" tick.
 */

private val SHEET_STEPS = setOf("name", "birthday", "gradYear", "phone", "host")

/** Steps the banner counts: open steps this app can ask about. */
fun openSetupSteps(me: Me?): Int = me?.setup?.steps?.count { !it.done && it.id in SHEET_STEPS } ?: 0

@Composable
fun setupBannerShows(me: Me?) = openSetupSteps(me) != 0 && me?.setup?.next in SHEET_STEPS

@Composable
fun SetupBanner(me: Me?, onContinue: () -> Unit) {
    val left = openSetupSteps(me)
    if (!setupBannerShows(me)) return
    com.babsonradio.app.ui.room.WalnutCrown(com.babsonradio.app.ui.LocalDark.current)   // dark wood behind the status bar icons
    Row(Modifier.fillMaxWidth().background(Color(0xFFDADCDF)).background(tex(R.drawable.hw_steel))
        .padding(start = 16.dp, end = 12.dp, top = 8.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text("Complete Sign Up", fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 16.sp, color = Ink)
            Text(if (left == 1) "1 quick question left" else "$left quick questions left", fontSize = 13.sp, color = Color(0xFF45403A))
        }
        GreenKey("Continue", Modifier.width(118.dp), big = false) { onContinue() }
    }
}

@OptIn(ExperimentalMaterial3Api::class, androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
fun SetupSheet(me: Me, onDismiss: () -> Unit) {
    val step = me.setup?.next ?: return
    val scope = rememberCoroutineScope()
    var err by remember(step) { mutableStateOf<String?>(null) }
    var busy by remember(step) { mutableStateOf(false) }
    val state = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    fun save(value: kotlinx.serialization.json.JsonObject) {
        busy = true; err = null
        scope.launch {
            try {
                Net.post("/api/me/setup", buildJsonObject { put("step", step); put("value", value) }, SetupReply.serializer())
                AuthRepo.refreshMe(); onDismiss()
            } catch (e: BackendError) {
                // BR-AGE-001 (under 13): shown in place, nothing saved, never signs out.
                err = e.text
            } finally { busy = false }
        }
    }
    fun skip() { scope.launch { runCatching { Net.post("/api/me/setup/skip", obj("step" to step), SetupReply.serializer()) }; AuthRepo.refreshMe(); onDismiss() } }

    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = state, containerColor = Color(0xFFF6F2E6), contentColor = Ink) {
        Column(Modifier.fillMaxWidth().background(tex(R.drawable.paper, tileW = 300.dp)).padding(horizontal = 20.dp).padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)) {
            when (step) {
                "birthday" -> {
                    var date by remember { mutableStateOf<LocalDate?>(null) }
                    var over18 by remember { mutableStateOf(false) }
                    var pick by remember { mutableStateOf(false) }
                    Title("When's your birthday?", "We'll play something for you on the day.")
                    Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(6.dp)).background(Color.White.copy(.5f)).clickable { pick = true }.padding(14.dp)) {
                        Column {
                            Text("Birthday", fontSize = 12.sp, color = Color(0xFF45403A))
                            Text(date?.format(DateTimeFormatter.ofPattern("MMMM d, yyyy", Locale.US)) ?: "Pick a date", fontSize = 17.sp, color = Ink)
                        }
                    }
                    Row(Modifier.clickable { over18 = !over18 }, verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(over18, { over18 = it }); Text("I'm 18 or older (optional)", fontSize = 15.sp, color = Ink)
                    }
                    err?.let { Text(it, color = Color(0xFFA3241A), fontSize = 14.sp) }
                    GreenKey("Finish", Modifier.fillMaxWidth(), enabled = date != null && !busy, busy = busy) {
                        val d = date!!
                        save(buildJsonObject { put("year", d.year); put("month", d.monthValue); put("day", d.dayOfMonth); if (over18) put("over18", true) })
                    }
                    if (pick) {
                        val st = rememberDatePickerState(initialSelectedDateMillis = (date ?: LocalDate.now().minusYears(19)).atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli())
                        DatePickerDialog({ pick = false }, confirmButton = { TextButton({ st.selectedDateMillis?.let { date = Instant.ofEpochMilli(it).atZone(ZoneOffset.UTC).toLocalDate() }; pick = false }) { Text("OK") } },
                            dismissButton = { TextButton({ pick = false }) { Text("Cancel") } }) { DatePicker(st) }
                    }
                }
                "gradYear" -> {
                    val base = LocalDate.now().let { if (it.monthValue >= 7) it.year + 1 else it.year }
                    var year by remember { mutableStateOf(me.setup?.gradGuess ?: "") }
                    Title("About you", "Helps us suggest shows you'll like.")
                    Text("Class year", fontSize = 14.sp, color = Color(0xFF45403A))
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        ((base - 1..base + 3).map { it.toString() } + "alumni").forEach { y -> Chip(if (y == "alumni") "Grad" else y, y == year) { year = y } }
                    }
                    err?.let { Text(it, color = Color(0xFFA3241A), fontSize = 14.sp) }
                    GreenKey("Next", Modifier.fillMaxWidth(), enabled = year.isNotBlank() && !busy, busy = busy) { save(buildJsonObject { put("gradYear", year) }) }
                }
                "phone" -> {
                    var phone by remember { mutableStateOf("") }
                    Title("Your phone number", "Friends who have it can find you. It's never shown.")
                    OutlinedTextField(phone, { phone = it.filter { c -> c.isDigit() || c in "+-() " }.take(20) }, Modifier.fillMaxWidth(), label = { Text("Phone") },
                        singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone))
                    err?.let { Text(it, color = Color(0xFFA3241A), fontSize = 14.sp) }
                    GreenKey("Save", Modifier.fillMaxWidth(), enabled = phone.count { it.isDigit() } >= 10 && !busy, busy = busy) { save(buildJsonObject { put("phone", phone) }) }
                }
                "name" -> {
                    var first by remember { mutableStateOf(me.firstName) }; var last by remember { mutableStateOf(me.lastName) }
                    Title("What's your name?", "Friends see your first name.")
                    OutlinedTextField(first, { first = it }, Modifier.fillMaxWidth(), label = { Text("First name") }, singleLine = true)
                    OutlinedTextField(last, { last = it }, Modifier.fillMaxWidth(), label = { Text("Last name") }, singleLine = true)
                    err?.let { Text(it, color = Color(0xFFA3241A), fontSize = 14.sp) }
                    GreenKey("Save", Modifier.fillMaxWidth(), enabled = first.isNotBlank() && !busy, busy = busy) { save(buildJsonObject { put("firstName", first.trim()); put("lastName", last.trim()) }) }
                }
                "host" -> {
                    Title("Want to host a show?", "Book a slot in Studio whenever you're ready.")
                    GreenKey("Got it", Modifier.fillMaxWidth(), busy = busy) { save(buildJsonObject { }) }
                }
            }
            if (step != "name") Text("Skip for now", Modifier.fillMaxWidth().clickable { skip() }.padding(vertical = 6.dp), textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                textDecoration = TextDecoration.Underline, fontSize = 15.sp, color = Color(0xFF0B6B47))
        }
    }
}

@Composable
private fun Title(t: String, sub: String) = Column {
    Text(t, fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 24.sp, color = Ink)
    Text(sub, fontSize = 14.sp, color = Color(0xFF45403A))
}

@Composable
private fun Chip(t: String, on: Boolean, onClick: () -> Unit) = Text(t,
    Modifier.clip(RoundedCornerShape(16.dp)).background(if (on) Color(0xFF0B6B47) else Color.White.copy(.6f)).semantics { selected = on }.clickable { onClick() }
        .padding(horizontal = 14.dp, vertical = 7.dp), color = if (on) Color.White else Ink, fontWeight = FontWeight.SemiBold, fontSize = 14.sp)

/** A8: "Add your school email" for a guest who is a student. Sends the confirmation link; they sign in with the school email after. */
@OptIn(ExperimentalMaterial3Api::class, androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
fun SchoolEmailSheet(me: Me?, onDismiss: () -> Unit) {
    var email by remember { mutableStateOf("") }
    var first by remember { mutableStateOf(me?.firstName ?: "") }; var last by remember { mutableStateOf(me?.lastName ?: "") }
    var year by remember { mutableStateOf("") }; var pw by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }; var err by remember { mutableStateOf<String?>(null) }; var sent by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    val base = LocalDate.now().let { if (it.monthValue >= 7) it.year + 1 else it.year }
    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = Color(0xFFF6F2E6), contentColor = Ink) {
        Column(Modifier.fillMaxWidth().background(tex(R.drawable.paper, tileW = 300.dp)).padding(horizontal = 20.dp).padding(bottom = 28.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            if (sent != null) {
                Title("Check your school email", "We sent a link to $sent. Tap it, then sign in here with your school email.")
                GreenKey("Done", Modifier.fillMaxWidth()) { onDismiss() }
                return@Column
            }
            Title("Add your school email", "Babson, Olin and Wellesley students get the Library and the studio.")
            OutlinedTextField(email, { email = it.trim() }, Modifier.fillMaxWidth(), label = { Text("School email or Babson username") }, singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email), supportingText = { if (email.isNotBlank()) Text("Sends to " + AuthRepo.fullEmail(email)) })
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(first, { first = it }, Modifier.weight(1f), label = { Text("First name") }, singleLine = true)
                OutlinedTextField(last, { last = it }, Modifier.weight(1f), label = { Text("Last name") }, singleLine = true)
            }
            Text("Class year", fontSize = 14.sp, color = Color(0xFF45403A))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                ((base - 1..base + 3).map { it.toString() } + "staff").forEach { y -> Chip(y.replaceFirstChar { it.uppercase() }, y == year) { year = y } }
            }
            OutlinedTextField(pw, { pw = it }, Modifier.fillMaxWidth(), label = { Text("Your password") }, singleLine = true, visualTransformation = PasswordVisualTransformation())
            err?.let { Text(it, color = Color(0xFFA3241A), fontSize = 14.sp) }
            GreenKey("Send the link", Modifier.fillMaxWidth(), enabled = !busy && email.isNotBlank() && first.isNotBlank() && last.isNotBlank() && year.isNotBlank() && pw.isNotEmpty(), busy = busy) {
                busy = true; err = null
                scope.launch {
                    try { AuthRepo.addSchoolEmail(email, pw, first, last, year); sent = AuthRepo.fullEmail(email) }
                    catch (e: BackendError) { err = e.text } finally { busy = false }
                }
            }
            Spacer(Modifier.height(4.dp))
        }
    }
}

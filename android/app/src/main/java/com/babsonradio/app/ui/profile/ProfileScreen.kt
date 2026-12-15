package com.babsonradio.app.ui.profile

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import com.babsonradio.app.ui.OutlinedTextField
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
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.stateDescription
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
import com.google.firebase.messaging.FirebaseMessaging
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

/** Profile and settings (F1 to F10): a plain settings language on the platform's own list and switches, no hardware parts. */
@Composable
fun ProfileScreen(config: AppConfig, me: Me?, signedIn: Boolean, onSignIn: () -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    fun open(url: String) = runCatching { ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }

    if (!signedIn) {
        Column(Modifier.fillMaxSize().padding(32.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = androidx.compose.ui.Alignment.CenterHorizontally) {
            Text("Sign in to see your profile", style = MaterialTheme.typography.titleLarge)
            Button(onSignIn, Modifier.padding(top = 16.dp)) { Text("Sign in") }
            TextButton({ open(config.links.privacy) }) { Text("Privacy policy") }
        }
        return
    }

    var invisible by remember(me?.invisible) { mutableStateOf(me?.invisible == true) }
    var push by remember { mutableStateOf(PushPrefs()) }
    var friends by remember { mutableStateOf<List<String>?>(null) }
    var explain by remember { mutableStateOf(false) }
    var signOut by remember { mutableStateOf(false) }
    var delete by remember { mutableStateOf(false) }
    var msg by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(Unit) {
        val token = runCatching { FirebaseMessaging.getInstance().token.await() }.getOrNull()
        if (token != null) runCatching { Net.get("/api/me/push?token=" + Uri.encode(token), PushPrefs.serializer()) }.onSuccess { push = it }
    }

    val notifLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { PushRegistrar.registerCurrent() }
    val contactsLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) scope.launch { friends = runCatching { ContactSync.sync(ctx) }.getOrElse { msg = (it as? BackendError)?.message ?: "Couldn't check contacts."; emptyList() } }
        else msg = "Contacts access is off. You can turn it on in Android settings."
    }

    fun setPush(birthday: Boolean? = null, announcements: Boolean? = null) {
        val token = runCatching { FirebaseMessaging.getInstance().token }.getOrNull() ?: return
        token.addOnSuccessListener { t ->
            scope.launch {
                runCatching { Net.post("/api/me/push", obj("token" to t, "birthday" to birthday, "announcements" to announcements), PushPrefs.serializer()) }.onSuccess { push = it }
            }
        }
        if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) notifLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
    }

    val dark = com.babsonradio.app.ui.LocalDark.current
    com.babsonradio.app.ui.room.ColumnFrame(dark, Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
      com.babsonradio.app.ui.room.Bay(dark) {
       com.babsonradio.app.ui.room.PaperCard(dark) {
        Text(listOf(me?.firstName, me?.lastName).filter { !it.isNullOrBlank() }.joinToString(" ").ifBlank { "Your profile" }, Modifier.padding(16.dp), style = MaterialTheme.typography.headlineMedium)
        me?.email?.takeIf { it.isNotBlank() }?.let { Text(it, Modifier.padding(horizontal = 16.dp), color = MaterialTheme.colorScheme.onSurfaceVariant) }
        msg?.let { Text(it, Modifier.padding(16.dp), color = MaterialTheme.colorScheme.primary) }

        Section("Privacy")
        if (config.features.invisibleMode) PaperListItem(headlineContent = { Text("Invisible mode") }, supportingContent = { Text("Hide that you're tuned in.") },
            trailingContent = { MetalSwitch(invisible, { v -> invisible = v; scope.launch { runCatching { Net.post("/api/me", obj("invisible" to v), OkReply.serializer()) }.onFailure { invisible = !v } } }) })

        if (config.features.albumHue) {
            val hue by com.babsonradio.app.data.Prefs.albumHue.collectAsStateWithLifecycle()
            Section("Appearance")
            PaperListItem(headlineContent = { Text("Album colors") }, supportingContent = { Text("Tint the Live room with the cover's color.") },
                trailingContent = { MetalSwitch(hue, { com.babsonradio.app.data.Prefs.setAlbumHue(it) }) })
        }

        Section("Notifications")
        PaperListItem(headlineContent = { Text("Station announcements") }, trailingContent = { MetalSwitch(push.announcements, { setPush(announcements = it) }) })
        PaperListItem(headlineContent = { Text("Birthday message") }, trailingContent = { MetalSwitch(push.birthday, { setPush(birthday = it) }) })

        if (config.features.contactSuggestions && me?.isStudent == true) {
            Section("Friends")
            PaperListItem(headlineContent = { Text("Find friends from your contacts") }, supportingContent = { Text("See who in your contacts is on Babson Radio.") }, modifier = Modifier.clickable { explain = true })
            friends?.let { f ->
                if (f.isEmpty()) Text("No matches yet.", Modifier.padding(horizontal = 16.dp), color = MaterialTheme.colorScheme.onSurfaceVariant)
                f.forEach { PaperListItem(headlineContent = { Text(it) }) }
            }
        }

        Section("About")
        PaperListItem(headlineContent = { Text("Contact William") }, modifier = Modifier.clickable { open("mailto:${config.text.supportEmail}") })
        PaperListItem(headlineContent = { Text("Support and bug reports") }, modifier = Modifier.clickable { open(config.links.support) })
        PaperListItem(headlineContent = { Text("Privacy policy") }, modifier = Modifier.clickable { open(config.links.privacy) })
        PaperListItem(headlineContent = { Text("Terms of use") }, modifier = Modifier.clickable { open(config.links.terms) })
        PaperListItem(headlineContent = { Text("Version") }, trailingContent = { Text(BuildConfig.VERSION_NAME) })
        HorizontalDivider()
        PaperListItem(headlineContent = { Text("Sign out") }, modifier = Modifier.clickable { signOut = true })
        PaperListItem(headlineContent = { Text("Download my data") }, supportingContent = { Text("We email you a link. It works for 30 days.") },
            modifier = Modifier.clickable { scope.launch { msg = try { Net.post("/api/me/export", obj(), OkReply.serializer()); "We emailed a link to ${me?.email ?: "your account email"}. It works for 30 days." } catch (e: BackendError) { when (e.status) { 404 -> "Data download isn't switched on yet."; 401 -> "Sign in again, then try once more."; 429 -> "You already asked today. Try again tomorrow."; else -> e.message } } } })
        PaperListItem(headlineContent = { Text("Delete account", color = MaterialTheme.colorScheme.error) }, modifier = Modifier.clickable { delete = true })
       }
      }

    }

    if (explain) AlertDialog(
        onDismissRequest = { explain = false }, title = { Text("Find friends") },
        text = { Text("Babson Radio can check which of your contacts are members. It never uploads names. Phone numbers and emails are scrambled on your phone first, and campus office lines are skipped. Nothing is sent or invited without your tap. Turn on Invisible mode to opt out any time.") },
        confirmButton = { TextButton({ explain = false; contactsLauncher.launch(Manifest.permission.READ_CONTACTS) }) { Text("Continue") } },
        dismissButton = { TextButton({ explain = false }) { Text("Not now") } },
    )
    if (signOut) AlertDialog(onDismissRequest = { signOut = false }, title = { Text("Sign out?") },
        confirmButton = { TextButton({ signOut = false; AuthRepo.signOut() }) { Text("Sign out") } }, dismissButton = { TextButton({ signOut = false }) { Text("Cancel") } })
    if (delete) DeleteDialog(onDismiss = { delete = false })
}

@Composable
private fun Section(title: String) {
    HorizontalDivider(Modifier.padding(top = 8.dp))
    Text(title, Modifier.padding(start = 16.dp, top = 12.dp, bottom = 4.dp), style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.primary)
}

/** F9: password re-entry, then the server removes the account's data. */
@Composable
private fun DeleteDialog(onDismiss: () -> Unit) {
    var pw by remember { mutableStateOf("") }; var err by remember { mutableStateOf<String?>(null) }; var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    AlertDialog(onDismissRequest = onDismiss, title = { Text("Delete your account?") },
        text = { Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("This permanently removes your account and data. Enter your password to confirm.")
            OutlinedTextField(pw, { pw = it }, Modifier.fillMaxWidth(), label = { Text("Password") }, singleLine = true, visualTransformation = PasswordVisualTransformation())
            err?.let { Text(it, color = MaterialTheme.colorScheme.error) }
        } },
        confirmButton = { TextButton({ busy = true; scope.launch { try { AuthRepo.deleteAccount(pw); onDismiss() } catch (e: BackendError) { err = e.message } finally { busy = false } } }, enabled = pw.isNotEmpty() && !busy) { Text("Delete account", color = MaterialTheme.colorScheme.error) } },
        dismissButton = { TextButton(onDismiss) { Text("Cancel") } })
}

/** F: Profile rows on paper (Babson Radio styling, not the phone's Settings look). */
@Composable
private fun PaperListItem(headlineContent: @Composable () -> Unit, modifier: Modifier = Modifier, supportingContent: (@Composable () -> Unit)? = null, trailingContent: (@Composable () -> Unit)? = null) =
    androidx.compose.material3.ListItem(headlineContent = headlineContent, modifier = modifier, supportingContent = supportingContent, trailingContent = trailingContent,
        colors = androidx.compose.material3.ListItemDefaults.colors(containerColor = androidx.compose.ui.graphics.Color.Transparent))

/** The room's metal-knob switch: a recessed track (green when on) with a brushed-steel knob. */
@Composable
private fun MetalSwitch(checked: Boolean, onCheckedChange: (Boolean) -> Unit) {
    val x by androidx.compose.animation.core.animateDpAsState(if (checked) 22.dp else 2.dp, label = "knob")
    androidx.compose.foundation.layout.Box(Modifier.size(52.dp, 30.dp)
        .semantics { role = androidx.compose.ui.semantics.Role.Switch; stateDescription = if (checked) "On" else "Off" }
        .clickable { onCheckedChange(!checked) }
        .clip(androidx.compose.foundation.shape.RoundedCornerShape(15.dp))
        .background(if (checked) androidx.compose.ui.graphics.Color(0xFF0B6B47) else androidx.compose.ui.graphics.Color(0xFF6B6F74))
        .drawWithContent { drawContent(); drawRect(androidx.compose.ui.graphics.Brush.verticalGradient(listOf(androidx.compose.ui.graphics.Color.Black.copy(.45f), androidx.compose.ui.graphics.Color.Transparent), 0f, 6.dp.toPx())) }) {
        androidx.compose.foundation.layout.Box(Modifier.offset(x = x, y = 2.dp).size(26.dp).shadow(3.dp, androidx.compose.foundation.shape.CircleShape)
            .background(androidx.compose.ui.graphics.Brush.radialGradient(listOf(androidx.compose.ui.graphics.Color(0xFFF4F5F6), androidx.compose.ui.graphics.Color(0xFF8D9094))), androidx.compose.foundation.shape.CircleShape))
    }
}

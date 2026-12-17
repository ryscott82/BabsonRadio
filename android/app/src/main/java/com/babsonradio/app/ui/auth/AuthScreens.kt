package com.babsonradio.app.ui.auth

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import com.babsonradio.app.ui.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.autofill.ContentType
import androidx.compose.ui.semantics.contentType
import androidx.compose.ui.semantics.semantics
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.shadow
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import com.babsonradio.app.data.AuthRepo
import com.babsonradio.app.data.BackendError
import com.babsonradio.app.ui.HwDesk
import com.babsonradio.app.ui.HwPanel
import com.babsonradio.app.ui.Tok
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private enum class Page { Welcome, SignIn, SignUp, Forgot }

/** A2 to A6: Welcome sits over the real Live room, dimmed; sign-in pages are paper cards in a green bay under a native top bar. */
@OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)
@Composable
fun AuthFlow(config: com.babsonradio.app.data.AppConfig, startOnSignIn: Boolean = false) {
    var page by remember { mutableStateOf(if (startOnSignIn) Page.SignIn else Page.Welcome) }
    val dark = com.babsonradio.app.ui.LocalDark.current
    androidx.activity.compose.BackHandler(page != Page.Welcome) { page = if (page == Page.Forgot) Page.SignIn else Page.Welcome }
    if (page == Page.Welcome) {
        Box(Modifier.fillMaxSize()) {
            com.babsonradio.app.ui.live.LiveScreen(config, signedIn = false)
            Box(Modifier.fillMaxSize().background(androidx.compose.ui.graphics.Color.Black.copy(.45f)).clickable(enabled = true, onClick = {}))
            Box(Modifier.align(Alignment.BottomCenter).fillMaxWidth().windowInsetsPadding(androidx.compose.foundation.layout.WindowInsets.navigationBars).padding(16.dp)) {
                com.babsonradio.app.ui.room.PaperCard(dark, Modifier.padding(top = 56.dp)) {
                    Spacer(Modifier.height(36.dp))
                    Text("Welcome to Babson Radio", Modifier.fillMaxWidth(), fontFamily = com.babsonradio.app.ui.HeadFont, fontWeight = FontWeight.Bold, fontSize = 30.sp, textAlign = TextAlign.Center, color = ink(dark))
                    Text("Babson DJs, podcasts, interviews and new music, live.", Modifier.fillMaxWidth().padding(top = 6.dp, bottom = 16.dp), fontSize = 16.sp, textAlign = TextAlign.Center, color = ink(dark).copy(.75f))
                    Welcome({ page = Page.SignIn }, { page = Page.SignUp })
                    if (config.auth.social && config.auth.googleClientId.isNotBlank()) GoogleKey(config.auth.googleClientId)
                }
                androidx.compose.foundation.Image(androidx.compose.ui.res.painterResource(com.babsonradio.app.R.drawable.beaver), null, Modifier.align(Alignment.TopCenter).size(104.dp))
            }
        }
        return
    }
    val title = when (page) { Page.SignIn -> "Sign in"; Page.SignUp -> "Create account"; else -> "Forgot password" }
    androidx.compose.material3.Scaffold(containerColor = androidx.compose.ui.graphics.Color(0xFF1F4A34), topBar = {
        androidx.compose.material3.TopAppBar(title = { Text(title, fontFamily = com.babsonradio.app.ui.HeadFont, fontWeight = FontWeight.Bold) },
            navigationIcon = { androidx.compose.material3.IconButton({ page = if (page == Page.Forgot) Page.SignIn else Page.Welcome }) { Icon(androidx.compose.material.icons.Icons.AutoMirrored.Filled.ArrowBack, "Back") } })
    }) { pad ->
        com.babsonradio.app.ui.room.ColumnFrame(dark, Modifier.fillMaxSize().padding(pad).verticalScroll(rememberScrollState()), rails = false) {
            com.babsonradio.app.ui.room.Bay(dark, Modifier.heightIn(min = 640.dp)) {
                com.babsonradio.app.ui.room.PaperCard(dark) {
                    when (page) {
                        Page.SignIn -> SignIn({ page = Page.Forgot }, { page = Page.SignUp }, { page = Page.Welcome })
                        Page.SignUp -> SignUp({ page = Page.SignIn })
                        else -> Forgot { page = Page.SignIn }
                    }
                }
            }
        }
    }
}

private fun ink(dark: Boolean) = if (dark) com.babsonradio.app.ui.room.InkNight else com.babsonradio.app.ui.room.Ink

/** The site's green key (#0A5F41 gradient, white label) and the light steel secondary key. */
@Composable
fun GreenKey(text: String, modifier: Modifier = Modifier, enabled: Boolean = true, big: Boolean = true, busy: Boolean = false, onClick: () -> Unit) {
    Box(modifier.fillMaxWidth().height(if (big) 56.dp else 46.dp).shadow(if (enabled) 4.dp else 0.dp, RoundedCornerShape(8.dp)).clip(RoundedCornerShape(8.dp))
        .background(androidx.compose.ui.graphics.Brush.verticalGradient(listOf(androidx.compose.ui.graphics.Color(0xFF15835A), androidx.compose.ui.graphics.Color(0xFF0A5F41))))
        .clickable(enabled = enabled && !busy, onClick = onClick), contentAlignment = Alignment.Center) {
        if (busy) CircularProgressIndicator(Modifier.size(22.dp), color = androidx.compose.ui.graphics.Color.White, strokeWidth = 2.dp)
        else Text(text, fontFamily = com.babsonradio.app.ui.HeadFont, fontWeight = FontWeight.Bold, fontSize = if (big) 20.sp else 17.sp, color = androidx.compose.ui.graphics.Color.White.copy(if (enabled) 1f else .55f))
    }
}

/** RoomSteelKeyStyle (room-native-spec change log): steel #E6E8EA to #A2A7AC, a #3B3E42 drop under it, 46 tall, radius 8. Same in both themes. */
@Composable
fun SteelKey(text: String, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val r = RoundedCornerShape(8.dp)
    Box(modifier.fillMaxWidth().padding(bottom = 3.dp).height(46.dp)
        .drawBehind { drawRoundRect(androidx.compose.ui.graphics.Color(0xFF3B3E42), androidx.compose.ui.geometry.Offset(0f, 3.dp.toPx()), size, androidx.compose.ui.geometry.CornerRadius(8.dp.toPx())) }
        .shadow(2.dp, r).clip(r)
        .background(androidx.compose.ui.graphics.Brush.verticalGradient(listOf(androidx.compose.ui.graphics.Color(0xFFE6E8EA), androidx.compose.ui.graphics.Color(0xFFA2A7AC))))
        .clickable(role = androidx.compose.ui.semantics.Role.Button, onClick = onClick), contentAlignment = Alignment.Center) {
        Text(text, fontFamily = com.babsonradio.app.ui.HeadFont, fontWeight = FontWeight.Bold, fontSize = 17.sp, color = androidx.compose.ui.graphics.Color(0xFF1B1914))
    }
}

@Composable
private fun Welcome(onSignIn: () -> Unit, onCreate: () -> Unit) {
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(10.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        GreenKey("Create account", onClick = onCreate)
        SteelKey("Sign in", onClick = onSignIn)
        TextButton({ AuthRepo.guestMode.value = true }) { Text("Just listen for now", textDecoration = androidx.compose.ui.text.style.TextDecoration.Underline) }
    }
}

@Composable
private fun ErrorLine(msg: String?) { if (msg != null) Text(msg, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyMedium) }

@Composable
private fun UserField(value: String, onChange: (String) -> Unit) = OutlinedTextField(
    value, onChange, Modifier.fillMaxWidth().semantics { contentType = ContentType.Username + ContentType.EmailAddress },
    label = { Text("Email or Babson username") }, placeholder = { Text("you@school.edu or rscott1") }, singleLine = true,
    supportingText = { if (value.isNotBlank() && !value.contains("@")) Text("Signs in as ${AuthRepo.fullEmail(value)}") },
    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
)

@Composable
private fun PasswordField(value: String, label: String, new: Boolean = false, onChange: (String) -> Unit) {
    var show by remember { mutableStateOf(false) }
    OutlinedTextField(value, onChange, Modifier.fillMaxWidth().semantics { contentType = if (new) ContentType.NewPassword else ContentType.Password },
        label = { Text(label) }, singleLine = true,
        visualTransformation = if (show) VisualTransformation.None else PasswordVisualTransformation(),
        trailingIcon = { IconButton({ show = !show }) { Icon(if (show) Icons.Filled.VisibilityOff else Icons.Filled.Visibility, if (show) "Hide password" else "Show password") } },
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password))
}

@Composable
private fun SignIn(onForgot: () -> Unit, onCreate: () -> Unit, onBack: () -> Unit) {
    var user by remember { mutableStateOf("") }; var pw by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }; var err by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        UserField(user) { user = it }
        PasswordField(pw, "Password") { pw = it }
        ErrorLine(err)
        GreenKey("Sign in", enabled = user.isNotBlank() && pw.isNotEmpty(), big = false, busy = busy) {
            busy = true; err = null
            scope.launch { try { AuthRepo.signIn(user, pw) } catch (e: BackendError) { err = e.message } finally { busy = false } }
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            TextButton(onForgot) { Text("Forgot password?") }
            TextButton(onCreate) { Text("New here? Create an account") }
        }
        Text("Babson students can type just their username.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
private fun SignUp(onHaveAccount: () -> Unit) {
    var first by remember { mutableStateOf("") }; var last by remember { mutableStateOf("") }
    var user by remember { mutableStateOf("") }; var pw by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }; var err by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    val ready = first.isNotBlank() && last.isNotBlank() && user.isNotBlank() && pw.length >= 8
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        OutlinedTextField(first, { first = it }, Modifier.fillMaxWidth(), label = { Text("First name") }, singleLine = true)
        OutlinedTextField(last, { last = it }, Modifier.fillMaxWidth(), label = { Text("Last name") }, singleLine = true)
        UserField(user) { user = it }
        PasswordField(pw, "Password (8 or more characters)", new = true) { pw = it }
        Text("By creating an account you agree to the Terms of Use and Privacy Policy at babsonradio.com. Any email works. A Babson, Olin or Wellesley email unlocks the studio.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        ErrorLine(err)
        GreenKey("Create account", enabled = ready, busy = busy) {
            busy = true; err = null
            scope.launch { try { AuthRepo.signUp(first, last, user, pw) } catch (e: BackendError) { err = e.message } finally { busy = false } }
        }
        TextButton(onHaveAccount, Modifier.fillMaxWidth()) { Text("I already have an account") }
    }
}

@Composable
private fun Forgot(onDone: () -> Unit) {
    var user by remember { mutableStateOf("") }; var sent by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }; var err by remember { mutableStateOf<String?>(null) }
    var cooldown by remember { mutableStateOf(0) }
    val scope = rememberCoroutineScope()
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        UserField(user) { user = it }
        if (sent) Text("If that account exists, a reset link is on its way. Check your inbox and spam.", color = Tok.greenDark)
        ErrorLine(err)
        Button({
            busy = true; err = null
            scope.launch {
                try { AuthRepo.sendReset(user); sent = true; cooldown = 180; while (cooldown > 0) { delay(1000); cooldown-- } }   // one email per 3 minutes, like iOS and the site
                catch (e: BackendError) { err = e.message } finally { busy = false }
            }
        }, Modifier.fillMaxWidth().height(52.dp), enabled = !busy && user.isNotBlank() && cooldown == 0) { Text(if (cooldown > 0) "Try again in ${cooldown}s" else "Send reset link") }
        TextButton(onDone, Modifier.fillMaxWidth()) { Text("Back to sign in") }
    }
}

/** A5 Verify your email: waiting, resend, check. Members have a 7-day grace on the server, so "Later" lets them in. */
@Composable
fun VerifyScreen(email: String, onLater: () -> Unit) {
    var msg by remember { mutableStateOf<String?>(null) }; var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    HwDesk {
        Column(Modifier.fillMaxSize().padding(24.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
            HwPanel(Modifier.fillMaxWidth()) {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text("Verify your email", style = MaterialTheme.typography.titleLarge, color = Tok.textDark)
                    Text("We sent a link to $email. Open it, then come back and tap the button.", color = MaterialTheme.colorScheme.onSurfaceVariant)
                    msg?.let { Text(it, color = Tok.greenDark) }
                    Button({ busy = true; scope.launch { msg = if (AuthRepo.checkVerified()) "Verified." else "Not verified yet. Open the link in the email first."; busy = false } }, Modifier.fillMaxWidth().height(52.dp), enabled = !busy) { Text("I verified it") }
                    OutlinedButton({ scope.launch { msg = try { AuthRepo.resendVerification(); "Sent again." } catch (e: BackendError) { e.message } } }, Modifier.fillMaxWidth().height(52.dp)) { Text("Resend email") }
                    TextButton(onLater, Modifier.fillMaxWidth()) { Text("Later") }
                    TextButton({ AuthRepo.signOut() }, Modifier.fillMaxWidth()) { Text("Wrong email? Sign out") }
                }
            }
        }
    }
}


/** "Continue with Google" (sign-in plan: behind auth.social, off by default). Google's own mark rules: white key, dark label. */
@Composable
fun GoogleKey(clientId: String) {
    val act = androidx.compose.ui.platform.LocalContext.current as? android.app.Activity ?: return
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    var err by androidx.compose.runtime.remember { androidx.compose.runtime.mutableStateOf<String?>(null) }
    Column(Modifier.fillMaxWidth().padding(top = 10.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Box(Modifier.fillMaxWidth().height(46.dp).shadow(2.dp, RoundedCornerShape(8.dp)).clip(RoundedCornerShape(8.dp))
            .background(androidx.compose.ui.graphics.Color.White)
            .clickable(role = androidx.compose.ui.semantics.Role.Button) { err = null; scope.launch { try { AuthRepo.signInWithGoogle(act, clientId) } catch (e: com.babsonradio.app.data.BackendError) { err = e.text } } },
            contentAlignment = Alignment.Center) {
            Text("Continue with Google", fontWeight = FontWeight.SemiBold, fontSize = 16.sp, color = androidx.compose.ui.graphics.Color(0xFF1F1F1F))
        }
        err?.let { Text(it, Modifier.padding(top = 6.dp), fontSize = 14.sp, color = androidx.compose.ui.graphics.Color(0xFFA3241A)) }
    }
}

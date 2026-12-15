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
import com.babsonradio.app.data.AuthRepo
import com.babsonradio.app.data.BackendError
import com.babsonradio.app.ui.HwDesk
import com.babsonradio.app.ui.HwPanel
import com.babsonradio.app.ui.Tok
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private enum class Page { Welcome, SignIn, SignUp, Forgot }

/** A2 to A6. Plain Material fields on a leather panel: the controls are the platform's, the surroundings are the Radio look. */
@Composable
fun AuthFlow(startOnSignIn: Boolean = false) {
    var page by remember { mutableStateOf(if (startOnSignIn) Page.SignIn else Page.Welcome) }
    HwDesk {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(24.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
            Text("Babson Radio", style = MaterialTheme.typography.headlineLarge, color = Tok.textDark)
            Text("The sound of campus.", style = MaterialTheme.typography.bodyLarge, color = Tok.subDark)
            Spacer(Modifier.height(24.dp))
            HwPanel(Modifier.fillMaxWidth()) {
                when (page) {
                    Page.Welcome -> Welcome({ page = Page.SignIn }, { page = Page.SignUp })
                    Page.SignIn -> SignIn({ page = Page.Forgot }, { page = Page.SignUp }, { page = Page.Welcome })
                    Page.SignUp -> SignUp({ page = Page.SignIn })
                    Page.Forgot -> Forgot { page = Page.SignIn }
                }
            }
        }
    }
}

@Composable
private fun Welcome(onSignIn: () -> Unit, onCreate: () -> Unit) {
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Button(onCreate, Modifier.fillMaxWidth().height(60.dp)) { Text("Create account") }
        OutlinedButton(onSignIn, Modifier.fillMaxWidth().height(44.dp)) { Text("Sign in") }
        TextButton({ AuthRepo.guestMode.value = true }, Modifier.fillMaxWidth()) { Text("Just listen for now") }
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
        Text("Sign in", style = MaterialTheme.typography.titleLarge, color = Tok.textDark)
        UserField(user) { user = it }
        PasswordField(pw, "Password") { pw = it }
        ErrorLine(err)
        Button({
            busy = true; err = null
            scope.launch { try { AuthRepo.signIn(user, pw) } catch (e: BackendError) { err = e.message } finally { busy = false } }
        }, Modifier.fillMaxWidth().height(52.dp), enabled = !busy && user.isNotBlank() && pw.isNotEmpty()) {
            if (busy) CircularProgressIndicator(Modifier.height(20.dp)) else Text("Sign in")
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            TextButton(onForgot) { Text("Forgot password?") }
            TextButton(onCreate) { Text("New here? Create an account") }
        }
        Text("Babson students can type just their username.", style = MaterialTheme.typography.bodySmall, color = Tok.subDark)
        TextButton(onBack, Modifier.fillMaxWidth()) { Text("Back") }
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
        Text("Create account", style = MaterialTheme.typography.titleLarge, color = Tok.textDark)
        OutlinedTextField(first, { first = it }, Modifier.fillMaxWidth(), label = { Text("First name") }, singleLine = true)
        OutlinedTextField(last, { last = it }, Modifier.fillMaxWidth(), label = { Text("Last name") }, singleLine = true)
        UserField(user) { user = it }
        PasswordField(pw, "Password (8 or more characters)", new = true) { pw = it }
        Text("By creating an account you agree to the Terms of Use and Privacy Policy at babsonradio.com. Any email works. A Babson, Olin or Wellesley email unlocks the studio.", style = MaterialTheme.typography.bodySmall, color = Tok.subDark)
        ErrorLine(err)
        Button({
            busy = true; err = null
            scope.launch { try { AuthRepo.signUp(first, last, user, pw) } catch (e: BackendError) { err = e.message } finally { busy = false } }
        }, Modifier.fillMaxWidth().height(52.dp), enabled = !busy && ready) { if (busy) CircularProgressIndicator(Modifier.height(20.dp)) else Text("Create account") }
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
        Text("Forgot password", style = MaterialTheme.typography.titleLarge, color = Tok.textDark)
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
                    Text("We sent a link to $email. Open it, then come back and tap the button.", color = Tok.subDark)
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

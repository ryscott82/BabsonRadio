package com.babsonradio.app.ui.system

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.babsonradio.app.data.AppConfig
import com.babsonradio.app.ui.HwDesk
import com.babsonradio.app.ui.HwPanel
import com.babsonradio.app.ui.Tok

@Composable
private fun Centered(title: String, body: String, action: (@Composable () -> Unit)? = null) = HwDesk {
    Column(Modifier.fillMaxSize().padding(24.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
        HwPanel {
            Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(title, style = MaterialTheme.typography.titleLarge, color = Tok.textDark, textAlign = TextAlign.Center)
                Text(body, color = Tok.subDark, textAlign = TextAlign.Center)
                action?.invoke()
            }
        }
    }
}

/** A12: blocks only when the server's minVersion is above this build. The live stream is never blocked by this screen's cousins. */
@Composable
fun UpdateNeeded(cfg: AppConfig) {
    val ctx = LocalContext.current
    Centered("Update needed", cfg.update.message.ifBlank { "This version of Babson Radio is too old. Update to keep going." }) {
        Button({ runCatching { ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(cfg.update.storeUrl.ifBlank { "https://play.google.com/store/apps/details?id=com.babsonradio.app" }))) } }) { Text("Open Google Play") }
    }
}

@Composable
fun Maintenance(cfg: AppConfig, onRetry: () -> Unit) =
    Centered("Back soon", cfg.maintenance.message.ifBlank { "Babson Radio is being worked on. Check back in a few minutes." }) { Button(onRetry) { Text("Try again") } }

/** A13 */
@Composable
fun Offline(onRetry: () -> Unit) =
    Centered("Can't reach Babson Radio", "Check your connection and try again. (BR-CLI-001)") { Button(onRetry) { Text("Try again") } }

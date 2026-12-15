package com.babsonradio.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import com.babsonradio.app.audio.ListenGuard
import com.babsonradio.app.audio.PlayerConnection
import com.babsonradio.app.data.AuthRepo
import com.babsonradio.app.ui.AppRoot
import com.babsonradio.app.ui.BabsonTheme
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val app = application as BabsonApp
        AuthRepo.start()
        PlayerConnection.connect(this)
        ListenGuard.deviceId = app.deviceId
        // Config: cold start, and again on return to the foreground (ConfigStore itself refuses to fetch more than once per 10 minutes).
        lifecycleScope.launch { repeatOnLifecycle(Lifecycle.State.STARTED) { app.configStore.refresh() } }
        handleLink(intent)
        setContent { BabsonTheme { AppRoot(app) } }
    }

    override fun onNewIntent(intent: android.content.Intent) {
        super.onNewIntent(intent)
        handleLink(intent)
    }

    private fun handleLink(intent: android.content.Intent?) {
        if (intent?.action == com.babsonradio.app.widget.NowPlayingWidget.ACTION_PLAY) PlayerConnection.playSoon()
        if (intent?.data?.path?.startsWith("/booth/door") == true) com.babsonradio.app.data.DoorSignIn.pendingLink.value = true
    }

    override fun onResume() {
        super.onResume()
        ListenGuard.markActive()   // the app coming forward counts as being there
    }

    override fun onUserInteraction() {
        super.onUserInteraction()
        ListenGuard.markActive()
    }
}

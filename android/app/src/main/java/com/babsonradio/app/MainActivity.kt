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
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Status bar icons are always light: every page's top is dark (walnut crown, or Live's green wall, which album and club colors
        // only darken). Android can't pick icon colors from the content, so this is fixed here. Nav bar icons follow the theme.
        enableEdgeToEdge(statusBarStyle = androidx.activity.SystemBarStyle.dark(android.graphics.Color.TRANSPARENT))
        val app = application as BabsonApp
        AuthRepo.start()
        PlayerConnection.connect(this)
        ListenGuard.deviceId = app.deviceId
        // Config: cold start, and again on return to the foreground (ConfigStore itself refuses to fetch more than once per 10 minutes).
        lifecycleScope.launch { repeatOnLifecycle(Lifecycle.State.STARTED) { app.configStore.refresh() } }
        handleLink(intent)
        setContent {
            // The lamp in the room picks day or evening (remembered); club lights force evening for the session.
            val pick by com.babsonradio.app.data.Prefs.theme.collectAsState()
            val sys = androidx.compose.foundation.isSystemInDarkTheme()
            BabsonTheme(dark = com.babsonradio.app.ui.room.Club.on || when (pick) { "day" -> false; "evening" -> true; else -> sys }) { androidx.compose.runtime.CompositionLocalProvider(androidx.compose.foundation.LocalOverscrollFactory provides null) { AppRoot(app) } }   // hard stop at the top and bottom, no stretch (Ryan, Dec 23)
        }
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

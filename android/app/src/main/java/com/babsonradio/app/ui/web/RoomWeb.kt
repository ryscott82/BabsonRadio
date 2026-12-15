package com.babsonradio.app.ui.web

import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.view.HapticFeedbackConstants
import android.webkit.JavascriptInterface
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.babsonradio.app.BuildConfig
import com.babsonradio.app.audio.PlayerConnection
import com.babsonradio.app.data.AuthRepo
import com.babsonradio.app.data.Net
import com.babsonradio.app.data.OkReply
import com.babsonradio.app.data.Session
import com.babsonradio.app.data.obj
import com.babsonradio.app.ui.LocalDark
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlinx.serialization.json.JsonNull

/** What the room page can ask the app to show natively (spec: /mnt/project-files/android/app-web-bridge.md, "open"). */
sealed interface NativeOpen {
    data object SignIn : NativeOpen
    data object Profile : NativeOpen
    data class Tab(val id: String) : NativeOpen
}

@Serializable private data class HandoffReply(val token: String = "")

private val ROOM_TABS = setOf("live", "schedule", "library", "members")
private val json = Json { ignoreUnknownKeys = true }

/**
 * One room tab drawn by the website's own room code (Ryan, Dec 15: the apps must carry all of the site's detail).
 * Playback stays native: the page posts play/pause/volume and the app pushes its state back. If the page can't load or never
 * says "ready" within 10 s, [fallback] (the native screen) shows instead.
 */
@SuppressLint("SetJavaScriptEnabled")
@Composable
fun RoomWeb(tab: String, onOpen: (NativeOpen) -> Unit, fallback: @Composable () -> Unit) {
    val dark = LocalDark.current
    val theme = if (dark) "dark" else "light"
    val widthDp = LocalConfiguration.current.screenWidthDp
    val fontScale = LocalDensity.current.fontScale
    val playing by PlayerConnection.playing.collectAsStateWithLifecycle()
    val loading by PlayerConnection.loading.collectAsStateWithLifecycle()
    val session by AuthRepo.session.collectAsStateWithLifecycle()
    var failed by remember(tab) { mutableStateOf(false) }
    var ready by remember(tab) { mutableStateOf(false) }
    var web by remember { mutableStateOf<WebView?>(null) }
    var volumeDb by remember { mutableStateOf<Double?>(0.0) }
    val scope = rememberCoroutineScope()
    val main = remember { Handler(Looper.getMainLooper()) }

    fun send(detail: JsonObject) {
        val js = "window.dispatchEvent(new CustomEvent('br:native',{detail:$detail}))"
        main.post { web?.evaluateJavascript(js, null) }
    }
    fun pushState() = send(buildJsonObject {
        put("type", "state"); put("playing", playing); put("buffering", loading)
        if (volumeDb == null) put("volumeDb", JsonNull) else put("volumeDb", volumeDb)
        put("theme", theme); put("signedIn", session is Session.SignedIn)
    })
    suspend fun handoff() {
        val token = if (session is Session.SignedIn) runCatching { Net.post("/api/auth/app-handoff", obj(), HandoffReply.serializer()).token }.getOrNull() else null
        send(buildJsonObject { put("type", "handoff"); if (token.isNullOrEmpty()) put("token", JsonNull) else put("token", token) })
    }

    val bridge = remember {
        object {
            @JavascriptInterface fun post(raw: String) {
                val m = runCatching { json.parseToJsonElement(raw) as JsonObject }.getOrNull() ?: return
                val type = m["type"]?.jsonPrimitive?.content ?: return
                main.post {
                    when (type) {
                        "ready" -> { ready = true; pushState() }
                        "play" -> if (!PlayerConnection.playing.value) PlayerConnection.toggle()
                        "pause" -> if (PlayerConnection.playing.value) PlayerConnection.toggle()
                        "volume" -> {
                            val db = m["db"]?.jsonPrimitive?.doubleOrNull
                            volumeDb = db
                            // -12..0 dB is the stream level; the boost above 0 dB is not available natively yet, so it caps at 1.
                            PlayerConnection.setVolume(if (db == null) 0f else Math.pow(10.0, db.coerceAtMost(0.0) / 20.0).toFloat())
                        }
                        "haptic" -> web?.performHapticFeedback(if (m["kind"]?.jsonPrimitive?.content == "click") HapticFeedbackConstants.CLOCK_TICK else HapticFeedbackConstants.KEYBOARD_TAP)
                        "handoff" -> scope.launch { handoff() }
                        "open" -> when (val s = m["screen"]?.jsonPrimitive?.content) {
                            "signin", "signup" -> onOpen(NativeOpen.SignIn)
                            "profile", "settings" -> onOpen(NativeOpen.Profile)
                            "url" -> m["url"]?.jsonPrimitive?.content?.let { openExternal(web, it) }
                            else -> if (s != null && s in ROOM_TABS) onOpen(NativeOpen.Tab(s))
                        }
                    }
                }
            }
            @JavascriptInterface fun platform(): String = "android"
        }
    }

    // Keep the page in step with the player, theme and sign-in.
    LaunchedEffect(playing, loading, theme, ready) { if (ready) pushState() }
    LaunchedEffect(session, ready) { if (ready) handoff() }
    LaunchedEffect(tab) { delay(10_000); if (!ready) failed = true }
    DisposableEffect(Unit) { onDispose { web?.destroy(); web = null } }

    if (failed) { fallback(); return }
    val url = "${BuildConfig.BASE_URL}/app/$tab?platform=android&theme=$theme&v=${BuildConfig.VERSION_CODE}" + if (widthDp >= 800) "&wide=1" else ""
    Box(Modifier.fillMaxSize()) {
        AndroidView(modifier = Modifier.fillMaxSize(), factory = { ctx ->
            WebView(ctx).apply {
                setBackgroundColor(Color.parseColor("#2A1A10"))   // walnut, so there is no white flash before the room draws
                settings.javaScriptEnabled = true
                settings.domStorageEnabled = true
                settings.mediaPlaybackRequiresUserGesture = true   // the page never plays audio itself in app mode
                settings.textZoom = (fontScale * 100).toInt()
                settings.userAgentString = settings.userAgentString + " BabsonRadioApp/android/${BuildConfig.VERSION_NAME}"
                addJavascriptInterface(bridge, "BabsonAppNative")
                webViewClient = object : WebViewClient() {
                    override fun onPageStarted(view: WebView, url: String?, favicon: android.graphics.Bitmap?) {
                        // window.BabsonApp before the page's own scripts (spec: "Detecting the app").
                        view.evaluateJavascript("window.BabsonApp={platform:'android',post:function(s){BabsonAppNative.post(typeof s==='string'?s:JSON.stringify(s))}};", null)
                    }
                    override fun shouldOverrideUrlLoading(view: WebView, req: WebResourceRequest): Boolean {
                        val u = req.url
                        val base = Uri.parse(BuildConfig.BASE_URL)
                        if (u.host == base.host) {
                            val first = u.pathSegments.firstOrNull() ?: "live"
                            if (first == "app") return false
                            val target = when (first) { "schedule", "library", "members" -> first; "" -> "live"; else -> null }
                            if (target != null) { onOpen(NativeOpen.Tab(target)); return true }
                        }
                        openExternal(view, u.toString()); return true
                    }
                    override fun onReceivedError(view: WebView, req: WebResourceRequest, error: WebResourceError) {
                        if (req.isForMainFrame) failed = true
                    }
                }
                loadUrl(url)
                web = this
            }
        }, update = { v -> if (v.url != null && !v.url!!.contains("/app/$tab")) v.loadUrl(url) })
    }
}

private fun openExternal(view: WebView?, url: String) {
    val ctx = view?.context ?: return
    runCatching { ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
}

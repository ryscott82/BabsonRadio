package com.babsonradio.app.audio

import com.babsonradio.app.data.ListenReply
import com.babsonradio.app.data.Net
import com.babsonradio.app.data.obj
import com.google.firebase.auth.FirebaseAuth
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.util.UUID

/**
 * The listening check-in, per the server contract in app/api/listen/route.ts (not the older per-minute beats the iOS file still sends):
 *  - ONE `start` call when playing begins, `refresh` every `refreshSec` (server-chosen, default 12 minutes), best-effort `stop`.
 *  - "Still listening?" (idleMin) and the longest session (sessionMaxMin) are THIS app's own timers.
 *  - If the server can't be reached, listening carries on.
 * Lives for the whole process so it keeps working with the screen off (the player is in a foreground service).
 */
object ListenGuard {
    data class State(val asking: Boolean = false, val notice: String? = null, val elsewhere: String? = null)

    private val _state = MutableStateFlow(State())
    val state: StateFlow<State> = _state

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private var loop: Job? = null
    private var sessionId = ""
    private var idleMin = 60
    private var sessionMaxMin = 360
    private var refreshSec = 720
    private var lastActive = 0L
    private var startedAt = 0L
    private var lastRefresh = 0L
    private var askedAt = 0L
    private const val PROMPT_MS = 120_000L

    /** Wired by the service: is audio actually playing, stop it, and show the "still listening?" prompt outside the app. */
    var isPlaying: () -> Boolean = { false }
    var stopPlayback: () -> Unit = {}
    var onAsk: () -> Unit = {}

    lateinit var deviceId: String

    fun markActive() { lastActive = System.currentTimeMillis(); askedAt = 0; if (_state.value.asking) _state.update { it.copy(asking = false) } }
    fun clearNotice() = _state.update { it.copy(notice = null, elsewhere = null) }

    /** Call before starting the stream. False (with a notice) when listening isn't allowed right now. */
    suspend fun begin(takeOver: Boolean = false): Boolean {
        _state.value = State()
        val signedIn = FirebaseAuth.getInstance().currentUser != null
        if (!signedIn) return true
        sessionId = UUID.randomUUID().toString()
        val now = System.currentTimeMillis()
        lastActive = now; startedAt = now; lastRefresh = now; askedAt = 0
        try {
            val r = Net.post("/api/listen", obj("action" to "start", "sessionId" to sessionId, "device" to "android", "deviceId" to deviceId, "takeOver" to takeOver), ListenReply.serializer())
            if (!r.ok) {
                if (r.reason == "elsewhere") _state.value = State(elsewhere = r.message ?: "You are already listening on another device. Switch to this one?")
                else _state.value = State(notice = r.message ?: "Listening is paused right now.")
                sessionId = ""
                return false
            }
            r.idleMin?.let { idleMin = it.coerceIn(5, 600) }
            r.sessionMaxMin?.let { sessionMaxMin = it.coerceIn(10, 1440) }
            r.refreshSec?.let { refreshSec = it.coerceIn(120, 3600) }
        } catch (_: Exception) { /* offline or a server hiccup: let them listen */ }
        loop?.cancel()
        loop = scope.launch { while (isActive) { delay(5_000); tick() } }
        return true
    }

    /** Call when playback stops for any reason. */
    fun end() {
        loop?.cancel(); loop = null
        val id = sessionId
        if (id.isNotEmpty() && FirebaseAuth.getInstance().currentUser != null) {
            scope.launch { runCatching { Net.post("/api/listen", obj("action" to "stop", "sessionId" to id), com.babsonradio.app.data.OkReply.serializer()) } }
        }
        sessionId = ""; askedAt = 0
        _state.update { it.copy(asking = false) }
    }

    private fun halt(message: String) {
        stopPlayback()
        end()
        _state.value = State(notice = message)
    }

    private suspend fun tick() {
        if (!isPlaying()) { end(); return }
        val now = System.currentTimeMillis()
        if (now - startedAt >= sessionMaxMin * 60_000L) { halt("Stopped because this session reached its time limit. Tap play to start again."); return }
        val idleFor = now - lastActive
        if (askedAt == 0L && idleFor >= idleMin * 60_000L) { askedAt = now; _state.update { it.copy(asking = true) }; onAsk() }
        if (askedAt != 0L && now - askedAt >= PROMPT_MS) { halt("Stopped because no one seemed to be listening. Tap play to start again."); return }
        if (sessionId.isNotEmpty() && now - lastRefresh >= refreshSec * 1000L) {
            lastRefresh = now
            val id = sessionId
            val r = runCatching { Net.post("/api/listen", obj("action" to "refresh", "sessionId" to id), ListenReply.serializer()) }.getOrNull()
            if (r != null) {
                if (!r.ok) { halt(r.message ?: "Listening stopped."); return }
                r.refreshSec?.let { refreshSec = it.coerceIn(120, 3600) }
                r.idleMin?.let { idleMin = it.coerceIn(5, 600) }
                r.sessionMaxMin?.let { sessionMaxMin = it.coerceIn(10, 1440) }
            }
        }
    }
}

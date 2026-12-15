package com.babsonradio.app.ui.live

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.babsonradio.app.data.NowPlaying
import com.babsonradio.app.data.ScheduleItem
import com.babsonradio.app.data.ScheduleReply
import com.babsonradio.app.data.Net
import com.babsonradio.app.data.OkReply
import com.babsonradio.app.data.obj
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import java.util.UUID

@Serializable
private data class EmojiReply(val emojis: List<String> = emptyList(), val top: List<String> = emptyList())

class LiveViewModel : ViewModel() {
    private val _np = MutableStateFlow(NowPlaying())
    val nowPlaying: StateFlow<NowPlaying> = _np
    private val _emojis = MutableStateFlow<List<String>>(emptyList())
    val emojis: StateFlow<List<String>> = _emojis
    private val _toast = MutableStateFlow<String?>(null)
    val toast: StateFlow<String?> = _toast
    private val _schedule = MutableStateFlow<List<ScheduleItem>>(emptyList())
    val schedule: StateFlow<List<ScheduleItem>> = _schedule
    private val _rain = MutableSharedFlow<String>(extraBufferCapacity = 16)
    /** Emoji to rain on this screen (your own taps; the server throttles what it stores). */
    val rain: SharedFlow<String> = _rain
    private var poll: Job? = null
    private val cid = UUID.randomUUID().toString().replace("-", "").take(12)

    /** Edge-cached by the server (8 s), polled slowly. Only while the app is on screen. */
    fun startPolling(everySec: Int) {
        if (poll?.isActive == true) return
        poll = viewModelScope.launch {
            while (isActive) {
                runCatching { Net.getPublic("/api/nowplaying", NowPlaying.serializer()) }.onSuccess { _np.value = it }
                delay(everySec.coerceIn(10, 120) * 1000L)
            }
        }
    }
    fun stopPolling() { poll?.cancel(); poll = null }

    /** Today and tomorrow, public and edge-cached; feeds Up next, the calendar note and the featured shows. */
    fun loadSchedule() = viewModelScope.launch {
        runCatching { Net.getPublic("/api/schedule?days=14", ScheduleReply.serializer()) }.onSuccess { _schedule.value = it.items }
    }

    fun skip() = viewModelScope.launch {
        say(runCatching { Net.post("/api/skip", obj(), OkReply.serializer()) }.isSuccess, "Skip vote sent.")
    }

    fun loadEmojis() = viewModelScope.launch {
        runCatching { Net.get("/api/live/emojis", EmojiReply.serializer()) }.onSuccess { _emojis.value = it.top.ifEmpty { it.emojis } }
    }

    fun react(emoji: String) = viewModelScope.launch {
        _rain.tryEmit(emoji)
        runCatching { Net.post("/api/live/reactions", obj("emoji" to emoji, "cid" to cid), OkReply.serializer()) }
    }

    fun rateSong(stars: Int) = viewModelScope.launch {
        val n = _np.value
        say(runCatching { Net.post("/api/live/song-rating", obj("title" to n.title, "artist" to n.artist, "stars" to stars), OkReply.serializer()) }.isSuccess, "Thanks, saved.")
    }

    fun rateShow(stars: Int) = viewModelScope.launch {
        val n = _np.value
        say(runCatching { Net.post("/api/live/rating", obj("occId" to n.occId, "stars" to stars, "title" to n.showTitle.ifBlank { n.blockTitle }), OkReply.serializer()) }.isSuccess, "Thanks, saved.")
    }

    private suspend fun say(ok: Boolean, text: String) {
        _toast.value = if (ok) text else "Couldn't save that. Try again. (BR-CLI-001)"
        delay(2500); _toast.value = null
    }
}

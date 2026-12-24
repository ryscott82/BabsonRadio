package com.babsonradio.app.audio

import com.babsonradio.app.data.Episode
import com.babsonradio.app.data.Net
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable

@Serializable private data class AudioUrlReply(val url: String = "")

/** A Library episode playing on Live (Ryan, Dec 24: pressing play takes you to Live and runs the episode there). */
data class EpisodeAudio(val id: String, val url: String, val title: String, val show: String, val art: String)

/**
 * The episode on Live, if any. Audio episodes (audio=true) play through the same player as the stream, never YouTube; video episodes
 * show their YouTube player on Live and stop the stream. [backToLive] returns to the radio.
 */
object EpisodeNow {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val _current = MutableStateFlow<Episode?>(null)
    val current: StateFlow<Episode?> = _current
    /** What the playback service should play instead of the stream (null = the stream). */
    val audio = MutableStateFlow<EpisodeAudio?>(null)
    val fetching = MutableStateFlow(false)
    val error = MutableStateFlow<String?>(null)

    fun play(e: Episode) {
        error.value = null
        _current.value = e
        if (!e.audio) { audio.value = null; PlayerConnection.stop(); return }
        fetching.value = true
        scope.launch {
            val url = runCatching { Net.get("/api/episodes/" + java.net.URLEncoder.encode(e.id, "UTF-8") + "/audio", AudioUrlReply.serializer()).url }
                .onFailure { error.value = it.message ?: "Couldn't load this episode." }.getOrNull()
            fetching.value = false
            if (_current.value?.id != e.id) return@launch
            if (url.isNullOrBlank()) { if (error.value == null) error.value = "This episode's audio isn't available right now."; return@launch }
            audio.value = EpisodeAudio(e.id, url, e.title, e.showName, e.thumbnailURL)
            PlayerConnection.playSoon()
        }
    }

    fun backToLive(play: Boolean = true) {
        _current.value = null; audio.value = null; error.value = null; fetching.value = false
        // let the service swap the stream back in (and the player report stopped) before pressing play
        if (play) scope.launch { kotlinx.coroutines.delay(400); PlayerConnection.playSoon() }
    }
}

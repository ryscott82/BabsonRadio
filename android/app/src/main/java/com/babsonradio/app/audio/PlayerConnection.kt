package com.babsonradio.app.audio

import android.content.ComponentName
import android.content.Context
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import com.google.common.util.concurrent.MoreExecutors
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

/** The UI's handle on the one PlaybackService player (a Media3 MediaController). */
object PlayerConnection {
    private var controller: MediaController? = null
    private val _playing = MutableStateFlow(false)
    private val _loading = MutableStateFlow(false)
    val playing: StateFlow<Boolean> = _playing
    val loading: StateFlow<Boolean> = _loading

    fun connect(ctx: Context) {
        if (controller != null) return
        val app = ctx.applicationContext
        val token = SessionToken(app, ComponentName(app, PlaybackService::class.java))
        val f = MediaController.Builder(app, token).buildAsync()
        f.addListener({
            val c = runCatching { f.get() }.getOrNull() ?: return@addListener
            controller = c
            c.addListener(object : Player.Listener {
                override fun onIsPlayingChanged(isPlaying: Boolean) { _playing.value = isPlaying; if (isPlaying) _loading.value = false }
                override fun onPlaybackStateChanged(state: Int) { _loading.value = state == Player.STATE_BUFFERING && c.playWhenReady }
            })
            _playing.value = c.isPlaying
            if (playWhenConnected) { playWhenConnected = false; toggle() }
        }, MoreExecutors.directExecutor())
    }

    /** The widget's play key opens the app; play starts as soon as the controller is connected. */
    @Volatile var playWhenConnected = false
    fun playSoon() { if (controller != null) { if (!_playing.value) toggle() } else playWhenConnected = true }

    fun toggle() {
        val c = controller ?: return
        ListenGuard.markActive()
        if (c.isPlaying || c.playWhenReady) c.pause() else { _loading.value = true; c.play() }
    }

    fun playWithTakeover() {
        // Switch this device in: the server moves the listening session here.
        val c = controller ?: return
        ListenGuardTakeover.requested = true
        _loading.value = true
        c.play()
    }

    fun stop() { controller?.pause() }
    /** Episode progress in ms (0 when unknown), read by Live's poster. */
    fun position(): Long = controller?.currentPosition ?: 0L
    fun seekTo(ms: Long) { controller?.seekTo(ms.coerceAtLeast(0)) }
    fun duration(): Long = controller?.duration?.takeIf { it > 0 } ?: 0L
    fun setVolume(v: Float) { controller?.volume = v.coerceIn(0f, 1f) }
}

/** Set before play() when the person chose "Switch to this device"; PlaybackService reads and clears it. */
object ListenGuardTakeover { @Volatile var requested = false }

package com.babsonradio.app.audio

import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.ForwardingPlayer
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.session.LibraryResult
import androidx.media3.session.MediaLibraryService
import androidx.media3.session.MediaLibraryService.LibraryParams
import androidx.media3.session.MediaLibraryService.MediaLibrarySession
import androidx.media3.session.MediaSession
import com.babsonradio.app.BabsonApp
import com.babsonradio.app.BuildConfig
import com.babsonradio.app.MainActivity
import com.babsonradio.app.R
import com.babsonradio.app.data.NowPlaying
import com.babsonradio.app.data.Net
import com.google.common.collect.ImmutableList
import com.google.common.util.concurrent.Futures
import com.google.common.util.concurrent.ListenableFuture
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

/**
 * One Media3 MediaLibraryService: lock screen, notification shade, Bluetooth and headset buttons, and Android Auto
 * (the library has one playable child, "Live"). Foreground service type mediaPlayback (see manifest).
 */
class PlaybackService : MediaLibraryService() {
    private var session: MediaLibrarySession? = null
    private lateinit var exo: ExoPlayer
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private var pollJob: Job? = null

    private val liveItem: MediaItem by lazy { buildLiveItem(null) }

    override fun onCreate() {
        super.onCreate()
        exo = ExoPlayer.Builder(this)
            .setAudioAttributes(AudioAttributes.Builder().setContentType(C.AUDIO_CONTENT_TYPE_MUSIC).setUsage(C.USAGE_MEDIA).build(), /* handleAudioFocus = */ true)
            .setHandleAudioBecomingNoisy(true) // pause when headphones unplug
            .setWakeMode(C.WAKE_MODE_NETWORK)
            .build()
        exo.setMediaItem(liveItem)

        // Wrap the player so play() asks the listen check-in first, and pause() means "stop the live stream" (a paused live stream goes stale).
        val guarded = object : ForwardingPlayer(exo) {
            override fun play() {
                ListenGuard.markActive()
                scope.launch {
                    val take = ListenGuardTakeover.requested.also { ListenGuardTakeover.requested = false }
                    // An episode is not the live stream: no listen check-in, and pause keeps its place.
                    if (EpisodeNow.audio.value != null) { if (exo.playbackState == Player.STATE_IDLE) exo.prepare(); exo.play(); return@launch }
                    if (ListenGuard.begin(take)) {
                        if (exo.playbackState == Player.STATE_IDLE || exo.currentMediaItem?.mediaId != LIVE_ID) { exo.setMediaItem(liveItem); exo.prepare() }
                        exo.play()
                    } else { exo.stop() }
                }
            }
            override fun pause() { if (EpisodeNow.audio.value != null) { exo.pause(); return }; exo.stop(); ListenGuard.end() }
            override fun stop() { exo.stop(); ListenGuard.end() }
            override fun setPlayWhenReady(playWhenReady: Boolean) { if (playWhenReady) play() else pause() }
        }

        ListenGuard.deviceId = (application as BabsonApp).deviceId
        ListenGuard.isPlaying = { exo.isPlaying || (exo.playWhenReady && exo.playbackState == Player.STATE_BUFFERING) }
        ListenGuard.stopPlayback = { scope.launch { exo.stop() } }
        ListenGuard.onAsk = { showStillListening() }

        val openApp = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        session = MediaLibrarySession.Builder(this, guarded, LibraryCallback()).setSessionActivity(openApp).build()

        // Episodes from the Library play here instead of the stream; going back to live swaps the stream back in.
        scope.launch {
            var wasEpisode = false
            EpisodeNow.audio.collect { ep ->
                if (ep != null) {
                    if (wasEpisode || exo.currentMediaItem?.mediaId == LIVE_ID) ListenGuard.end()
                    val md = MediaMetadata.Builder().setTitle(ep.title).setArtist(ep.show.ifBlank { "Babson Radio" }).setIsPlayable(true).setIsBrowsable(false)
                        .setMediaType(MediaMetadata.MEDIA_TYPE_PODCAST_EPISODE)
                    ep.art.takeIf { it.startsWith("http") }?.let { md.setArtworkUri(Uri.parse(it)) }
                    exo.setMediaItem(MediaItem.Builder().setMediaId("episode:" + ep.id).setUri(ep.url).setMediaMetadata(md.build()).build())
                    exo.prepare()
                    wasEpisode = true
                } else if (wasEpisode) {
                    wasEpisode = false
                    exo.stop(); exo.setMediaItem(liveItem)
                }
            }
        }

        exo.addListener(object : Player.Listener {
            override fun onIsPlayingChanged(isPlaying: Boolean) {
                if (isPlaying) startPolling() else stopPolling()
                com.babsonradio.app.widget.NowPlayingWidget.update(this@PlaybackService, isPlaying, exo.mediaMetadata.title?.toString(), exo.mediaMetadata.artist?.toString())
            }
            override fun onMediaMetadataChanged(md: MediaMetadata) {
                com.babsonradio.app.widget.NowPlayingWidget.update(this@PlaybackService, exo.isPlaying, md.title?.toString(), md.artist?.toString())
            }
        })
    }

    override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaLibrarySession? = session

    override fun onTaskRemoved(rootIntent: Intent?) {
        // Keep playing when the app is swiped away only if audio is actually playing; otherwise shut down.
        if (!exo.playWhenReady || exo.mediaItemCount == 0) stopSelf()
    }

    override fun onDestroy() {
        stopPolling(); scope.cancel()
        session?.run { player.release(); release() }
        session = null
        super.onDestroy()
    }

    // ---- Now playing metadata (title, artist, art) for the lock screen, notification and car ----

    private fun startPolling() {
        if (pollJob?.isActive == true) return
        pollJob = scope.launch {
            while (isActive) {
                val np = runCatching { Net.getPublic("/api/nowplaying", NowPlaying.serializer()) }.getOrNull()
                if (np != null && exo.mediaItemCount > 0 && exo.currentMediaItem?.mediaId == LIVE_ID) {
                    val item = buildLiveItem(np)
                    if (exo.currentMediaItem?.mediaMetadata?.title != item.mediaMetadata.title || exo.currentMediaItem?.mediaMetadata?.artist != item.mediaMetadata.artist)
                        exo.replaceMediaItem(0, item) // metadata-only change: ExoPlayer updates without re-preparing the stream
                }
                delay(30_000)
            }
        }
    }

    private fun stopPolling() { pollJob?.cancel(); pollJob = null }

    private fun buildLiveItem(np: NowPlaying?): MediaItem {
        val title = np?.title?.takeIf { it.isNotBlank() } ?: "Babson Radio"
        val artist = np?.let { if (it.isLive && it.showTitle.isNotBlank()) it.showTitle else it.artist }?.takeIf { it.isNotBlank() } ?: "Live"
        val md = MediaMetadata.Builder()
            .setTitle(title).setArtist(artist).setAlbumTitle(np?.album?.takeIf { it.isNotBlank() })
            .setIsPlayable(true).setIsBrowsable(false)
            .setMediaType(MediaMetadata.MEDIA_TYPE_RADIO_STATION)
        np?.art?.takeIf { it.startsWith("http") }?.let { md.setArtworkUri(Uri.parse(it)) }
        return MediaItem.Builder().setMediaId(LIVE_ID).setUri(BuildConfig.STREAM_URL).setMediaMetadata(md.build())
            .setLiveConfiguration(MediaItem.LiveConfiguration.Builder().build()).build()
    }

    private fun showStillListening() {
        val nm = NotificationManagerCompat.from(this)
        val open = PendingIntent.getActivity(this, 1, Intent(this, MainActivity::class.java).putExtra("still", true), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val yes = PendingIntent.getService(this, 2, Intent(this, PlaybackService::class.java).setAction(ACTION_STILL), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val n = NotificationCompat.Builder(this, "playback")
            .setSmallIcon(R.drawable.ic_stat_radio).setContentTitle("Still listening?")
            .setContentText("Babson Radio will stop in 2 minutes unless you say yes.")
            .setContentIntent(open).addAction(0, "Yes, keep playing", yes).setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_HIGH).build()
        runCatching { nm.notify(STILL_NOTIFICATION_ID, n) }   // fails silently if notifications are denied
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        // The widget's pause key (only offered while playing, so the service is already in the foreground).
        if (intent?.action == com.babsonradio.app.widget.NowPlayingWidget.ACTION_PAUSE) { exo.stop(); ListenGuard.end() }
        if (intent?.action == ACTION_STILL) {
            ListenGuard.markActive()
            getSystemService(NotificationManager::class.java).cancel(STILL_NOTIFICATION_ID)
        }
        return super.onStartCommand(intent, flags, startId)
    }

    // ---- Android Auto / browsing ----

    private inner class LibraryCallback : MediaLibrarySession.Callback {
        override fun onGetLibraryRoot(session: MediaLibrarySession, browser: MediaSession.ControllerInfo, params: LibraryParams?, ): ListenableFuture<LibraryResult<MediaItem>> {
            val root = MediaItem.Builder().setMediaId(ROOT_ID)
                .setMediaMetadata(MediaMetadata.Builder().setTitle("Babson Radio").setIsBrowsable(true).setIsPlayable(false).build()).build()
            return Futures.immediateFuture(LibraryResult.ofItem(root, params))
        }

        override fun onGetChildren(session: MediaLibrarySession, browser: MediaSession.ControllerInfo, parentId: String, page: Int, pageSize: Int, params: LibraryParams?): ListenableFuture<LibraryResult<ImmutableList<MediaItem>>> =
            Futures.immediateFuture(LibraryResult.ofItemList(if (parentId == ROOT_ID) ImmutableList.of(liveItem) else ImmutableList.of(), params))

        override fun onGetItem(session: MediaLibrarySession, browser: MediaSession.ControllerInfo, mediaId: String): ListenableFuture<LibraryResult<MediaItem>> =
            Futures.immediateFuture(if (mediaId == LIVE_ID) LibraryResult.ofItem(liveItem, null) else LibraryResult.ofError(LibraryResult.RESULT_ERROR_BAD_VALUE))

        // Controllers (phone UI, Auto, Assistant) send items without a URI; fill the stream in.
        override fun onAddMediaItems(mediaSession: MediaSession, controller: MediaSession.ControllerInfo, mediaItems: MutableList<MediaItem>): ListenableFuture<MutableList<MediaItem>> =
            Futures.immediateFuture(mediaItems.map { if (it.mediaId == LIVE_ID || it.localConfiguration == null) liveItem else it }.toMutableList())
    }

    companion object {
        const val ROOT_ID = "root"
        const val LIVE_ID = "live"
        const val ACTION_STILL = "com.babsonradio.app.STILL_LISTENING"
        const val STILL_NOTIFICATION_ID = 4107
    }
}

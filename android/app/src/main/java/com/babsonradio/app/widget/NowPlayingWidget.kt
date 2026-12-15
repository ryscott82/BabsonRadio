package com.babsonradio.app.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import com.babsonradio.app.MainActivity
import com.babsonradio.app.R
import com.babsonradio.app.audio.PlaybackService

/**
 * G4 now playing widget (mockup "optional, later"; built Dec 15). Plain RemoteViews so it needs no extra library.
 * Play opens the app and starts Live (an app in the background may not start audio on its own); Pause goes straight to the
 * playback service, which is already running. The service pushes title, artist and state here whenever they change.
 */
class NowPlayingWidget : AppWidgetProvider() {
    override fun onUpdate(ctx: Context, mgr: AppWidgetManager, ids: IntArray) {
        val sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        render(ctx, mgr, ids, sp.getBoolean("playing", false), sp.getString("title", null), sp.getString("artist", null))
    }

    companion object {
        const val ACTION_PLAY = "com.babsonradio.app.WIDGET_PLAY"
        const val ACTION_PAUSE = "com.babsonradio.app.WIDGET_PAUSE"
        private const val PREFS = "now_playing_widget"

        fun update(ctx: Context, playing: Boolean, title: String?, artist: String?) {
            ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean("playing", playing).putString("title", title).putString("artist", artist).apply()
            val mgr = AppWidgetManager.getInstance(ctx)
            val ids = mgr.getAppWidgetIds(ComponentName(ctx, NowPlayingWidget::class.java))
            if (ids.isNotEmpty()) render(ctx, mgr, ids, playing, title, artist)
        }

        private fun render(ctx: Context, mgr: AppWidgetManager, ids: IntArray, playing: Boolean, title: String?, artist: String?) {
            val open = PendingIntent.getActivity(ctx, 10, Intent(ctx, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            val key = if (playing) PendingIntent.getService(ctx, 11, Intent(ctx, PlaybackService::class.java).setAction(ACTION_PAUSE), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
                else PendingIntent.getActivity(ctx, 12, Intent(ctx, MainActivity::class.java).setAction(ACTION_PLAY).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            val v = RemoteViews(ctx.packageName, R.layout.widget_now_playing).apply {
                setTextViewText(R.id.widget_kicker, if (playing) "ON AIR" else "Babson Radio")
                setTextViewText(R.id.widget_title, title?.takeIf { it.isNotBlank() } ?: "Babson Radio")
                setTextViewText(R.id.widget_artist, artist?.takeIf { it.isNotBlank() } ?: "Live")
                setTextViewText(R.id.widget_key, if (playing) "❚❚" else "▶")
                setContentDescription(R.id.widget_key, if (playing) "Pause" else "Play")
                setOnClickPendingIntent(R.id.widget_root, open)
                setOnClickPendingIntent(R.id.widget_key, key)
            }
            mgr.updateAppWidget(ids, v)
        }
    }
}

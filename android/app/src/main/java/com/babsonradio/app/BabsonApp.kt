package com.babsonradio.app

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import com.babsonradio.app.data.ConfigStore
import com.google.firebase.FirebaseApp
import java.util.UUID

class BabsonApp : Application() {
    lateinit var configStore: ConfigStore
        private set

    /** Stable for this install, so reopening the app isn't mistaken for a second device (like br_device_id on iOS). */
    val deviceId: String by lazy {
        val p = getSharedPreferences("br_device", Context.MODE_PRIVATE)
        p.getString("id", null) ?: UUID.randomUUID().toString().also { p.edit().putString("id", it).apply() }
    }

    override fun onCreate() {
        super.onCreate()
        FirebaseApp.initializeApp(this)
        AppCheckInstaller.install()
        com.babsonradio.app.data.Prefs.init(this)
        configStore = ConfigStore(this)
        createChannels()
    }

    /** Notification channels match the push kinds from /api/me/push (spec 3.8). */
    private fun createChannels() {
        val nm = getSystemService(NotificationManager::class.java)
        fun ch(id: String, name: Int, importance: Int) = nm.createNotificationChannel(NotificationChannel(id, getString(name), importance))
        ch("announcements", R.string.channel_announcements, NotificationManager.IMPORTANCE_DEFAULT)
        ch("reminders", R.string.channel_reminders, NotificationManager.IMPORTANCE_HIGH)
        ch("birthday", R.string.channel_birthday, NotificationManager.IMPORTANCE_DEFAULT)
        ch("playback", R.string.channel_playback, NotificationManager.IMPORTANCE_HIGH)
    }
}

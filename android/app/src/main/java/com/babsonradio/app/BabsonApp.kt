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
        if (BuildConfig.USE_EMULATORS) {
            // Demo mode: the laptop's Firebase emulators (project demo-babsonradio, same as `npm run dev:emulated`). No App Check.
            FirebaseApp.initializeApp(this, com.google.firebase.FirebaseOptions.Builder()
                .setProjectId("demo-babsonradio").setApplicationId("1:59924433878:android:7bcfaac3b73de6486df277").setApiKey("demo-key").build())
            com.google.firebase.auth.FirebaseAuth.getInstance().useEmulator("127.0.0.1", 9099)
            com.google.firebase.firestore.FirebaseFirestore.getInstance().useEmulator("127.0.0.1", 8080)
        } else {
            FirebaseApp.initializeApp(this)
            AppCheckInstaller.install()
        }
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

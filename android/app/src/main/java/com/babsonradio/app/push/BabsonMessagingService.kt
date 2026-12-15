package com.babsonradio.app.push

import android.app.PendingIntent
import android.content.Intent
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import com.babsonradio.app.MainActivity
import com.babsonradio.app.R
import com.babsonradio.app.data.Net
import com.babsonradio.app.data.OkReply
import com.babsonradio.app.data.obj
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

/** FCM. Notification-message payloads with the `notification` key are shown by the system; data-only messages are drawn here. */
class BabsonMessagingService : FirebaseMessagingService() {
    override fun onNewToken(token: String) {
        PushRegistrar.registerToken(token)
    }

    override fun onMessageReceived(message: RemoteMessage) {
        val title = message.notification?.title ?: message.data["title"] ?: return
        val body = message.notification?.body ?: message.data["body"].orEmpty()
        val channel = when (message.data["kind"]) { "reminder", "reminders" -> "reminders"; "birthday" -> "birthday"; else -> "announcements" }
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val n = NotificationCompat.Builder(this, channel)
            .setSmallIcon(R.drawable.ic_stat_radio).setContentTitle(title).setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body)).setContentIntent(open).setAutoCancel(true).build()
        runCatching { NotificationManagerCompat.from(this).notify((System.currentTimeMillis() % Int.MAX_VALUE).toInt(), n) }
    }
}

object PushRegistrar {
    private val scope = CoroutineScope(Dispatchers.IO)

    /** Sends this phone's token to the server (POST /api/me/push). Needs a signed-in user; called again after sign-in. */
    fun registerToken(token: String) {
        if (FirebaseAuth.getInstance().currentUser == null) return
        scope.launch { runCatching { Net.post("/api/me/push", obj("token" to token), OkReply.serializer()) } }
    }

    fun registerCurrent() {
        com.google.firebase.messaging.FirebaseMessaging.getInstance().token.addOnSuccessListener { registerToken(it) }
    }
}

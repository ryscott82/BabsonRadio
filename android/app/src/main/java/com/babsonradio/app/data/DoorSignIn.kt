package com.babsonradio.app.data

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.serialization.Serializable

@Serializable private data class DoorResult(val firstName: String? = null)

/** The QR on the studio door opens babsonradio.com/door (see manifest); this asks the studio PC to sign the person in. Students only. */
object DoorSignIn {
    /** Set by MainActivity when a door link opens the app; the Members tab or AppRoot shows the result. */
    val pendingLink = MutableStateFlow(false)

    suspend fun run(): String = try {
        val r = Net.post("/api/booth/door", obj(), DoorResult.serializer())
        "Hi ${r.firstName ?: "there"}! Look at the studio screen. You'll be signed in in a few seconds."
    } catch (e: BackendError) { e.message ?: "Couldn't reach the studio." }
}

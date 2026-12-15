package com.babsonradio.app.data

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement

// Shapes of the website's /api replies. Everything has a default and unknown keys are ignored (see Net.json),
// so a server change can never crash the app; at worst a field shows empty.

@Serializable
data class NextSong(val title: String = "", val artist: String = "")

@Serializable
data class LiveNote(val headline: String = "", val message: String = "", val updatedAt: Double = 0.0, val by: String = "")

@Serializable
data class NowPlaying(
    val configured: Boolean = true,
    val title: String = "",
    val artist: String = "",
    val album: String = "",
    val art: String = "",
    val elapsed: Double = 0.0,
    val duration: Double = 0.0,
    val isLive: Boolean = false,
    val streamer: String = "",
    val listeners: Int = 0,
    val next: NextSong? = null,
    val showTitle: String = "",
    val blockTitle: String = "",
    val color: String = "",
    val occId: String = "",
    val isShow: Boolean = false,
    val showStart: Double = 0.0,
    val showEnd: Double = 0.0,
    val note: LiveNote? = null,
    val mode: String = "",
    val showOnly: Boolean = false,
    val onAirManual: Boolean = false,
)

@Serializable
data class ScheduleItem(
    val id: String = "",
    val source: String = "",
    val title: String = "",
    val description: String = "",
    val hosts: List<String> = emptyList(),
    val imageUrl: String = "",
    val category: String = "",
    val format: String = "",
    val startAt: Double = 0.0,
    val endAt: Double = 0.0,
    val showSlug: String = "",
    val color: String = "",
    val reminderKey: String = "",
)

@Serializable
data class ScheduleReply(val items: List<ScheduleItem> = emptyList(), val timezone: String = "America/New_York")

@Serializable
data class Episode(
    val id: String = "",
    val title: String = "",
    val showName: String = "",
    val showSlug: String = "",
    val category: String = "",
    val description: String = "",
    val youtubeID: String = "",
    val thumbnailURL: String = "",
    val duration: Double = 0.0,
    val publishedAt: Double = 0.0,
    val isNew: Boolean = false,
    val visibility: String = "private",
    val audio: Boolean = false,
)

@Serializable
data class LibraryReply(
    val saved: List<Episode> = emptyList(),
    val savedIds: List<String> = emptyList(),
    val forYou: List<Episode> = emptyList(),
)

@Serializable
data class EpisodesReply(val items: List<Episode> = emptyList(), val savedIds: List<String> = emptyList())

/** Reply to POST /api/listen. */
@Serializable
data class ListenReply(
    val ok: Boolean = true,
    val reason: String? = null,
    val message: String? = null,
    val idleMin: Int? = null,
    val refreshSec: Int? = null,
    val sessionMaxMin: Int? = null,
)

@Serializable
data class OkReply(val ok: Boolean = true)

/** GET /api/me. Fields beyond these are ignored. `level` is guest, student, director (E-board) or admin. */
@Serializable data class SetupStep(val id: String = "", val done: Boolean = false, val required: Boolean = false)
/** /api/me `setup` (lib/setup.ts): next = the one step to ask about now (verifyEmail, name, host, birthday, gradYear, phone). */
@Serializable data class SetupState(val steps: List<SetupStep> = emptyList(), val next: String? = null, val gradGuess: String? = null, val doneCount: Int = 0, val total: Int = 0)
@Serializable data class SetupReply(val ok: Boolean = false, val setup: SetupState? = null)

@Serializable
data class Me(
    val uid: String = "",
    val firstName: String = "",
    val lastName: String = "",
    val username: String = "",
    val email: String = "",
    val level: String = "",
    val isBabson: Boolean = false,
    val invisible: Boolean = false,
    val radioTrained: Boolean = false,
    val studioTrained: Boolean = false,
    val avatarColor: String = "babson-green",
    val gradYear: String = "",
    val instagram: String = "",
    val hasPhone: Boolean = false,
    val setup: SetupState? = null,
) {
    val isStudent: Boolean get() = isBabson || level in setOf("student", "director", "admin")
}

@Serializable
data class PushPrefs(val birthday: Boolean = true, val announcements: Boolean = true)

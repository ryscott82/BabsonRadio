package com.babsonradio.app.data

import android.content.Context
import com.babsonradio.app.BuildConfig
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.serialization.Serializable
import okhttp3.Request

// Remote config (shared-screen-spec section 4). GET /api/app/config?platform=android&v=<versionCode>.
// Rules: bundled default so offline and first launch work; cache the last good reply; never poll on a timer
// (fetch at cold start and after 10+ minutes in the background); a config failure never blocks listening.

@Serializable data class UpdateGate(val minVersion: Int = 0, val recommendedVersion: Int = 0, val message: String = "", val storeUrl: String = "")
@Serializable data class Maintenance(val on: Boolean = false, val message: String = "")
@Serializable data class TabCfg(val id: String, val visible: Boolean = true)
@Serializable data class SectionCfg(val id: String, val visible: Boolean = true)
@Serializable data class Features(
    val reactions: Boolean = true, val rateSong: Boolean = true, val rateShow: Boolean = true, val library: Boolean = true,
    val studioBooking: Boolean = true, val slotRequests: Boolean = true, val contactSuggestions: Boolean = true,
    val invisibleMode: Boolean = true, val instagram: Boolean = true, val phone: Boolean = true,
    val eqMode: String = "spectrum", val volumeBoost: Boolean = true, val reminders: Boolean = true, val albumHue: Boolean = true,
)
@Serializable data class Limits(val listenRefreshSec: Int = 720, val nowPlayingPollSec: Int = 30, val searchMinChars: Int = 2)
@Serializable data class TextSlots(
    val liveBanner: String = "", val emptySchedule: String = "Nothing scheduled for this day.",
    val quietHoursNotice: String = "", val supportEmail: String = "radio@babson.edu",
    /** Schedule music blocks: "fill" (just enough to fill the page), "all" or "none" (Ryan, Dec 23). */
    val scheduleMusic: String = "fill",
)
@Serializable data class LibraryCfg(val categories: List<SectionCfg> = emptyList())
@Serializable data class MembersCfg(val sections: List<SectionCfg> = emptyList())
@Serializable data class Links(
    val privacy: String = "https://babsonradio.com/privacy", val terms: String = "https://babsonradio.com/terms",
    val deleteAccount: String = "https://babsonradio.com/delete-account", val support: String = "https://babsonradio.com/support",
)

/** Social sign-in (Apple and Google), off by default (sign-in plan). googleClientId = the Firebase project's web OAuth client id. */
@Serializable data class AuthCfg(val social: Boolean = false, val googleClientId: String = "")

@Serializable
data class AppConfig(
    val schema: Int = 1,
    val rev: Int = 0,
    val update: UpdateGate = UpdateGate(),
    val maintenance: Maintenance = Maintenance(),
    val tabs: List<TabCfg> = listOf(TabCfg("live"), TabCfg("schedule"), TabCfg("library"), TabCfg("members"), TabCfg("profile")),
    val features: Features = Features(),
    val limits: Limits = Limits(),
    val text: TextSlots = TextSlots(),
    val library: LibraryCfg = LibraryCfg(),
    val members: MembersCfg = MembersCfg(),
    val links: Links = Links(),
    val auth: AuthCfg = AuthCfg(),
) {
    /** Tabs this build knows about, in server order, hidden ones removed. Unknown ids are ignored (spec 4.3 rule 5). */
    fun visibleTabs(): List<String> {
        val known = setOf("live", "schedule", "library", "members", "profile")
        val out = tabs.filter { it.visible && it.id in known }.map { it.id }.distinct()
        return if (out.isEmpty()) listOf("live") else out
    }
}

class ConfigStore(private val ctx: Context) {
    private val prefs = ctx.getSharedPreferences("br_config", Context.MODE_PRIVATE)
    private val _config = MutableStateFlow(loadInitial())
    val config: StateFlow<AppConfig> = _config
    private var lastFetch = 0L

    private fun decode(text: String?): AppConfig? =
        text?.let { runCatching { Net.json.decodeFromString(AppConfig.serializer(), it) }.getOrNull() }

    private fun loadInitial(): AppConfig {
        decode(prefs.getString("json", null))?.let { return it }
        val bundled = runCatching { ctx.assets.open("default_app_config.json").bufferedReader().use { it.readText() } }.getOrNull()
        return decode(bundled) ?: AppConfig()
    }

    /** Fetches at most once per 10 minutes unless forced. Any failure keeps the cached or bundled config. */
    suspend fun refresh(force: Boolean = false) {
        val now = System.currentTimeMillis()
        if (!force && now - lastFetch < 10 * 60_000L) return
        lastFetch = now
        try {
            val url = "${BuildConfig.BASE_URL}/api/app/config?platform=android&v=${BuildConfig.VERSION_CODE}"
            val req = Request.Builder().url(url).apply {
                prefs.getString("etag", null)?.let { header("If-None-Match", it) }
                if (Net.previewKey.isNotEmpty()) header("X-Preview-Key", Net.previewKey)
            }.build()
            with(Net) { http.newCall(req).await() }.use { r ->
                if (r.code == 304 || !r.isSuccessful) return
                val text = r.body.string()
                val parsed = decode(text) ?: return
                if (parsed.schema != 1) return
                prefs.edit().putString("json", text).putString("etag", r.header("ETag")).apply()
                _config.value = parsed
            }
        } catch (_: Exception) { /* keep what we have */ }
    }
}

package com.babsonradio.app.data

import android.content.Context
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

/** Small on-device choices. */
object Prefs {
    private lateinit var sp: android.content.SharedPreferences
    private val _albumHue = MutableStateFlow(false)
    /** "Album colors": the room takes on the cover's color (B11). Off by default. */
    val albumHue: StateFlow<Boolean> = _albumHue

    private val _theme = MutableStateFlow<String?>(null)
    /** The lamp's day / evening pick ("day", "evening"), remembered; null = follow the phone. */
    val theme: StateFlow<String?> = _theme

    fun init(ctx: Context) {
        sp = ctx.getSharedPreferences("br_prefs", Context.MODE_PRIVATE)
        _albumHue.value = sp.getBoolean("album_hue", false)
        _theme.value = sp.getString("theme", null)
    }

    fun setTheme(t: String?) { _theme.value = t; sp.edit().putString("theme", t).apply() }

    fun setAlbumHue(on: Boolean) { _albumHue.value = on; sp.edit().putBoolean("album_hue", on).apply() }
}

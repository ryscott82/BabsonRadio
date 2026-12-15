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

    fun init(ctx: Context) {
        sp = ctx.getSharedPreferences("br_prefs", Context.MODE_PRIVATE)
        _albumHue.value = sp.getBoolean("album_hue", false)
    }

    fun setAlbumHue(on: Boolean) { _albumHue.value = on; sp.edit().putBoolean("album_hue", on).apply() }
}

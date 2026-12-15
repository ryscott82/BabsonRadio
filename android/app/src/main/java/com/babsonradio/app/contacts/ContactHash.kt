package com.babsonradio.app.contacts

import java.security.MessageDigest

/** Must match iOS ProfileView.phoneHash / emailHash and design/contact-hash-vectors.json byte for byte. The server scrambles the hashes again. */
object ContactHash {
    private fun sha256Hex(s: String): String =
        MessageDigest.getInstance("SHA-256").digest(s.toByteArray(Charsets.UTF_8)).joinToString("") { "%02x".format(it) }

    fun phone(raw: String): String? {
        var d = raw.filter { it.isDigit() }
        if (d.length == 11 && d.startsWith("1")) d = d.substring(1)
        if (d.length != 10 || d[0] == '0' || d[0] == '1') return null
        return sha256Hex("+1$d")
    }

    fun email(raw: String): String? {
        val e = raw.trim().lowercase()
        if (!e.contains("@") || e.length > 254) return null
        return sha256Hex(e)
    }

    /** Babson campus lines (781-239) are never counted (spec 3.7). */
    fun isCampusLine(raw: String): Boolean {
        var d = raw.filter { it.isDigit() }
        if (d.length == 11 && d.startsWith("1")) d = d.substring(1)
        return d.startsWith("781239")
    }
}

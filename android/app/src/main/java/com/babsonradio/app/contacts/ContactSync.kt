package com.babsonradio.app.contacts

import android.content.Context
import android.provider.ContactsContract
import com.babsonradio.app.data.Net
import com.babsonradio.app.data.obj
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

@Serializable private data class Matched(val hash: String = "", val mutual: Boolean = false)
@Serializable private data class MatchReply(val matched: List<Matched> = emptyList(), val capped: Boolean = false)

/**
 * Contacts friend suggestions (spec 3.7). Rules: only after the explanation screen and the system prompt; never uploads names, only hashes;
 * campus 781-239 lines are never counted; one sync per run, at most 5000 hashes; the server decides limits and returns no names.
 * Names stay on the phone and are matched back by hash.
 */
object ContactSync {
    /** Names of contacts whose hash matched a member. Kept in memory only. */
    suspend fun sync(ctx: Context): List<String> = withContext(Dispatchers.IO) {
        val nameOf = LinkedHashMap<String, String>()
        ctx.contentResolver.query(ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
            arrayOf(ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME, ContactsContract.CommonDataKinds.Phone.NUMBER), null, null, null)?.use { c ->
            while (c.moveToNext()) {
                val name = c.getString(0).orEmpty(); val num = c.getString(1).orEmpty()
                if (ContactHash.isCampusLine(num)) continue
                ContactHash.phone(num)?.let { nameOf.putIfAbsent(it, name) }
            }
        }
        ctx.contentResolver.query(ContactsContract.CommonDataKinds.Email.CONTENT_URI,
            arrayOf(ContactsContract.CommonDataKinds.Email.DISPLAY_NAME, ContactsContract.CommonDataKinds.Email.ADDRESS), null, null, null)?.use { c ->
            while (c.moveToNext()) { ContactHash.email(c.getString(1).orEmpty())?.let { h -> nameOf.putIfAbsent(h, c.getString(0).orEmpty()) } }
        }
        val hashes = nameOf.keys.take(5000)
        if (hashes.isEmpty()) return@withContext emptyList()
        val body = buildJsonObject { put("hashes", buildJsonArray { hashes.forEach { add(kotlinx.serialization.json.JsonPrimitive(it)) } }) }
        val r = Net.post("/api/contacts/match", body, MatchReply.serializer())
        r.matched.mapNotNull { nameOf[it.hash] }.distinct().sorted()
    }
}

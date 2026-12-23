package com.babsonradio.app.data

import com.babsonradio.app.BuildConfig
import com.google.firebase.appcheck.FirebaseAppCheck
import com.google.firebase.auth.FirebaseAuth
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import kotlinx.serialization.KSerializer
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import okhttp3.Call
import okhttp3.Callback
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import java.io.IOException
import java.util.concurrent.TimeUnit
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

/** Error shown to people. The message already ends with a support code, like iOS: "Can't reach Babson Radio. Check your connection. (BR-CLI-001)". */
class BackendError(val text: String, val code: String, val ref: String? = null, val status: Int = 0) :
    Exception("$text ($code${ref?.let { ", ref $it" } ?: ""})")

@Serializable
private data class ErrorBody(val error: String? = null, val code: String? = null, val ref: String? = null)

/** Small JSON client for the website's /api routes (the Android twin of BackendAPI.swift). */
object Net {
    val json = Json { ignoreUnknownKeys = true; coerceInputValues = true; explicitNulls = false; isLenient = true }

    val http: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .writeTimeout(20, TimeUnit.SECONDS)
        .build()

    private val JSON_TYPE = "application/json; charset=utf-8".toMediaType()

    /** Pre-launch password (X-Preview-Key). Empty once the site is open. Set by the hidden developer sign-in, never hardcoded. */
    @Volatile var previewKey: String = ""

    suspend fun idToken(): String? = try {
        FirebaseAuth.getInstance().currentUser?.getIdToken(false)?.await()?.token
    } catch (_: Exception) { null }

    private suspend fun appCheckToken(): String? = try {
        FirebaseAppCheck.getInstance().getToken(false).await().token
    } catch (_: Exception) { null }

    suspend fun <T> get(path: String, ser: KSerializer<T>, anonymous: Boolean = false): T =
        send("GET", path, null, ser, anonymous)

    suspend fun <T> post(path: String, body: JsonObject, ser: KSerializer<T>): T = send("POST", path, body, ser, false)
    suspend fun <T> patch(path: String, body: JsonObject, ser: KSerializer<T>): T = send("PATCH", path, body, ser, false)
    suspend fun <T> delete(path: String, body: JsonObject, ser: KSerializer<T>): T = send("DELETE", path, body, ser, false)

    /** Sign-in-free GET for public data (lets Vercel's edge cache it, same rule as iOS getPublic). */
    suspend fun <T> getPublic(path: String, ser: KSerializer<T>): T = send("GET", path, null, ser, true)

    private suspend fun <T> send(method: String, path: String, body: JsonObject?, ser: KSerializer<T>, anonymous: Boolean): T {
        val rb = body?.let { json.encodeToString(JsonObject.serializer(), it).toRequestBody(JSON_TYPE) }
            ?: if (method == "GET") null else "{}".toRequestBody(JSON_TYPE)
        val req = Request.Builder().url(BuildConfig.BASE_URL + path).method(method, rb).apply {
            if (previewKey.isNotEmpty()) header("X-Preview-Key", previewKey)
            header("X-App-Platform", "android")
            if (!anonymous) idToken()?.let { header("Authorization", "Bearer $it") }
            if (path.startsWith("/api/contacts") || path.startsWith("/api/auth")) appCheckToken()?.let { header("X-Firebase-AppCheck", it) }
        }.build()

        val resp: Response = try { http.newCall(req).await() }
        catch (_: IOException) { throw BackendError("Can't reach Babson Radio. Check your connection.", "BR-CLI-001") }
        resp.use { r ->
            val text = withContext(Dispatchers.IO) { r.body?.string().orEmpty() }
            if (!r.isSuccessful) {
                val e = runCatching { json.decodeFromString(ErrorBody.serializer(), text) }.getOrNull()
                throw BackendError(e?.error ?: if (r.code >= 500 || r.code == 402) "The Babson Radio server is offline right now. Try again in a bit." else "Something went wrong.", e?.code ?: if (r.code >= 500) "BR-SRV-000" else "BR-REQ-001", e?.ref, r.code)
            }
            return try { json.decodeFromString(ser, text) }
            catch (_: Exception) { throw BackendError("Unexpected reply from the server.", "BR-CLI-004", status = r.code) }
        }
    }

    suspend fun Call.await(): Response = suspendCancellableCoroutine { cont ->
        enqueue(object : Callback {
            override fun onResponse(call: Call, response: Response) { cont.resume(response) }
            override fun onFailure(call: Call, e: IOException) { if (!cont.isCancelled) cont.resumeWithException(e) }
        })
        cont.invokeOnCancellation { runCatching { cancel() } }
    }
}

/** Handy for building request bodies: obj("action" to "start", "takeOver" to false). Supports String, Boolean, Number. */
fun obj(vararg pairs: Pair<String, Any?>): JsonObject = buildJsonObject {
    for ((k, v) in pairs) when (v) {
        null -> Unit
        is String -> put(k, v)
        is Boolean -> put(k, v)
        is Int -> put(k, v)
        is Long -> put(k, v)
        is Double -> put(k, v)
        else -> put(k, v.toString())
    }
}

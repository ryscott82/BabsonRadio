package com.babsonradio.app.data

import com.babsonradio.app.push.PushRegistrar
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseAuthException
import com.google.firebase.auth.FirebaseUser
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.tasks.await

sealed interface Session {
    data object SignedOut : Session
    data class SignedIn(val user: FirebaseUser, val verified: Boolean) : Session
}

/** Firebase Auth (email and password only; Sign in with Apple does not exist here). Same accounts as iOS and the website. */
object AuthRepo {
    private val auth get() = FirebaseAuth.getInstance()
    private val _session = MutableStateFlow<Session>(Session.SignedOut)
    val session: StateFlow<Session> = _session
    /** "Just listen for now": no account, Live only. */
    val guestMode = MutableStateFlow(false)
    val me = MutableStateFlow<Me?>(null)

    fun start() {
        auth.addAuthStateListener { fa -> publish(fa.currentUser) }
        publish(auth.currentUser)
    }

    private fun publish(u: FirebaseUser?) {
        _session.value = if (u == null) Session.SignedOut else Session.SignedIn(u, u.isEmailVerified)
        if (u == null) me.value = null else guestMode.value = false
    }

    /** School username rules (sign-in plan 1.6): no "@" means a school username. "rscott1" -> @babson.edu, "name-olin" -> name@olin.edu, "name-wellesley" -> name@wellesley.edu. With "@" it is used as typed. */
    fun fullEmail(input: String): String {
        val t = input.trim().lowercase()
        if (t.contains("@")) return t
        return when {
            t.endsWith("-olin") -> t.removeSuffix("-olin") + "@olin.edu"
            t.endsWith("-wellesley") -> t.removeSuffix("-wellesley") + "@wellesley.edu"
            else -> "$t@babson.edu"
        }
    }

    private fun friendly(e: Exception): BackendError = when ((e as? FirebaseAuthException)?.errorCode) {
        "ERROR_INVALID_CREDENTIAL", "ERROR_WRONG_PASSWORD", "ERROR_USER_NOT_FOUND", "ERROR_INVALID_EMAIL" -> BackendError("That email or password isn't right.", "BR-AUT-001")
        "ERROR_USER_DISABLED" -> BackendError("This account is turned off. Contact support.", "BR-AUT-002")
        "ERROR_TOO_MANY_REQUESTS" -> BackendError("Too many tries. Wait a few minutes and try again.", "BR-AUT-003")
        else -> if (e is BackendError) e else BackendError("Can't reach Babson Radio. Check your connection.", "BR-CLI-001")
    }

    suspend fun signIn(userOrEmail: String, password: String) {
        try { auth.signInWithEmailAndPassword(fullEmail(userOrEmail), password).await() }
        catch (e: Exception) { throw friendly(e) }
        PushRegistrar.registerCurrent()
        refreshMe()
    }

    /** Server creates the account (student for a school email, otherwise guest), then we sign in and send the verification email. */
    suspend fun signUp(first: String, last: String, userOrEmail: String, password: String, gradYear: String = "") {
        val email = fullEmail(userOrEmail)
        Net.post("/api/auth/signup", obj("firstName" to first.trim(), "lastName" to last.trim(), "email" to email, "password" to password, "gradYear" to gradYear, "agreed" to true), OkReply.serializer())
        try { auth.signInWithEmailAndPassword(email, password).await() }
        catch (e: Exception) { throw friendly(e) }
        runCatching { auth.currentUser?.sendEmailVerification()?.await() }
        PushRegistrar.registerCurrent()
        refreshMe()
    }

    suspend fun resendVerification() { try { auth.currentUser?.sendEmailVerification()?.await() } catch (e: Exception) { throw friendly(e) } }

    /** Reloads the user and returns true once the email is verified. */
    suspend fun checkVerified(): Boolean {
        val u = auth.currentUser ?: return false
        runCatching { u.reload().await(); u.getIdToken(true).await() }
        publish(auth.currentUser)
        return auth.currentUser?.isEmailVerified == true
    }

    suspend fun sendReset(userOrEmail: String) {
        try { auth.sendPasswordResetEmail(fullEmail(userOrEmail)).await() }
        catch (e: Exception) { if ((e as? FirebaseAuthException)?.errorCode != "ERROR_USER_NOT_FOUND") throw friendly(e) /* never reveal which emails exist */ }
    }

    suspend fun refreshMe() { me.value = runCatching { Net.get("/api/me", Me.serializer()) }.getOrNull() }

    fun signOut() { auth.signOut(); me.value = null }

    /** Delete account: server removes the data, then we re-authenticate-free sign out. Password re-entry is checked first (F9). */
    suspend fun deleteAccount(password: String) {
        val u = auth.currentUser ?: return
        val email = u.email ?: return
        try { u.reauthenticate(com.google.firebase.auth.EmailAuthProvider.getCredential(email, password)).await() }
        catch (e: Exception) { throw friendly(e) }
        Net.post("/api/me/delete", obj("confirm" to "DELETE"), OkReply.serializer())
        signOut()
    }
}

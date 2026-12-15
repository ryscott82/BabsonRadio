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

    /**
     * A8: a guest who is a student adds their school email (same steps as the site's lib/auth.ts addSchoolEmail): re-enter the
     * password, save the details on the server, then Firebase emails a confirmation link to the school address.
     */
    suspend fun addSchoolEmail(email: String, password: String, firstName: String, lastName: String, gradYear: String) {
        val u = auth.currentUser ?: throw BackendError("Sign in first.", "BR-AUTH-002", status = 401)
        val current = u.email ?: throw BackendError("Sign in first.", "BR-AUTH-002", status = 401)
        val school = fullEmail(email.trim()).lowercase()
        try { u.reauthenticate(com.google.firebase.auth.EmailAuthProvider.getCredential(current, password)).await() }
        catch (e: Exception) { throw BackendError("That password is not right.", "BR-AUTH-003", status = 400) }
        Net.post("/api/me/school-email", obj("email" to school, "firstName" to firstName.trim(), "lastName" to lastName.trim(), "gradYear" to gradYear), OkReply.serializer())
        try { u.verifyBeforeUpdateEmail(school).await() }
        catch (e: Exception) { throw BackendError("Could not send the link. Try again in a minute.", "BR-ACC-031", status = 503) }
    }

    /**
     * Google sign-in through Credential Manager, then Firebase. Only offered when app config auth.social is on and has a client id.
     * The server makes the profile on first /api/me (ensureProfile); a non-school Google account becomes a guest, as on the site.
     */
    suspend fun signInWithGoogle(activity: android.app.Activity, clientId: String) {
        val cm = androidx.credentials.CredentialManager.create(activity)
        val option = com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption.Builder(clientId).build()
        val req = androidx.credentials.GetCredentialRequest.Builder().addCredentialOption(option).build()
        val cred = try { cm.getCredential(activity, req).credential }
            catch (e: androidx.credentials.exceptions.GetCredentialCancellationException) { return }
            catch (e: Exception) { throw BackendError("Google sign-in isn't available on this phone.", "BR-AUTH-020", status = 503) }
        if (cred !is androidx.credentials.CustomCredential || cred.type != com.google.android.libraries.identity.googleid.GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL)
            throw BackendError("Google sign-in didn't work. Try email instead.", "BR-AUTH-021", status = 400)
        val token = com.google.android.libraries.identity.googleid.GoogleIdTokenCredential.createFrom(cred.data).idToken
        try { auth.signInWithCredential(com.google.firebase.auth.GoogleAuthProvider.getCredential(token, null)).await() }
        catch (e: Exception) { throw friendly(e) }
    }
}

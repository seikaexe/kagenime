package com.kagenime.app

import android.app.Activity
import androidx.activity.ComponentActivity
import androidx.activity.result.IntentSenderRequest
import androidx.activity.result.contract.ActivityResultContracts
import com.google.android.gms.auth.api.identity.AuthorizationRequest
import com.google.android.gms.auth.api.identity.Identity
import com.google.android.gms.common.api.ApiException
import com.google.android.gms.common.api.Scope
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject

// Register before the first Activity start. Only the native layer accesses Google.
internal class DeviceGoogle(private val host: ComponentActivity) {
    class Failure(message: String) : Exception(message)
    private val client by lazy { Identity.getAuthorizationClient(host) }
    private var pending: CompletableDeferred<String>? = null

    private fun fail(error: Exception): Failure {
        val message = when ((error as? ApiException)?.statusCode) {
            16, 12501 -> "Login dibatalkan"
            7 -> "Periksa koneksi internet lalu coba lagi"
            10 -> "Konfigurasi Google untuk versi aplikasi ini belum cocok"
            else -> "Google tidak dapat membuka akun, periksa Google Play Services"
        }
        return Failure(message)
    }

    private val select = host.registerForActivityResult(ActivityResultContracts.StartIntentSenderForResult()) { result ->
        val target = pending ?: return@registerForActivityResult
        if (result.resultCode != Activity.RESULT_OK || result.data == null) {
            target.completeExceptionally(Failure("Login dibatalkan"))
        } else {
            try {
                val access = client.getAuthorizationResultFromIntent(requireNotNull(result.data)).accessToken
                if (access.isNullOrBlank()) throw Failure("Google tidak mengembalikan profil")
                target.complete(access)
            } catch (e: Exception) {
                target.completeExceptionally(if (e is Failure) e else fail(e))
            }
        }
    }

    private suspend fun selectAccount(): String {
        if (pending != null) throw Failure("Pemilihan akun masih berlangsung")
        val request = AuthorizationRequest.builder()
            .setRequestedScopes(listOf(Scope("openid"), Scope("https://www.googleapis.com/auth/userinfo.email"),
                Scope("https://www.googleapis.com/auth/userinfo.profile")))
            .setPrompt(AuthorizationRequest.Prompt.SELECT_ACCOUNT)
            .build()
        val target = CompletableDeferred<String>()
        pending = target
        try {
            client.authorize(request)
                .addOnSuccessListener { result ->
                    if (pending !== target || !target.isActive) return@addOnSuccessListener
                    try {
                        if (result.hasResolution()) {
                            val intent = requireNotNull(result.pendingIntent)
                            select.launch(IntentSenderRequest.Builder(intent.intentSender).build())
                        } else {
                            target.complete(requireNotNull(result.accessToken))
                        }
                    } catch (e: Exception) {
                        target.completeExceptionally(fail(e))
                    }
                }
                .addOnFailureListener { target.completeExceptionally(fail(it)) }
                .addOnCanceledListener { target.completeExceptionally(Failure("Login dibatalkan")) }
            return withTimeoutOrNull(180000L) { target.await() }
                ?: throw Failure("Waktu login habis, coba lagi")
        } finally {
            target.cancel()
            pending = null
        }
    }

    // The OAuth grant only reads the selected Google profile on this phone.
    // It is never presented to Kagenime as proof of a remote identity.
    suspend fun profile(http: OkHttpClient): JSONObject {
        val access = selectAccount()
        return withContext(Dispatchers.IO) {
            val req = Request.Builder().url("https://openidconnect.googleapis.com/v1/userinfo")
                .header("Authorization", "Bearer " + access).header("Accept","application/json").build()
            http.newCall(req).execute().use { reply ->
                if (!reply.isSuccessful) throw Failure("Google tidak dapat memverifikasi akun ini")
                val info = JSONObject(reply.body?.string() ?: "{}")
                if (!info.optBoolean("email_verified") || info.optString("sub").isBlank() || info.optString("email").isBlank())
                    throw Failure("Gunakan akun Google dengan email terverifikasi")
                info
            }
        }
    }
}

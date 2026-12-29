package com.kagenime.app

import android.app.Activity
import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import kotlinx.coroutines.*
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.HttpUrl.Companion.toHttpUrl
import org.json.JSONObject
import java.security.KeyStore
import java.util.concurrent.TimeUnit
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

// Only the origin-checked top-level Tauri document can invoke these operations.
// Google ID tokens and bearer sessions never enter WebView storage or JS responses.
internal class KagenimeAccount(private val host: Activity) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val prefs = host.getSharedPreferences("kagenime.session.v1", Context.MODE_PRIVATE)
    private val http = OkHttpClient.Builder().followRedirects(false).followSslRedirects(false)
        .connectTimeout(10, TimeUnit.SECONDS).readTimeout(30, TimeUnit.SECONDS)
        .callTimeout(35, TimeUnit.SECONDS).build()
    private val credentials by lazy { CredentialManager.create(host) }
    private val key by lazy {
        val alias = "kagenime.session.v1"
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        store.getKey(alias, null) as? SecretKey ?: KeyGenerator.getInstance("AES","AndroidKeyStore").run {
            init(KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build())
            generateKey()
        }
    }
    private fun save(origin: String, token: String) {
        val c = Cipher.getInstance("AES/GCM/NoPadding")
        c.init(Cipher.ENCRYPT_MODE, key)
        c.updateAAD(origin.toByteArray())
        val encrypted = c.iv + c.doFinal(token.toByteArray())
        check(prefs.edit().putString(origin, Base64.encodeToString(encrypted, Base64.NO_WRAP)).commit())
    }
    private fun read(origin: String): String? {
        val saved = prefs.getString(origin, null) ?: return null
        return runCatching {
            val raw = Base64.decode(saved, Base64.NO_WRAP)
            val c = Cipher.getInstance("AES/GCM/NoPadding")
            c.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, raw, 0, 12))
            c.updateAAD(origin.toByteArray())
            String(c.doFinal(raw, 12, raw.size - 12), Charsets.UTF_8)
        }.getOrElse { prefs.edit().remove(origin).apply(); null }
    }
    private fun forget(origin: String) {
        prefs.edit().remove(origin).remove(origin + "#profile").apply()
    }
    // Previously authenticated devices can still open downloads during a network outage.
    private fun remember(origin: String, result: JSONObject): JSONObject {
        val account = result.optJSONObject("account") ?: return result
        val cache = JSONObject().put("until", System.currentTimeMillis() + 86400000L).put("account", account)
        save(origin + "#profile", cache.toString())
        return result
    }
    private suspend fun restore(origin: String, token: String): JSONObject {
        return try {
            remember(origin, request(origin, "me", token))
        } catch (error: java.io.IOException) {
            val cached = read(origin + "#profile")?.let { JSONObject(it) } ?: throw error
            if (cached.optLong("until") <= System.currentTimeMillis() || read(origin) != token) throw error
            cached.getJSONObject("account").put("admin", false)
            cached.put("offline", true)
        }
    }
    private class Notice(message: String) : Exception(message)
    private suspend fun request(origin: String, path: String, token: String? = null, body: JSONObject? = null): JSONObject =
        withContext(Dispatchers.IO) {
            val req = Request.Builder().url(origin + "/v1/" + path).header("Accept","application/json")
            if (token != null) req.header("Authorization", "Bearer " + token)
            if (body != null) req.post(body.toString().toRequestBody("application/json".toMediaType()))
            http.newCall(req.build()).execute().use { response ->
                if (response.code == 401 && token != null) {
                    if (read(origin) == token) forget(origin)
                    throw Notice("Sesi berakhir, masuk kembali")
                }
                if (response.code == 409) throw Notice(if (path == "social") "Nama clan sudah digunakan" else "Username sudah digunakan")
                if (response.code == 429) throw Notice("Tunggu sebentar sebelum mencoba lagi")
                if (!response.isSuccessful) throw Notice("Permintaan ditolak server (" + response.code + ")")
                JSONObject(response.body?.string() ?: "{}")
            }
        }
    internal fun runAction(method: String, call: NativeModule.PluginCall) {
        scope.launch {
            try {
                val url = call.getString("server", "").toHttpUrl()
                if (!url.isHttps || url.username.isNotEmpty() || url.password.isNotEmpty() ||
                    url.query != null || url.fragment != null || url.encodedPath != "/") throw Notice("Alamat server HTTPS tidak valid")
                val origin = url.toString().trimEnd('/')
                val token = read(origin)
                val result = when (method) {
                    "accountLogin" -> {
                        val setup = request(origin,"challenge",body=JSONObject())
                        val option = GetSignInWithGoogleOption.Builder(setup.getString("clientId"))
                            .setNonce(setup.getString("nonce")).build()
                        val req = GetCredentialRequest.Builder().addCredentialOption(option).build()
                        val credential = credentials.getCredential(host,req).credential
                        val google = GoogleIdTokenCredential.createFrom(credential.data)
                        val data = request(origin,"google",body=JSONObject().put("idToken",google.idToken)
                            .put("nonce",setup.getString("nonce")))
                        forget(origin)
                        save(origin,data.getString("token"))
                        data.remove("token")
                        remember(origin, data)
                    }
                    "accountLogout" -> {
                        forget(origin)
                        runCatching { credentials.clearCredentialState(ClearCredentialStateRequest()) }
                        var revoked = true
                        if (token != null) revoked = runCatching { request(origin,"logout",token,JSONObject()) }.isSuccess
                        JSONObject().put("revoked",revoked)
                    }
                    "accountState" -> if (token == null) JSONObject() else restore(origin,token)
                    else -> {
                        if (token == null) throw Notice("Sesi berakhir, masuk kembali")
                        when (method) {
                            "accountProfile" -> remember(origin,request(origin,"profile",token,call.getObject("profile") ?: JSONObject()))
                            "findUsers" -> request(origin,"users",token,JSONObject()
                                .put("query",call.getString("query","")).put("limit",call.getInt("limit",12)).put("uid",call.getString("uid","")))
                            "libraryRead" -> request(origin,"library",token)
                            "librarySave" -> request(origin,"library",token,JSONObject().put("payload",call.getObject("payload")))
                            "social" -> request(origin,"social",token,call.getObject("data") ?: JSONObject())
                            else -> throw Notice("Operasi tidak dikenal")
                        }
                    }
                }
                call.resolve(result)
            } catch (e: GetCredentialCancellationException) {
                call.reject("Login dibatalkan")
            } catch (e: Notice) {
                call.reject(e.message)
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                call.reject("Tidak bisa terhubung, periksa jaringan dan konfigurasi akun Google")
            }
        }
    }
    fun close() {
        scope.cancel()
        http.dispatcher.cancelAll()
        http.connectionPool.evictAll()
    }
}

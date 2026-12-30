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
import java.security.MessageDigest
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import org.json.JSONObject
import java.security.KeyStore
import java.util.concurrent.TimeUnit
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

// Only the origin-checked top-level Tauri document can invoke these operations.
// Google ID tokens and bearer sessions never enter WebView storage or JS responses.
internal class KagenimeAccount(private val host: Activity, private val google: DeviceGoogle) {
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
    // Local sessions are separate from both the server namespace and synced collections.
    private val localKey = "device.google.session"
    private fun deviceState(): JSONObject {
        val state = read(localKey)?.let { JSONObject(it) } ?: return JSONObject()
        if (state.optLong("until") <= System.currentTimeMillis()) {
            forget(localKey)
            return JSONObject()
        }
        val uid = state.getString("uid")
        val account = read("device.profile." + uid)?.let { JSONObject(it) } ?: return JSONObject()
        return JSONObject().put("account", account)
    }

    private suspend fun deviceAction(method: String, call: NativeModule.PluginCall): JSONObject {
        return when (method) {
            "accountLogin" -> {
                val info = google.profile(http)
                val hash = MessageDigest.getInstance("SHA-256").digest(("kagenime:" + info.getString("sub")).toByteArray())
                val uid = hash.joinToString("") { "%02x".format(it) }.take(32)
                val legacyName = "kage_" + uid.take(12)
                val fromGoogle = info.getString("email").substringBefore('@').substringBefore('+')
                    .lowercase(Locale.ROOT).replace(Regex("[^a-z0-9_]"), "").take(24)
                val username = fromGoogle.ifEmpty { legacyName }.padEnd(3, '_')
                val profileKey = "device.profile." + uid
                val created = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US).apply {
                    timeZone = TimeZone.getTimeZone("UTC")
                }.format(Date())
                val account = read(profileKey)?.let { JSONObject(it) } ?: run {
                    val photo = info.optString("picture").takeIf { it.startsWith("https://lh3.googleusercontent.com/") }
                    val profile = JSONObject()
                        .put("nickname", info.optString("name").trim().ifEmpty { "Kagenime" }.take(30))
                        .put("username", username)
                        .put("avatar", photo ?: "/cid.webp")
                    JSONObject().put("uid", uid).put("created", created).put("profile", profile)
                }
                val profile = account.getJSONObject("profile")
                if (profile.optString("username").let { it.isBlank() || it == legacyName }) {
                    profile.put("username", username)
                }
                account.put("admin", info.getString("email").equals("kagenimeofficial@gmail.com", ignoreCase = true))
                save(profileKey, account.toString())
                save(localKey, JSONObject().put("uid", uid).put("until", System.currentTimeMillis() + 30L * 86400000L).toString())
                JSONObject().put("account", account)
            }
            "accountState" -> deviceState()
            "accountProfile" -> {
                val state = deviceState()
                val account = state.optJSONObject("account") ?: throw Notice("Sesi berakhir, masuk kembali")
                val profile = call.getObject("profile") ?: throw Notice("Profil tidak valid")
                if (profile.toString().length > 256000) throw Notice("Pilih gambar yang lebih kecil")
                if (!profile.optString("username").matches(Regex("[a-z0-9_]{3,24}"))) throw Notice("Username tidak valid")
                account.put("profile", profile)
                save("device.profile." + account.getString("uid"), account.toString())
                state
            }
            "accountLogout" -> {
                check(prefs.edit().remove(localKey).commit())
                runCatching { credentials.clearCredentialState(ClearCredentialStateRequest()) }
                JSONObject().put("revoked", true)
            }
            else -> throw Notice("Layanan komunitas belum terhubung")
        }
    }

    internal fun runAction(method: String, call: NativeModule.PluginCall) {
        scope.launch {
            try {
                val origin = ACCOUNT_ORIGIN
                if (origin.isEmpty()) {
                    call.resolve(deviceAction(method, call))
                    return@launch
                }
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
            } catch (e: DeviceGoogle.Failure) {
                call.reject(e.message)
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

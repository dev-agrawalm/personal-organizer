package com.manav.quests

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

/** Same publishable settings as the web app (src/config.ts). Row-level security keeps data private. */
object SupabaseConfig {
    const val URL = "https://xeiygbgfvfosewxdahws.supabase.co"
    const val KEY = "sb_publishable_eTzyT8VQN5yXRrGfbSk_fA_To4MdBOM"
}

class AuthException(message: String) : IOException(message)

data class AuthSession(val accessToken: String, val refreshToken: String, val userId: String, val email: String, val expiresAt: Long)

/** Minimal Supabase client: password sign-in, token refresh, and the app_state row. */
class Supabase(private val ctx: Context) {
    private val prefs = ctx.getSharedPreferences("auth", Context.MODE_PRIVATE)

    var session: AuthSession?
        get() {
            val t = prefs.getString("access", null) ?: return null
            return AuthSession(t, prefs.getString("refresh", "")!!, prefs.getString("uid", "")!!, prefs.getString("email", "")!!, prefs.getLong("exp", 0))
        }
        set(s) {
            prefs.edit().apply {
                if (s == null) clear()
                else putString("access", s.accessToken).putString("refresh", s.refreshToken).putString("uid", s.userId)
                    .putString("email", s.email).putLong("exp", s.expiresAt)
            }.apply()
        }

    suspend fun signIn(email: String, password: String): AuthSession {
        val body = JSONObject().put("email", email).put("password", password)
        return saveAuth(request("POST", "/auth/v1/token?grant_type=password", body.toString(), token = null))
    }

    fun signOut() {
        session = null
    }

    private suspend fun freshSession(): AuthSession {
        val s = session ?: throw AuthException("Not signed in")
        if (System.currentTimeMillis() / 1000 < s.expiresAt - 60) return s
        val body = JSONObject().put("refresh_token", s.refreshToken)
        return try {
            saveAuth(request("POST", "/auth/v1/token?grant_type=refresh_token", body.toString(), token = null))
        } catch (e: AuthException) {
            session = null
            throw e
        }
    }

    private fun saveAuth(res: String): AuthSession {
        val o = JSONObject(res)
        val user = o.getJSONObject("user")
        val s = AuthSession(
            o.getString("access_token"),
            o.getString("refresh_token"),
            user.getString("id"),
            user.optString("email"),
            o.optLong("expires_at", System.currentTimeMillis() / 1000 + o.optLong("expires_in", 3600)),
        )
        session = s
        return s
    }

    suspend fun fetchState(): AppState? {
        val s = freshSession()
        val res = request("GET", "/rest/v1/app_state?select=data,updated_at&user_id=eq.${s.userId}", null, s.accessToken)
        val arr = JSONArray(res)
        if (arr.length() == 0) return null
        return AppState(arr.getJSONObject(0).getJSONObject("data"))
    }

    suspend fun pushState(state: AppState) {
        val s = freshSession()
        val row = JSONObject().put("user_id", s.userId).put("data", state.json).put("updated_at", state.updatedAt)
        request("POST", "/rest/v1/app_state", row.toString(), s.accessToken, prefer = "resolution=merge-duplicates,return=minimal")
    }

    private suspend fun request(method: String, path: String, body: String?, token: String?, prefer: String? = null): String =
        withContext(Dispatchers.IO) {
            val c = URL(SupabaseConfig.URL + path).openConnection() as HttpURLConnection
            try {
                c.requestMethod = method
                c.connectTimeout = 15_000
                c.readTimeout = 15_000
                c.setRequestProperty("apikey", SupabaseConfig.KEY)
                c.setRequestProperty("Authorization", "Bearer ${token ?: SupabaseConfig.KEY}")
                c.setRequestProperty("Content-Type", "application/json")
                prefer?.let { c.setRequestProperty("Prefer", it) }
                if (body != null) {
                    c.doOutput = true
                    c.outputStream.use { it.write(body.toByteArray()) }
                }
                val code = c.responseCode
                val text = (if (code < 400) c.inputStream else c.errorStream)?.bufferedReader()?.use { it.readText() } ?: ""
                if (code >= 400) {
                    val msg = runCatching { JSONObject(text).let { it.optString("msg").ifEmpty { it.optString("error_description").ifEmpty { it.optString("message") } } } }
                        .getOrNull().orEmpty().ifEmpty { "HTTP $code" }
                    if (code == 400 || code == 401) throw AuthException(msg) else throw IOException(msg)
                }
                text
            } finally {
                c.disconnect()
            }
        }
}

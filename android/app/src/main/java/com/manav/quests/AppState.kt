package com.manav.quests

import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.LocalDate
import java.util.UUID

/**
 * The web app's AppData JSON. We keep the raw object so fields this app doesn't know about
 * survive a round trip, and only read/append what the widget needs.
 */
class AppState(val json: JSONObject) {
    val quests: List<Quest> by lazy {
        val arr = json.optJSONArray("quests") ?: JSONArray()
        (0 until arr.length()).map { i ->
            val o = arr.getJSONObject(i)
            Quest(
                id = o.getString("id"),
                name = o.optString("name"),
                emoji = o.optString("emoji", "⭐"),
                target = o.optInt("target", 1),
                every = o.optInt("every", 1),
                unit = o.optString("unit", "week"),
                reward = o.optString("reward", ""),
                minutes = o.optInt("minutes", 0).takeIf { it > 0 },
                active = o.optBoolean("active", true),
                createdAt = LocalDate.parse(o.optString("createdAt", "2000-01-01").take(10)),
            )
        }
    }

    val completions: List<Completion> by lazy {
        val arr = json.optJSONArray("completions") ?: JSONArray()
        (0 until arr.length()).mapNotNull { i ->
            val o = arr.getJSONObject(i)
            runCatching { Completion(o.getString("questId"), Instant.parse(o.getString("at"))) }.getOrNull()
        }
    }

    val rewards: List<String> by lazy {
        val arr = json.optJSONArray("rewards") ?: JSONArray()
        (0 until arr.length()).map { arr.getString(it) }
    }

    val updatedAt: Long get() = json.optLong("updatedAt", 0)

    /** A copy with one more completion, stamped as the newest edit. */
    fun withCompletion(questId: String, at: Instant, nowMs: Long): AppState {
        val copy = JSONObject(json.toString())
        val arr = copy.optJSONArray("completions") ?: JSONArray().also { copy.put("completions", it) }
        arr.put(
            JSONObject()
                .put("id", UUID.randomUUID().toString().replace("-", "").take(12))
                .put("questId", questId)
                .put("at", at.truncatedTo(java.time.temporal.ChronoUnit.MILLIS).toString()),
        )
        copy.put("updatedAt", nowMs)
        return AppState(copy)
    }

    override fun toString(): String = json.toString()

    companion object {
        fun parse(s: String) = AppState(JSONObject(s))
    }
}

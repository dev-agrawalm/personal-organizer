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
data class PlanBlock(val id: String, val date: LocalDate, val start: String, val questId: String, val minutes: Int, val done: Boolean)

data class DayTask(val id: String, val date: LocalDate, val title: String, val start: String?, val done: Boolean)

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

    /** One-off tasks for a specific day (web app: DayTask). */
    val tasks: List<DayTask> by lazy {
        val arr = json.optJSONArray("tasks") ?: JSONArray()
        (0 until arr.length()).map { i ->
            val o = arr.getJSONObject(i)
            DayTask(o.getString("id"), LocalDate.parse(o.getString("date")), o.optString("title"), o.optString("start").ifEmpty { null }, o.optBoolean("done"))
        }
    }

    val blocks: List<PlanBlock> by lazy {
        val arr = json.optJSONArray("blocks") ?: JSONArray()
        (0 until arr.length()).mapNotNull { i ->
            val o = arr.getJSONObject(i)
            runCatching {
                PlanBlock(o.getString("id"), LocalDate.parse(o.getString("date")), o.optString("start"), o.getString("questId"), o.optInt("minutes"), o.optBoolean("done"))
            }.getOrNull()
        }
    }

    /** A copy with a planned block marked done and its session logged, stamped as the newest edit. */
    fun withBlockCompleted(blockId: String, at: Instant, nowMs: Long): AppState {
        val block = blocks.firstOrNull { it.id == blockId } ?: return this
        val next = withCompletion(block.questId, at, nowMs, blockId)
        val arr = next.json.getJSONArray("blocks")
        for (i in 0 until arr.length()) {
            val o = arr.getJSONObject(i)
            if (o.getString("id") == blockId) o.put("done", true)
        }
        return AppState(next.json)
    }

    fun tasksOn(day: LocalDate): List<DayTask> = tasks.filter { it.date == day }.sortedBy { it.start ?: "99" }

    /** A copy with one day task's done flag flipped, stamped as the newest edit. */
    fun withTaskToggled(taskId: String, nowMs: Long): AppState {
        val copy = JSONObject(json.toString())
        val arr = copy.optJSONArray("tasks") ?: return this
        for (i in 0 until arr.length()) {
            val o = arr.getJSONObject(i)
            if (o.getString("id") == taskId) o.put("done", !o.optBoolean("done"))
        }
        copy.put("updatedAt", nowMs)
        return AppState(copy)
    }

    val rewards: List<String> by lazy {
        val arr = json.optJSONArray("rewards") ?: JSONArray()
        (0 until arr.length()).map { arr.getString(it) }
    }

    val updatedAt: Long get() = json.optLong("updatedAt", 0)

    /** A copy with one more completion, stamped as the newest edit. */
    fun withCompletion(questId: String, at: Instant, nowMs: Long, blockId: String? = null): AppState {
        val copy = JSONObject(json.toString())
        val arr = copy.optJSONArray("completions") ?: JSONArray().also { copy.put("completions", it) }
        arr.put(
            JSONObject()
                .put("id", UUID.randomUUID().toString().replace("-", "").take(12))
                .put("questId", questId)
                .put("at", at.truncatedTo(java.time.temporal.ChronoUnit.MILLIS).toString())
                .apply { if (blockId != null) put("blockId", blockId) },
        )
        copy.put("updatedAt", nowMs)
        return AppState(copy)
    }

    override fun toString(): String = json.toString()

    companion object {
        fun parse(s: String) = AppState(JSONObject(s))
    }
}

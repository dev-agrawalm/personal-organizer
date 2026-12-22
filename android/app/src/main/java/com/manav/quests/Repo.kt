package com.manav.quests

import android.content.Context
import java.time.Instant
import java.time.LocalDate

/** Cached app state for the widget, plus the one write it makes: logging a session. */
class Repo(private val ctx: Context) {
    val api = Supabase(ctx)
    private val prefs = ctx.getSharedPreferences("cache", Context.MODE_PRIVATE)

    val cached: AppState?
        get() = prefs.getString("state", null)?.let { runCatching { AppState.parse(it) }.getOrNull() }

    var lastError: String?
        get() = prefs.getString("error", null)
        private set(v) = prefs.edit().putString("error", v).apply()

    /** A message to show once on the widget, e.g. a reward. */
    var banner: String?
        get() = prefs.getString("banner", null)
        set(v) = prefs.edit().putString("banner", v).putLong("bannerAt", System.currentTimeMillis()).apply()

    val bannerFresh: Boolean get() = System.currentTimeMillis() - prefs.getLong("bannerAt", 0) < 30 * 60_000

    private fun save(s: AppState) = prefs.edit().putString("state", s.toString()).apply()

    suspend fun refresh(): AppState? = try {
        val s = api.fetchState()
        if (s != null && s.updatedAt >= (cached?.updatedAt ?: 0)) save(s)
        lastError = null
        cached
    } catch (e: Exception) {
        lastError = if (e is AuthException) "Sign in again in the Quests app" else "Offline, showing saved data"
        cached
    }

    /** Logs a session for [questId]: always against the freshest cloud copy, so web edits aren't lost. */
    suspend fun complete(questId: String) = log(questId, null)

    /** Completes a planned block: logs its quest's session and marks the block done. */
    suspend fun completeBlock(blockId: String) {
        val base = runCatching { api.fetchState() }.getOrNull() ?: cached ?: return
        val block = base.blocks.firstOrNull { it.id == blockId && !it.done } ?: return
        log(block.questId, blockId, base)
    }

    private suspend fun log(questId: String, blockId: String?, fetched: AppState? = null) {
        val base = fetched ?: runCatching { api.fetchState() }.getOrNull() ?: cached ?: return
        val now = Instant.now()
        val today = LocalDate.now()
        val before = base.quests.firstOrNull { it.id == questId }?.let { questStatus(it, base.completions, today) } ?: return
        val stamp = maxOf(System.currentTimeMillis(), base.updatedAt + 1)
        val next = if (blockId != null) base.withBlockCompleted(blockId, now, stamp) else base.withCompletion(questId, now, stamp)
        save(next)
        val after = questStatus(before.quest, next.completions, today)
        val q = before.quest
        banner = if (!before.complete && after.complete) "🎉 ${q.name} goal met! ${pickReward(next, q.reward)}"
        else "${q.emoji} ${after.done}/${after.target} ${periodLabel(q)}"
        try {
            api.pushState(next)
            lastError = null
        } catch (e: Exception) {
            lastError = "Couldn't sync, will retry"
            SyncWorker.retryPush(ctx)
        }
    }

    /** Ticks a one-off day task on or off. */
    suspend fun toggleTask(taskId: String) {
        val base = runCatching { api.fetchState() }.getOrNull() ?: cached ?: return
        val next = base.withTaskToggled(taskId, maxOf(System.currentTimeMillis(), base.updatedAt + 1))
        save(next)
        try {
            api.pushState(next)
            lastError = null
        } catch (e: Exception) {
            lastError = "Couldn't sync, will retry"
            SyncWorker.retryPush(ctx)
        }
    }

    /** Push the cached copy if it is newer than the cloud (after an offline completion). */
    suspend fun pushPending() {
        val local = cached ?: return
        val remote = api.fetchState()
        if (remote == null || local.updatedAt > remote.updatedAt) api.pushState(local)
    }

    private fun pickReward(s: AppState, custom: String): String =
        custom.ifBlank { s.rewards.randomOrNull() ?: "Nice work!" }
}

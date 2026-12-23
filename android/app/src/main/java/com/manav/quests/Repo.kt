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
        cached?.let { sendRewards(it, null) }
        cached
    } catch (e: Exception) {
        lastError = if (e is AuthException) "Sign in again in the Quests app" else "Offline, showing saved data"
        cached
    }

    /** The last logged session, offered as Undo on the widget. */
    var undoId: String?
        get() = prefs.getString("undo", null)
        set(v) = prefs.edit().putString("undo", v).apply()

    /**
     * Applies [change] to the freshest cloud copy (so web edits aren't lost), saves it here and pushes it.
     * Returns the base and result, or null if nothing changed.
     */
    private suspend fun edit(change: (base: AppState, stamp: Long) -> AppState): Pair<AppState, AppState>? {
        val base = runCatching { api.fetchState() }.getOrNull() ?: cached ?: return null
        val next = change(base, maxOf(System.currentTimeMillis(), base.updatedAt + 1))
        if (next === base) return null
        save(next)
        try {
            api.pushState(next)
            lastError = null
        } catch (e: Exception) {
            lastError = "Couldn't sync, will retry"
            SyncWorker.retryPush(ctx)
        }
        return base to next
    }

    /** Logs a session for [questId]. */
    suspend fun complete(questId: String) = log(questId, null)

    /** Completes a planned block: logs its quest's session and marks the block done. */
    suspend fun completeBlock(blockId: String) {
        val block = (runCatching { api.fetchState() }.getOrNull() ?: cached)?.blocks?.firstOrNull { it.id == blockId && !it.done } ?: return
        log(block.questId, blockId)
    }

    private suspend fun log(questId: String, blockId: String?) {
        val today = LocalDate.now()
        val id = AppState.newId()
        val (base, next) = edit { base, stamp ->
            if (base.quests.none { it.id == questId }) base
            else if (blockId != null) base.withBlockCompleted(blockId, Instant.now(), stamp, id)
            else base.withCompletion(questId, Instant.now(), stamp, id = id)
        } ?: return
        val q = base.quests.first { it.id == questId }
        val before = questStatus(q, base.completions, today)
        val after = questStatus(q, next.completions, today)
        undoId = id
        // Remember goals already met before this tap, so the first tap after installing still notifies.
        if (!prefs.getBoolean("goalsInit", false)) sendRewards(base, null)
        val reward = if (!before.complete && after.complete) pickReward(next, q.reward) else null
        banner = when {
            reward == null -> "${q.emoji} ${after.done}/${after.target} ${periodLabel(q)}"
            RewardNotifier.canNotify(ctx) -> "🎉 ${q.name} goal met! Reward sent as a notification."
            else -> "🎉 ${q.name} goal met! 🎁 $reward (turn on notifications: open the Quests app)"
        }
        sendRewards(next, id, reward?.let { q.id to it })
    }

    suspend fun undoLast() {
        undo(undoId ?: return)
    }

    /** Takes back the quest's latest session, so a completed quest becomes active again. */
    suspend fun markIncomplete(questId: String) {
        val state = runCatching { api.fetchState() }.getOrNull() ?: cached ?: return
        undo(state.latestCompletionId(questId) ?: return)
    }

    suspend fun undo(completionId: String) {
        val (_, next) = edit { base, stamp -> base.withoutCompletion(completionId, stamp) } ?: return
        if (undoId == completionId) undoId = null
        banner = "Undone"
        sendRewards(next, null)
    }

    /**
     * Sends a reward notification for every goal newly met in [state], once per goal, whether the
     * session was logged here or on the web. [undoCompletionId] is the session just logged on this phone.
     */
    private fun sendRewards(state: AppState, undoCompletionId: String?, chosen: Pair<String, String>? = null) {
        val today = LocalDate.now()
        val previous = if (prefs.getBoolean("goalsInit", false)) prefs.getStringSet("goals", emptySet())!! else null
        val check = checkGoals(state, today, previous)
        prefs.edit().putStringSet("goals", check.notified).putBoolean("goalsInit", true).apply()
        for (q in check.newlyMet) RewardNotifier.notify(ctx, q, chosen?.takeIf { it.first == q.id }?.second ?: pickReward(state, q.reward), today, undoCompletionId)
    }

    /** Ticks a one-off day task on or off. */
    suspend fun toggleTask(taskId: String) {
        edit { base, stamp -> base.withTaskToggled(taskId, stamp) }
    }

    /** Adds one instance of a quest to today's plan. */
    suspend fun togglePlanned(questId: String) {
        edit { base, stamp -> base.withQuestPlanToggled(questId, LocalDate.now(), stamp) }
    }

    suspend fun addTask(title: String, day: LocalDate, start: String?) {
        edit { base, stamp -> base.withTaskAdded(title, day, start, stamp) }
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

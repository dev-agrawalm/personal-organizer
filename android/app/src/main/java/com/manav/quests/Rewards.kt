package com.manav.quests

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import java.time.LocalDate

/** Identifies one goal: a quest in one period. A reward is sent once per key. */
fun goalKey(q: Quest, on: LocalDate): String = "${q.id}:${periodOf(q, on).start}"

data class GoalCheck(val newlyMet: List<Quest>, val notified: Set<String>)

/**
 * Which quests have newly met their goal since we last looked, wherever the session was logged.
 * [notified] null means first run: remember what's already met without notifying.
 * A goal that's no longer met in the current period (e.g. its session was undone) is forgotten,
 * so meeting it again sends a new reward.
 */
fun checkGoals(state: AppState, today: LocalDate, notified: Set<String>?): GoalCheck {
    val statuses = allStatuses(state.quests, state.completions, today)
    val metKeys = statuses.filter { it.complete }.associateBy { goalKey(it.quest, today) }
    if (notified == null) return GoalCheck(emptyList(), metKeys.keys)
    val currentKeys = statuses.map { goalKey(it.quest, today) }.toSet()
    val kept = notified - (currentKeys - metKeys.keys)
    val newly = metKeys.filterKeys { it !in kept }.values.map { it.quest }
    return GoalCheck(newly, kept + metKeys.keys)
}

object RewardNotifier {
    private const val CHANNEL = "rewards"
    const val EXTRA_COMPLETION = "completionId"
    const val EXTRA_NOTIFICATION = "notificationId"

    /** Whether a reward notification would actually show (permission granted and not blocked in settings). */
    fun canNotify(ctx: Context): Boolean {
        if (Build.VERSION.SDK_INT >= 33 && ctx.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return false
        val nm = ctx.getSystemService(NotificationManager::class.java)
        if (!nm.areNotificationsEnabled()) return false
        return nm.getNotificationChannel(CHANNEL)?.importance != NotificationManager.IMPORTANCE_NONE
    }

    fun ensureChannel(ctx: Context) {
        val nm = ctx.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CHANNEL, "Rewards", NotificationManager.IMPORTANCE_HIGH).apply {
            description = "A reward when you meet a quest's goal"
        })
    }

    /** [undoCompletionId]: the session that met the goal, if it was logged on this phone (offers Undo). */
    /** What happened to the last reward, shown in the Quests app to help diagnose missing notifications. */
    fun lastStatus(ctx: Context): String? = ctx.getSharedPreferences("cache", Context.MODE_PRIVATE).getString("rewardStatus", null)

    private fun record(ctx: Context, msg: String) {
        val time = java.time.LocalTime.now().withNano(0).withSecond(0)
        ctx.getSharedPreferences("cache", Context.MODE_PRIVATE).edit().putString("rewardStatus", "$time: $msg").apply()
    }

    fun notify(ctx: Context, q: Quest, reward: String, today: LocalDate, undoCompletionId: String?) {
        try {
            post(ctx, q, reward, today, undoCompletionId)
        } catch (e: Exception) {
            record(ctx, "couldn't show the ${q.name} reward (${e.javaClass.simpleName}: ${e.message})")
        }
    }

    private fun post(ctx: Context, q: Quest, reward: String, today: LocalDate, undoCompletionId: String?) {
        ensureChannel(ctx)
        if (!canNotify(ctx)) {
            record(ctx, "${q.name} reward not shown because notifications are off")
            return
        }
        val id = goalKey(q, today).hashCode()
        val open = PendingIntent.getActivity(
            ctx, id, ctx.packageManager.getLaunchIntentForPackage(ctx.packageName) ?: Intent(), PendingIntent.FLAG_IMMUTABLE,
        )
        val b = android.app.Notification.Builder(ctx, CHANNEL)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle("🎉 ${q.emoji} ${q.name}: goal met!")
            .setContentText("🎁 $reward")
            .setStyle(android.app.Notification.BigTextStyle().bigText("🎁 $reward"))
            .setContentIntent(open)
            .setAutoCancel(true)
        if (undoCompletionId != null) {
            val undo = PendingIntent.getBroadcast(
                ctx, id,
                Intent(ctx, UndoReceiver::class.java).putExtra(EXTRA_COMPLETION, undoCompletionId).putExtra(EXTRA_NOTIFICATION, id),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
            )
            b.addAction(android.app.Notification.Action.Builder(null, "Undo (tapped by mistake)", undo).build())
        }
        ctx.getSystemService(NotificationManager::class.java).notify(id, b.build())
        record(ctx, "sent the ${q.name} reward")
    }
}

/** The notification's Undo: takes back the session that met the goal. */
class UndoReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val completion = intent.getStringExtra(RewardNotifier.EXTRA_COMPLETION) ?: return
        context.getSystemService(NotificationManager::class.java).cancel(intent.getIntExtra(RewardNotifier.EXTRA_NOTIFICATION, 0))
        val pending = goAsync()
        CoroutineScope(Dispatchers.IO).launch {
            try {
                Repo(context).undo(completion)
                QuestWidget.redraw(context)
            } finally {
                pending.finish()
            }
        }
    }
}

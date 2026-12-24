package com.manav.quests

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.action.Action
import androidx.glance.action.ActionParameters
import androidx.glance.action.actionParametersOf
import androidx.glance.action.actionStartActivity
import androidx.glance.appwidget.action.actionStartActivity as actionStartIntent
import androidx.glance.action.clickable
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.action.ActionCallback
import androidx.glance.appwidget.action.actionRunCallback
import androidx.glance.appwidget.cornerRadius
import androidx.glance.appwidget.lazy.LazyColumn
import androidx.glance.appwidget.lazy.items
import androidx.glance.appwidget.provideContent
import androidx.glance.appwidget.state.updateAppWidgetState
import androidx.glance.background
import androidx.glance.color.ColorProvider
import androidx.glance.currentState
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.padding
import androidx.glance.layout.size
import androidx.glance.layout.width
import androidx.glance.state.GlanceStateDefinition
import androidx.glance.state.PreferencesGlanceStateDefinition
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextDecoration
import androidx.glance.text.TextStyle
import androidx.glance.unit.ColorProvider as GlanceColor
import java.time.LocalDate
import java.time.format.DateTimeFormatter

const val REWARD_SENT = "Reward sent as a notification."
const val WEB_URL = "https://personal-organizer-seven.vercel.app/"

private fun c(color: Color): GlanceColor = ColorProvider(day = color, night = color)
private val Bg = c(Color(0xFF1F1C30))
private val Row2 = c(Color(0xFF2A2640))
private val Ink = c(Color(0xFFECE9FF))
private val Muted = c(Color(0xFF9B96B8))
private val Gold = c(Color(0xFFF5C451))
private val Accent = c(Color(0xFF7D6CF5))
private val White = c(Color.White)
private val GoldDim = c(Color(0xFF6B5420))

private val VERSION = longPreferencesKey("v")
private val QUEST_ID = ActionParameters.Key<String>("questId")
private val TASK_ID = ActionParameters.Key<String>("taskId")
private val BLOCK_ID = ActionParameters.Key<String>("blockId")
private val VIEW_PARAM = ActionParameters.Key<String>("view")
private val VIEW = stringPreferencesKey("view")
private const val VIEW_QUESTS = "quests"
private const val VIEW_PLAN = "plan"

private fun longDate(d: LocalDate) = d.format(DateTimeFormatter.ofPattern("EEEE, MMMM d"))
private fun shortDate(d: LocalDate) = d.format(DateTimeFormatter.ofPattern("EEE, MMM d"))

class QuestWidget : GlanceAppWidget() {
    override val stateDefinition: GlanceStateDefinition<*> = PreferencesGlanceStateDefinition

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val repo = Repo(context)
        provideContent {
            // Read everything fresh on each recomposition and pass plain values down.
            // (Passing `repo` itself let Compose skip Content, so taps never showed up.)
            val prefs = currentState<Preferences>()
            val signedIn = repo.api.session != null
            val fresh = repo.bannerFresh && repo.banner != null
            val note = when {
                !signedIn -> null
                fresh -> repo.banner
                else -> repo.lastError
            }
            val canUndo = fresh && repo.undoId != null
            Content(prefs[VIEW] ?: VIEW_QUESTS, signedIn, repo.cached, note, canUndo, prefs[VERSION] ?: 0L)
        }
    }

    @Composable
    @Suppress("UNUSED_PARAMETER")
    private fun Content(view: String, signedIn: Boolean, state: AppState?, note: String?, canUndo: Boolean, version: Long) {
        val today = LocalDate.now()
        Column(GlanceModifier.fillMaxSize().background(Bg).cornerRadius(20.dp).padding(12.dp)) {
            Row(GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Tab("⚔️ Quests", VIEW_QUESTS, view)
                Spacer(GlanceModifier.width(6.dp))
                Tab("🗓️ Plan", VIEW_PLAN, view)
                Spacer(GlanceModifier.defaultWeight())
                // Opens the full web app in the browser.
                Text(
                    "↗",
                    GlanceModifier.padding(horizontal = 8.dp).clickable(
                        actionStartIntent(Intent(Intent.ACTION_VIEW, Uri.parse(WEB_URL)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)),
                    ),
                    style = TextStyle(color = Muted, fontSize = 18.sp),
                )
                Text("⟳", GlanceModifier.padding(horizontal = 8.dp).clickable(actionRunCallback<RefreshAction>()), style = TextStyle(color = Muted, fontSize = 18.sp))
            }
            // The Plan tab skips the "reward sent as a notification" line: the notification already says it.
            if (note != null && !(view == VIEW_PLAN && note.endsWith(REWARD_SENT))) {
                Spacer(GlanceModifier.height(6.dp))
                Row(GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text(note, GlanceModifier.defaultWeight(), maxLines = 2, style = TextStyle(color = Gold, fontSize = 12.sp))
                    if (canUndo) {
                        Text(
                            "Undo",
                            GlanceModifier.padding(start = 8.dp).clickable(actionRunCallback<UndoAction>()),
                            style = TextStyle(color = Ink, fontSize = 12.sp, fontWeight = FontWeight.Bold, textDecoration = TextDecoration.Underline),
                        )
                    }
                }
            }
            Spacer(GlanceModifier.height(8.dp))

            if (!signedIn || state == null) {
                Text(
                    if (!signedIn) "Tap to sign in and see your quests." else "Loading… tap ⟳ to refresh.",
                    GlanceModifier.clickable(actionStartActivity<MainActivity>()),
                    style = TextStyle(color = Ink, fontSize = 14.sp),
                )
                return@Column
            }
            if (view == VIEW_PLAN) PlanView(state, today) else QuestsView(state, today)
        }
    }

    @Composable
    private fun Tab(label: String, id: String, current: String) {
        val on = id == current
        Text(
            label,
            GlanceModifier.background(if (on) Accent else Row2).cornerRadius(10.dp).padding(horizontal = 10.dp, vertical = 5.dp)
                .clickable(actionRunCallback<SetViewAction>(actionParametersOf(VIEW_PARAM to id))),
            style = TextStyle(color = if (on) White else Muted, fontSize = 13.sp, fontWeight = FontWeight.Bold),
        )
    }

    /** Mirrors the web app's Quests page: active quests (due first, ahead-of-pace dimmed), then completed. */
    @Composable
    private fun QuestsView(state: AppState, today: LocalDate) {
        val statuses = allStatuses(state.quests, state.completions, today)
        val active = statuses.filter { !it.complete && it.neededToday > 0 } + statuses.filter { !it.complete && it.neededToday == 0 }
        val done = statuses.filter { it.complete }
        val planned = state.blocks.filter { it.date == today }.map { it.questId }.toSet()
        LazyColumn {
            item { Section("⚔️ Active quests") }
            if (active.isEmpty()) item { Text("Nothing left for today ✨", style = TextStyle(color = Muted, fontSize = 13.sp)) }
            items(active, itemId = { ("a" + it.quest.id).hashCode().toLong() }) { s -> QuestRow(s, dim = s.neededToday == 0, planned = s.quest.id in planned, showPlan = true) }
            if (done.isNotEmpty()) {
                item { Section("🏆 Completed quests") }
                items(done, itemId = { ("c" + it.quest.id).hashCode().toLong() }) { s -> QuestRow(s, dim = true, planned = false, showPlan = false, showLog = false) }
            }
        }
    }

    /** Mirrors the web app's Plan page: today's date, planned quests and tasks, add task, upcoming tasks. */
    @Composable
    private fun PlanView(state: AppState, today: LocalDate) {
        val quests = state.quests.associateBy { it.id }
        val todayBlocks = state.blocks.filter { it.date == today }
        val todayTasks = state.tasksOn(today)
        val upcoming = state.tasks.filter { it.date.isAfter(today) }.sortedWith(compareBy({ it.date }, { it.start ?: "99" }))
        LazyColumn {
            item { Section(longDate(today)) }
            if (todayBlocks.isEmpty() && todayTasks.isEmpty()) {
                item { Text("Nothing planned yet. Tap 🗓️ on a quest, or add a task.", style = TextStyle(color = Muted, fontSize = 13.sp)) }
            }
            items(todayBlocks, itemId = { ("b" + it.id).hashCode().toLong() }) { b ->
                val q = quests[b.questId]
                ItemRow(
                    icon = q?.emoji ?: "⭐",
                    title = q?.name ?: "Quest",
                    subtitle = listOfNotNull(b.start.ifEmpty { null }, b.minutes.takeIf { it > 0 }?.let { fmtMinutes(it) }).joinToString(" · ").ifEmpty { "Quest" },
                    done = b.done,
                    buttons = if (b.done) emptyList() else listOf(Btn("✓", actionRunCallback<CompleteBlockAction>(actionParametersOf(BLOCK_ID to b.id)))),
                )
            }
            items(todayTasks, itemId = { ("t" + it.id).hashCode().toLong() }) { t -> TaskRow(t) }
            item {
                Text(
                    "+ Add task",
                    GlanceModifier.padding(vertical = 4.dp).background(Accent).cornerRadius(10.dp).padding(horizontal = 12.dp, vertical = 6.dp)
                        .clickable(actionStartActivity<AddTaskActivity>()),
                    style = TextStyle(color = White, fontSize = 13.sp, fontWeight = FontWeight.Bold),
                )
            }
            if (upcoming.isNotEmpty()) {
                item { Section("📅 Upcoming") }
                items(upcoming, itemId = { ("u" + it.id).hashCode().toLong() }) { t ->
                    ItemRow(icon = "📝", title = t.title, subtitle = shortDate(t.date) + (t.start?.let { " · $it" } ?: ""), done = t.done, buttons = emptyList())
                }
            }
        }
    }

    @Composable
    private fun Section(title: String) {
        Text(title, GlanceModifier.padding(top = 4.dp, bottom = 6.dp), style = TextStyle(color = Gold, fontSize = 13.sp, fontWeight = FontWeight.Bold))
    }

    @Composable
    private fun TaskRow(t: DayTask) = ItemRow(
        icon = "📝",
        title = t.title,
        subtitle = t.start?.let { "Task · $it" } ?: "Task",
        done = t.done,
        buttons = if (t.done) emptyList() else listOf(Btn("✓", actionRunCallback<ToggleTaskAction>(actionParametersOf(TASK_ID to t.id)))),
    )

    @Composable
    private fun QuestRow(s: QuestStatus, dim: Boolean, planned: Boolean, showPlan: Boolean, showLog: Boolean = true) {
        val q = s.quest
        val buttons = buildList {
            if (!showLog) add(Btn("↺", actionRunCallback<MarkIncompleteAction>(actionParametersOf(QUEST_ID to q.id)), secondary = true))
            if (showLog) add(Btn(if (q.target == 1) "✓" else "+", actionRunCallback<CompleteAction>(actionParametersOf(QUEST_ID to q.id))))
            if (showPlan) add(Btn("🗓️", actionRunCallback<PlanQuestAction>(actionParametersOf(QUEST_ID to q.id)), highlighted = planned, secondary = true))
        }
        ItemRow(
            icon = q.emoji,
            title = q.name,
            subtitle = "${s.done}/${s.target} ${periodLabel(q)}" + (q.minutes?.let { " · " + fmtMinutes(it) } ?: ""),
            dim = dim,
            buttons = buttons,
        )
    }

    private data class Btn(val label: String, val action: Action?, val highlighted: Boolean = false, val secondary: Boolean = false)

    @Composable
    private fun ItemRow(icon: String, title: String, subtitle: String, buttons: List<Btn>, done: Boolean = false, dim: Boolean = false) {
        Column(GlanceModifier.fillMaxWidth().padding(bottom = 6.dp)) {
            Row(
                GlanceModifier.fillMaxWidth().background(Row2).cornerRadius(12.dp).padding(horizontal = 10.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(icon, style = TextStyle(fontSize = 20.sp))
                Spacer(GlanceModifier.width(8.dp))
                Column(GlanceModifier.defaultWeight()) {
                    Text(
                        title,
                        maxLines = 1,
                        style = TextStyle(
                            color = if (done || dim) Muted else Ink,
                            fontSize = 14.sp,
                            fontWeight = FontWeight.Bold,
                            textDecoration = if (done) TextDecoration.LineThrough else TextDecoration.None,
                        ),
                    )
                    Text(if (done) "Done" else subtitle, maxLines = 1, style = TextStyle(color = Muted, fontSize = 12.sp))
                }
                for (b in buttons) {
                    Spacer(GlanceModifier.width(6.dp))
                    var m = GlanceModifier.size(40.dp).background(if (b.highlighted) GoldDim else if (b.secondary) Bg else Accent).cornerRadius(12.dp)
                    if (b.action != null) m = m.clickable(b.action)
                    Box(m, contentAlignment = Alignment.Center) {
                        Text(b.label, style = TextStyle(color = White, fontSize = if (b.secondary) 16.sp else 20.sp, fontWeight = FontWeight.Bold))
                    }
                }
            }
        }
    }

    companion object {
        /** Re-render every placed widget from the cache. */
        suspend fun redraw(ctx: Context) {
            val mgr = GlanceAppWidgetManager(ctx)
            for (id in mgr.getGlanceIds(QuestWidget::class.java)) {
                updateAppWidgetState(ctx, id) { it[VERSION] = System.nanoTime() }
                QuestWidget().update(ctx, id)
            }
        }
    }
}

class QuestWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = QuestWidget()

    override fun onEnabled(context: Context) {
        super.onEnabled(context)
        SyncWorker.schedule(context)
    }
}

class CompleteAction : ActionCallback {
    override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
        val id = parameters[QUEST_ID] ?: return
        Repo(context).complete(id)
        QuestWidget.redraw(context)
    }
}

class SetViewAction : ActionCallback {
    override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
        val view = parameters[VIEW_PARAM] ?: return
        updateAppWidgetState(context, glanceId) { it[VIEW] = view }
        QuestWidget().update(context, glanceId)
    }
}

class CompleteBlockAction : ActionCallback {
    override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
        val id = parameters[BLOCK_ID] ?: return
        Repo(context).completeBlock(id)
        QuestWidget.redraw(context)
    }
}

class PlanQuestAction : ActionCallback {
    override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
        val id = parameters[QUEST_ID] ?: return
        Repo(context).togglePlanned(id)
        QuestWidget.redraw(context)
    }
}

class MarkIncompleteAction : ActionCallback {
    override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
        val id = parameters[QUEST_ID] ?: return
        Repo(context).markIncomplete(id)
        QuestWidget.redraw(context)
    }
}

class UndoAction : ActionCallback {
    override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
        Repo(context).undoLast()
        QuestWidget.redraw(context)
    }
}

class ToggleTaskAction : ActionCallback {
    override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
        val id = parameters[TASK_ID] ?: return
        Repo(context).toggleTask(id)
        QuestWidget.redraw(context)
    }
}

class RefreshAction : ActionCallback {
    override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
        val repo = Repo(context)
        repo.banner = null
        repo.refresh()
        QuestWidget.redraw(context)
    }
}

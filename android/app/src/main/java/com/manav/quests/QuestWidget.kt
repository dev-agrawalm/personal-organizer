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
import androidx.glance.text.TextStyle
import androidx.glance.unit.ColorProvider as GlanceColor
import java.time.LocalDate

const val WEB_URL = "https://personal-organizer-seven.vercel.app/"

private fun c(color: Color): GlanceColor = ColorProvider(day = color, night = color)
private val Bg = c(Color(0xFF1F1C30))
private val Row2 = c(Color(0xFF2A2640))
private val Ink = c(Color(0xFFECE9FF))
private val Muted = c(Color(0xFF9B96B8))
private val Gold = c(Color(0xFFF5C451))
private val Accent = c(Color(0xFF7D6CF5))
private val White = c(Color.White)

private val VERSION = longPreferencesKey("v")
private val QUEST_ID = ActionParameters.Key<String>("questId")
private val TASK_ID = ActionParameters.Key<String>("taskId")
private val BLOCK_ID = ActionParameters.Key<String>("blockId")
private val VIEW_PARAM = ActionParameters.Key<String>("view")
private val VIEW = stringPreferencesKey("view")
private const val VIEW_QUESTS = "quests"
private const val VIEW_PLAN = "plan"

class QuestWidget : GlanceAppWidget() {
    override val stateDefinition: GlanceStateDefinition<*> = PreferencesGlanceStateDefinition

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val repo = Repo(context)
        provideContent {
            // Read everything fresh on each recomposition and pass plain values down.
            // (Passing `repo` itself let Compose skip Content, so taps never showed up.)
            val prefs = currentState<Preferences>()
            val view = prefs[VIEW] ?: VIEW_QUESTS
            val signedIn = repo.api.session != null
            val note = when {
                !signedIn -> null
                repo.bannerFresh && repo.banner != null -> repo.banner
                else -> repo.lastError
            }
            Content(view, signedIn, repo.cached, note, prefs[VERSION] ?: 0L)
        }
    }

    @Composable
    @Suppress("UNUSED_PARAMETER")
    private fun Content(view: String, signedIn: Boolean, state: AppState?, note: String?, version: Long) {
        val open = actionStartIntent(Intent(Intent.ACTION_VIEW, Uri.parse(WEB_URL)))
        val today = LocalDate.now()

        Column(GlanceModifier.fillMaxSize().background(Bg).cornerRadius(20.dp).padding(12.dp)) {
            Row(GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Tab("⚔️ Quests", VIEW_QUESTS, view)
                Spacer(GlanceModifier.width(6.dp))
                Tab("🗓️ Plan", VIEW_PLAN, view)
                Spacer(GlanceModifier.defaultWeight())
                Text("⟳", GlanceModifier.padding(horizontal = 8.dp).clickable(actionRunCallback<RefreshAction>()), style = TextStyle(color = Muted, fontSize = 18.sp))
            }
            if (signedIn && state != null) {
                val week = sessionsThisWeek(state.completions, today)
                Spacer(GlanceModifier.height(6.dp))
                Text(
                    note ?: "$week session${if (week == 1) "" else "s"} this week · tap to open the app",
                    GlanceModifier.clickable(open),
                    maxLines = 2,
                    style = TextStyle(color = if (note != null) Gold else Muted, fontSize = 12.sp),
                )
            }
            Spacer(GlanceModifier.height(8.dp))

            if (!signedIn || state == null) {
                Text(
                    if (!signedIn) "Tap to sign in and see today's quests." else "Loading… tap ⟳ to refresh.",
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

    @Composable
    private fun QuestsView(state: AppState, today: LocalDate) {
        val due = allStatuses(state.quests, state.completions, today).filter { !it.complete && it.neededToday > 0 }
        if (due.isEmpty()) {
            Empty("All quests on pace ✨", "Open the app for bonus quests.")
            return
        }
        LazyColumn {
            items(due, itemId = { it.quest.id.hashCode().toLong() }) { s ->
                val q = s.quest
                ItemRow(
                    icon = q.emoji,
                    title = q.name,
                    subtitle = "${s.done}/${s.target} ${periodLabel(q)}" + (q.minutes?.let { " · " + fmtMinutes(it) } ?: ""),
                    button = if (q.target == 1) "✓" else "+",
                    action = actionRunCallback<CompleteAction>(actionParametersOf(QUEST_ID to q.id)),
                )
            }
        }
    }

    @Composable
    private fun PlanView(state: AppState, today: LocalDate) {
        val quests = state.quests.associateBy { it.id }
        val items = planItems(state, today)
        if (items.isEmpty()) {
            Empty("Nothing planned for today", "Plan your day in the app.")
            return
        }
        LazyColumn {
            items(items, itemId = { it.key.hashCode().toLong() }) { item ->
                when (item) {
                    is PlanItem.Block -> {
                        val q = quests[item.block.questId]
                        val b = item.block
                        ItemRow(
                            icon = q?.emoji ?: "⭐",
                            title = q?.name ?: "Quest",
                            subtitle = if (b.minutes > 0) "${b.start}–${endTime(b.start, b.minutes)}" else "To-do",
                            button = "✓",
                            action = actionRunCallback<CompleteBlockAction>(actionParametersOf(BLOCK_ID to b.id)),
                        )
                    }
                    is PlanItem.Task -> ItemRow(
                        icon = "📝",
                        title = item.task.title,
                        subtitle = item.task.start?.let { "Task · $it" } ?: "Task",
                        button = "✓",
                        action = actionRunCallback<ToggleTaskAction>(actionParametersOf(TASK_ID to item.task.id)),
                    )
                }
            }
        }
    }

    @Composable
    private fun Empty(title: String, hint: String) {
        Text(title, style = TextStyle(color = Ink, fontSize = 15.sp, fontWeight = FontWeight.Bold))
        Text(hint, GlanceModifier.clickable(actionStartIntent(Intent(Intent.ACTION_VIEW, Uri.parse(WEB_URL)))), style = TextStyle(color = Muted, fontSize = 12.sp))
    }

    @Composable
    private fun ItemRow(icon: String, title: String, subtitle: String, button: String, action: androidx.glance.action.Action) {
        Column(GlanceModifier.fillMaxWidth().padding(bottom = 6.dp)) {
            Row(
                GlanceModifier.fillMaxWidth().background(Row2).cornerRadius(12.dp).padding(horizontal = 10.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(icon, style = TextStyle(fontSize = 20.sp))
                Spacer(GlanceModifier.width(8.dp))
                Column(GlanceModifier.defaultWeight()) {
                    Text(title, maxLines = 1, style = TextStyle(color = Ink, fontSize = 14.sp, fontWeight = FontWeight.Bold))
                    Text(subtitle, maxLines = 1, style = TextStyle(color = Muted, fontSize = 12.sp))
                }
                Box(
                    GlanceModifier.size(40.dp).background(Accent).cornerRadius(12.dp).clickable(action),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(button, style = TextStyle(color = White, fontSize = 20.sp, fontWeight = FontWeight.Bold))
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

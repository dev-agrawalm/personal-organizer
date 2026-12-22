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

class QuestWidget : GlanceAppWidget() {
    override val stateDefinition: GlanceStateDefinition<*> = PreferencesGlanceStateDefinition

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val repo = Repo(context)
        provideContent {
            // Read everything fresh on each recomposition and pass plain values down.
            // (Passing `repo` itself let Compose skip Content, so taps never showed up.)
            val version = currentState<Preferences>()[VERSION] ?: 0L
            val signedIn = repo.api.session != null
            val note = when {
                !signedIn -> null
                repo.bannerFresh && repo.banner != null -> repo.banner
                else -> repo.lastError
            }
            Content(signedIn, repo.cached, note, version)
        }
    }

    @Composable
    @Suppress("UNUSED_PARAMETER")
    private fun Content(signedIn: Boolean, state: AppState?, note: String?, version: Long) {
        val open = actionStartIntent(Intent(Intent.ACTION_VIEW, Uri.parse(WEB_URL)))

        Column(GlanceModifier.fillMaxSize().background(Bg).cornerRadius(20.dp).padding(12.dp)) {
            Row(GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                val week = state?.let { sessionsThisWeek(it.completions, LocalDate.now()) }
                Text(
                    "⚔️ Today" + (week?.let { "  ·  $it this week" } ?: ""),
                    GlanceModifier.defaultWeight().clickable(open),
                    style = TextStyle(color = Gold, fontSize = 15.sp, fontWeight = FontWeight.Bold),
                )
                Text("⟳", GlanceModifier.padding(horizontal = 8.dp).clickable(actionRunCallback<RefreshAction>()), style = TextStyle(color = Muted, fontSize = 18.sp))
            }
            if (signedIn) {
                Spacer(GlanceModifier.height(6.dp))
                Text(note ?: "Tap ✓ or + to log a session.", maxLines = 2, style = TextStyle(color = if (note != null) Gold else Muted, fontSize = 12.sp))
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

            val due = allStatuses(state.quests, state.completions, LocalDate.now()).filter { !it.complete && it.neededToday > 0 }
            val tasks = state.tasksOn(LocalDate.now()).filter { !it.done }
            if (due.isEmpty() && tasks.isEmpty()) {
                Text("All caught up ✨", style = TextStyle(color = Ink, fontSize = 15.sp, fontWeight = FontWeight.Bold))
                Text("Open the app for bonus quests.", GlanceModifier.clickable(open), style = TextStyle(color = Muted, fontSize = 12.sp))
            } else {
                LazyColumn {
                    items(tasks, itemId = { ("t" + it.id).hashCode().toLong() }) { t -> TaskRow(t) }
                    items(due, itemId = { it.quest.id.hashCode().toLong() }) { s -> QuestRow(s) }
                }
            }
        }
    }

    @Composable
    private fun TaskRow(t: DayTask) {
        Column(GlanceModifier.fillMaxWidth().padding(bottom = 6.dp)) {
            Row(
                GlanceModifier.fillMaxWidth().background(Row2).cornerRadius(12.dp).padding(horizontal = 10.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("📝", style = TextStyle(fontSize = 20.sp))
                Spacer(GlanceModifier.width(8.dp))
                Column(GlanceModifier.defaultWeight()) {
                    Text(t.title, maxLines = 1, style = TextStyle(color = Ink, fontSize = 14.sp, fontWeight = FontWeight.Bold))
                    Text(t.start?.let { "Task · $it" } ?: "Task", maxLines = 1, style = TextStyle(color = Muted, fontSize = 12.sp))
                }
                Box(
                    GlanceModifier.size(40.dp).background(Accent).cornerRadius(12.dp)
                        .clickable(actionRunCallback<ToggleTaskAction>(actionParametersOf(TASK_ID to t.id))),
                    contentAlignment = Alignment.Center,
                ) {
                    Text("✓", style = TextStyle(color = White, fontSize = 20.sp, fontWeight = FontWeight.Bold))
                }
            }
        }
    }

    @Composable
    private fun QuestRow(s: QuestStatus) {
        val q = s.quest
        Column(GlanceModifier.fillMaxWidth().padding(bottom = 6.dp)) {
            Row(
                GlanceModifier.fillMaxWidth().background(Row2).cornerRadius(12.dp).padding(horizontal = 10.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(q.emoji, style = TextStyle(fontSize = 20.sp))
                Spacer(GlanceModifier.width(8.dp))
                Column(GlanceModifier.defaultWeight()) {
                    Text(q.name, maxLines = 1, style = TextStyle(color = Ink, fontSize = 14.sp, fontWeight = FontWeight.Bold))
                    Text("${s.done}/${s.target} ${periodLabel(q)}" + (q.minutes?.let { " · " + fmtMinutes(it) } ?: ""), maxLines = 1, style = TextStyle(color = Muted, fontSize = 12.sp))
                }
                Box(
                    GlanceModifier.size(40.dp).background(Accent).cornerRadius(12.dp)
                        .clickable(actionRunCallback<CompleteAction>(actionParametersOf(QUEST_ID to q.id))),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(if (q.target == 1) "✓" else "+", style = TextStyle(color = White, fontSize = 20.sp, fontWeight = FontWeight.Bold))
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

package com.manav.quests

import java.time.DayOfWeek
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.temporal.ChronoUnit
import java.time.temporal.TemporalAdjusters
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.min

/**
 * Kotlin port of src/logic.ts in the web app. Keep the two in step:
 * LogicTest mirrors the web app's logic tests.
 */

const val MAX_PER_DAY = 2

data class Quest(
    val id: String,
    val name: String,
    val emoji: String,
    val target: Int,
    val every: Int,
    val unit: String, // day | week | month
    val reward: String,
    /** Optional session length; null means a done/not-done task. */
    val minutes: Int? = null,
    val active: Boolean,
    val createdAt: LocalDate,
    /** Set by "Reset period": periods count from this date instead of Monday / the 1st. */
    val periodStart: LocalDate? = null,
)

data class Completion(val questId: String, val at: Instant)

data class Period(val start: LocalDate, val end: LocalDate)

data class QuestStatus(
    val quest: Quest,
    val done: Int,
    val target: Int,
    val doneToday: Int,
    val neededToday: Int,
    val daysLeft: Int,
    val complete: Boolean,
    val urgency: Double,
)

fun periodOf(q: Quest, on: LocalDate): Period {
    val n = max(1, q.every)
    q.periodStart?.let { anchor ->
        // Reset by hand: periods run from that exact date (Wednesday to Wednesday, the 15th to the 15th).
        if (q.unit == "month") {
            val months = (on.year - anchor.year) * 12 + (on.monthValue - anchor.monthValue)
            var k = Math.floorDiv(months, n)
            // plusMonths clamps to the month's length (Jan 31 + 1 month = Feb 28), like the web app.
            if (anchor.plusMonths((k * n).toLong()).isAfter(on)) k--
            return Period(anchor.plusMonths((k * n).toLong()), anchor.plusMonths(((k + 1) * n).toLong()))
        }
        val len = if (q.unit == "week") 7L * n else n.toLong()
        val start = anchor.plusDays(Math.floorDiv(ChronoUnit.DAYS.between(anchor, on), len) * len)
        return Period(start, start.plusDays(len))
    }
    val anchor = q.createdAt
    return when (q.unit) {
        "day" -> {
            val k = Math.floorDiv(ChronoUnit.DAYS.between(anchor, on), n.toLong())
            val start = anchor.plusDays(k * n)
            Period(start, start.plusDays(n.toLong()))
        }
        "week" -> {
            val a = anchor.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))
            val k = Math.floorDiv(ChronoUnit.DAYS.between(a, on), 7L * n)
            val start = a.plusDays(k * 7 * n)
            Period(start, start.plusDays(7L * n))
        }
        else -> {
            val months = (on.year - anchor.year) * 12 + (on.monthValue - anchor.monthValue)
            val k = Math.floorDiv(months, n)
            val start = anchor.withDayOfMonth(1).plusMonths((k * n).toLong())
            Period(start, start.plusMonths(n.toLong()))
        }
    }
}

fun periodLabel(q: Quest): String =
    if (q.every == 1) when (q.unit) { "day" -> "today"; "week" -> "this week"; else -> "this month" }
    else "this ${q.every}-${q.unit} cycle"

fun questStatus(q: Quest, completions: List<Completion>, on: LocalDate, zone: ZoneId = ZoneId.systemDefault()): QuestStatus {
    val (start, end) = periodOf(q, on)
    var done = 0
    var doneToday = 0
    for (c in completions) {
        if (c.questId != q.id) continue
        val d = c.at.atZone(zone).toLocalDate()
        if (!d.isBefore(start) && d.isBefore(end)) {
            done++
            if (d == on) doneToday++
        }
    }
    val daysLeft = max(1, ChronoUnit.DAYS.between(on, end).toInt())
    var target = q.target
    if (q.periodStart == null && q.createdAt.isAfter(start)) {
        val share = ChronoUnit.DAYS.between(q.createdAt, end).toDouble() / ChronoUnit.DAYS.between(start, end)
        target = max(if (q.unit == "day") q.target else 0, jsRound(q.target * share))
    }
    val remainingBeforeToday = max(0, target - (done - doneToday))
    val cap = if (q.unit == "day") Int.MAX_VALUE else MAX_PER_DAY
    val paceToday = min(cap, ceil(remainingBeforeToday.toDouble() / daysLeft).toInt())
    val remaining = max(0, target - done)
    val neededToday = max(0, min(paceToday - doneToday, remaining))
    return QuestStatus(q, done, target, doneToday, neededToday, daysLeft, target > 0 && done >= target, remaining.toDouble() / daysLeft)
}

/** Same rounding as JavaScript's Math.round (halves round up). */
private fun jsRound(x: Double): Int = kotlin.math.floor(x + 0.5).toInt()

fun allStatuses(quests: List<Quest>, completions: List<Completion>, on: LocalDate, zone: ZoneId = ZoneId.systemDefault()): List<QuestStatus> =
    quests.filter { it.active }
        .map { questStatus(it, completions, on, zone) }
        .sortedWith(compareByDescending<QuestStatus> { it.urgency }.thenBy { it.quest.name })

/** Quest sessions logged since Monday. */
fun sessionsThisWeek(completions: List<Completion>, on: LocalDate, zone: ZoneId = ZoneId.systemDefault()): Int {
    val monday = on.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))
    return completions.count { !it.at.atZone(zone).toLocalDate().isBefore(monday) }
}

/** 45 → "45 min", 60 → "1 h", 90 → "1 h 30 min" (same as the web app). */
fun fmtMinutes(m: Int): String {
    if (m < 60) return "$m min"
    val h = m / 60
    val r = m % 60
    return if (r > 0) "$h h $r min" else "$h h"
}

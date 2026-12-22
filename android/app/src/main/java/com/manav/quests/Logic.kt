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
    if (q.createdAt.isAfter(start)) {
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

const val XP_PER_SESSION = 20

@Suppress("UNUSED_PARAMETER")
fun xpFor(q: Quest): Int = XP_PER_SESSION

data class Level(val level: Int, val into: Int, val need: Int)

fun levelInfo(xp: Int): Level {
    var level = 1
    var floor = 0
    var need = 50
    while (xp >= floor + need) {
        floor += need
        level++
        need = 50 * level
    }
    return Level(level, xp - floor, need)
}

fun totalXp(quests: List<Quest>, completions: List<Completion>): Int {
    val byId = quests.associateBy { it.id }
    return completions.sumOf { c -> byId[c.questId]?.let { xpFor(it) } ?: 0 }
}

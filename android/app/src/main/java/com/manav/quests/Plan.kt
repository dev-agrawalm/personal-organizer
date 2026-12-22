package com.manav.quests

import java.time.LocalDate

/** One row of the widget's Plan view: a planned quest block or a one-off day task. */
sealed class PlanItem {
    abstract val key: String
    abstract val time: String?

    data class Block(val block: PlanBlock) : PlanItem() {
        override val key get() = "b" + block.id
        override val time get() = block.start.takeIf { block.minutes > 0 && it.isNotEmpty() }
    }

    data class Task(val task: DayTask) : PlanItem() {
        override val key get() = "t" + task.id
        override val time get() = task.start
    }
}

/** Today's unfinished blocks and tasks: timed ones in time order, then untimed ones. */
fun planItems(state: AppState, day: LocalDate): List<PlanItem> {
    val items = state.blocks.filter { it.date == day && !it.done }.map { PlanItem.Block(it) } +
        state.tasks.filter { it.date == day && !it.done }.map { PlanItem.Task(it) }
    return items.sortedBy { it.time ?: "99:99" }
}

/** "09:00" + 45 → "09:45". */
fun endTime(start: String, minutes: Int): String {
    val parts = start.split(":")
    val total = (parts.getOrNull(0)?.toIntOrNull() ?: 0) * 60 + (parts.getOrNull(1)?.toIntOrNull() ?: 0) + minutes
    return "%02d:%02d".format((total / 60) % 24, total % 60)
}

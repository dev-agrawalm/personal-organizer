package com.manav.quests

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant
import java.time.LocalDate

class RewardsTest {
    private val day = LocalDate.parse("2026-12-16")
    // "a": once a day; "w": twice a week.
    private fun state(vararg done: Pair<String, String>) = AppState.parse(
        """{"quests":[
            {"id":"a","name":"Shower","emoji":"🚿","target":1,"every":1,"unit":"day","reward":"","active":true,"createdAt":"2026-12-01"},
            {"id":"w","name":"Choreo","emoji":"🎼","target":2,"every":1,"unit":"week","reward":"Pizza","active":true,"createdAt":"2026-12-01"}],
           "completions":[${done.joinToString(",") { (q, at) -> """{"id":"$q$at","questId":"$q","at":"${at}T12:00:00Z"}""" }}]}""",
    )

    @Test fun firstRunRemembersMetGoalsWithoutNotifying() {
        val c = checkGoals(state("a" to "2026-12-16"), day, null)
        assertTrue(c.newlyMet.isEmpty())
        assertEquals(setOf("a:2026-12-16"), c.notified)
    }

    @Test fun notifiesOncePerGoal() {
        val first = checkGoals(state("w" to "2026-12-15", "w" to "2026-12-16"), day, emptySet())
        assertEquals(listOf("w"), first.newlyMet.map { it.id })
        val again = checkGoals(state("w" to "2026-12-15", "w" to "2026-12-16"), day, first.notified)
        assertTrue(again.newlyMet.isEmpty())
    }

    @Test fun undoneGoalCanBeRewardedAgain() {
        val met = checkGoals(state("a" to "2026-12-16"), day, emptySet())
        val undone = checkGoals(state(), day, met.notified)
        assertTrue(undone.notified.isEmpty())
        assertEquals(listOf("a"), checkGoals(state("a" to "2026-12-16"), day, undone.notified).newlyMet.map { it.id })
    }

    @Test fun eachNewPeriodIsANewGoal() {
        val yesterday = checkGoals(state("a" to "2026-12-15"), LocalDate.parse("2026-12-15"), emptySet())
        val today = checkGoals(state("a" to "2026-12-15", "a" to "2026-12-16"), day, yesterday.notified)
        assertEquals(listOf("a"), today.newlyMet.map { it.id })
        assertTrue("a:2026-12-15" in today.notified)
        assertEquals(Instant.parse("2026-12-16T12:00:00Z"), state("a" to "2026-12-16").completions[0].at)
    }
}

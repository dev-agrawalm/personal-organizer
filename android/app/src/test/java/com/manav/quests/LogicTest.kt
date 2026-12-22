package com.manav.quests

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate
import java.time.ZoneId
import java.time.ZoneOffset

/** Mirrors src/logic.test.ts in the web app, so both platforms schedule identically. */
class LogicTest {
    private val zone: ZoneId = ZoneOffset.UTC
    private fun quest(
        target: Int = 2, every: Int = 1, unit: String = "week", createdAt: String = "2026-11-01", id: String = "q",
    ) = Quest(id = id, name = "Choreo", emoji = "🎼", target = target, every = every, unit = unit, reward = "", active = true, createdAt = LocalDate.parse(createdAt))

    private fun d(s: String) = LocalDate.parse(s)
    private fun done(day: String, questId: String = "q") = Completion(questId, d(day).atTime(12, 0).toInstant(ZoneOffset.UTC))
    private fun status(q: Quest, on: String, vararg cs: Completion) = questStatus(q, cs.toList(), d(on), zone)

    @Test fun weeklyPeriodsRunMondayToMonday() {
        assertEquals(Period(d("2026-12-14"), d("2026-12-21")), periodOf(quest(), d("2026-12-16")))
    }

    @Test fun dailyPeriodsCoverOneDay() {
        assertEquals(Period(d("2026-12-16"), d("2026-12-17")), periodOf(quest(unit = "day"), d("2026-12-16")))
    }

    @Test fun multiDayPeriodsAnchorToCreation() {
        val q = quest(unit = "day", every = 3, createdAt = "2026-12-01")
        assertEquals(d("2026-12-01"), periodOf(q, d("2026-12-03")).start)
        assertEquals(d("2026-12-04"), periodOf(q, d("2026-12-04")).start)
    }

    @Test fun monthlyPeriodsFollowCalendarMonths() {
        val p = periodOf(quest(unit = "month", every = 2, createdAt = "2026-11-15"), d("2026-12-20"))
        assertEquals(Period(d("2026-11-01"), d("2027-01-01")), p)
    }

    @Test fun weeksCrossYearBoundaries() {
        assertEquals(d("2026-12-28"), periodOf(quest(), d("2027-01-01")).start)
    }

    @Test fun spreadsWeeklySessionsOverRemainingDays() {
        assertEquals(1, status(quest(), "2026-12-16").neededToday)
        assertEquals(1, status(quest(target = 1), "2026-12-14").neededToday)
    }

    @Test fun loggingASessionDropsTodaysNeed() {
        val s = status(quest(), "2026-12-16", done("2026-12-16"))
        assertEquals(1, s.done)
        assertEquals(1, s.doneToday)
        assertEquals(0, s.neededToday)
        assertFalse(s.complete)
    }

    @Test fun capsCatchUpAtTwoPerDay() {
        assertEquals(2, status(quest(target = 5), "2026-12-20").neededToday)
    }

    @Test fun dailyQuestsAreNotCapped() {
        assertEquals(3, status(quest(unit = "day", target = 3), "2026-12-20").neededToday)
    }

    @Test fun completeWhenTargetMet() {
        val s = status(quest(), "2026-12-16", done("2026-12-14"), done("2026-12-15"))
        assertTrue(s.complete)
        assertEquals(0, s.neededToday)
    }

    @Test fun ignoresOtherPeriodsAndQuests() {
        assertEquals(0, status(quest(), "2026-12-16", done("2026-12-13"), done("2026-12-15", "other")).done)
    }

    @Test fun proratesTheCreationWeek() {
        val sun = status(quest(target = 3, createdAt = "2026-12-20"), "2026-12-20")
        assertEquals(0, sun.target)
        assertFalse(sun.complete)
        assertEquals(0, sun.neededToday)
        assertEquals(2, status(quest(target = 3, createdAt = "2026-12-17"), "2026-12-17").target)
        assertEquals(3, status(quest(target = 3, createdAt = "2026-12-20"), "2026-12-21").target)
    }

    @Test fun neverProratesDailyQuestsToZero() {
        assertEquals(2, status(quest(unit = "day", target = 2, createdAt = "2026-12-20"), "2026-12-20").target)
    }

    @Test fun levels() {
        assertEquals(Level(1, 0, 50), levelInfo(0))
        assertEquals(1, levelInfo(49).level)
        assertEquals(Level(2, 0, 100), levelInfo(50))
        assertEquals(Level(3, 0, 150), levelInfo(150))
        assertEquals(XP_PER_SESSION, xpFor(quest()))
    }

    @Test fun totalXpSkipsDeletedQuests() {
        assertEquals(XP_PER_SESSION, totalXp(listOf(quest()), listOf(done("2026-12-16"), done("2026-12-16", "deleted"))))
    }
}

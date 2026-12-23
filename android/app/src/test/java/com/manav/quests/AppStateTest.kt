package com.manav.quests

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant
import java.time.LocalDate

class AppStateTest {
    // Shape written by the web app, including fields the widget doesn't use and an old "minutes" field.
    private val webJson = """
        {"version":1,"soundOn":true,"updatedAt":1766400000000,"rewards":["Go have a treat 🍫"],
         "quests":[{"id":"a","name":"Choreo session","emoji":"🎼","category":"art","target":2,"every":1,"unit":"week",
                    "minutes":60,"goal":"Finish a piece","reward":"","active":true,"createdAt":"2026-12-01"}],
         "completions":[{"id":"c1","questId":"a","at":"2026-12-16T09:30:00.000Z"}],
         "blocks":[{"id":"b","date":"2026-12-16","start":"09:00","questId":"a","minutes":60,"done":true}],
         "tasks":[{"id":"t1","date":"2026-12-16","title":"Laundry","done":false},{"id":"t2","date":"2026-12-16","title":"Parcel","start":"14:00","done":false}]}
    """.trimIndent()

    @Test fun readsWebAppData() {
        val s = AppState.parse(webJson)
        assertEquals(1, s.quests.size)
        assertEquals(LocalDate.parse("2026-12-01"), s.quests[0].createdAt)
        assertEquals(1, s.completions.size)
        assertEquals(listOf("Go have a treat 🍫"), s.rewards)
        assertEquals(1766400000000, s.updatedAt)
        assertEquals(60, s.quests[0].minutes)
    }

    @Test fun addingACompletionKeepsEverythingElse() {
        val s = AppState.parse(webJson)
        val next = s.withCompletion("a", Instant.parse("2026-12-17T10:15:30.123456Z"), 1766400000999)
        assertEquals(2, next.completions.size)
        assertEquals(1766400000999, next.updatedAt)
        val raw = next.json
        assertEquals("2026-12-17T10:15:30.123Z", raw.getJSONArray("completions").getJSONObject(1).getString("at"))
        assertTrue(raw.has("blocks"))
        assertEquals("Finish a piece", raw.getJSONArray("quests").getJSONObject(0).getString("goal"))
        assertEquals(1, s.completions.size) // original untouched
    }

    @Test fun readsAndTogglesDayTasks() {
        val s = AppState.parse(webJson)
        val day = s.tasksOn(LocalDate.parse("2026-12-16"))
        assertEquals(listOf("Parcel", "Laundry"), day.map { it.title })
        val next = s.withTaskToggled("t1", 1766400000999)
        assertTrue(next.tasks.first { it.id == "t1" }.done)
        assertEquals(1766400000999, next.updatedAt)
    }

    @Test fun oldDataWithoutTasksLoads() {
        assertEquals(0, AppState.parse("{\"quests\":[],\"completions\":[]}").tasks.size)
    }

    @Test fun planViewOrdersTodaysBlocksAndTasks() {
        val items = planItems(AppState.parse(webJson.replace("\"done\":true}]", "\"done\":false},{\"id\":\"b2\",\"date\":\"2026-12-16\",\"start\":\"\",\"questId\":\"a\",\"minutes\":0,\"done\":false}]")), LocalDate.parse("2026-12-16"))
        assertEquals(listOf("bb", "tt2", "bb2", "tt1"), items.map { it.key })
        assertEquals("09:45", endTime("09:00", 45))
        assertEquals("00:30", endTime("23:30", 60))
    }

    @Test fun completingABlockLogsItAndMarksItDone() {
        val s = AppState.parse(webJson.replace("\"done\":true}]", "\"done\":false}]"))
        val next = s.withBlockCompleted("b", Instant.parse("2026-12-16T09:40:00Z"), 1766400000999)
        assertTrue(next.blocks.first { it.id == "b" }.done)
        assertEquals(2, next.completions.size)
        assertEquals("b", next.json.getJSONArray("completions").getJSONObject(1).getString("blockId"))
        assertEquals(1766400000999, next.updatedAt)
    }

    @Test fun calendarButtonTogglesAQuestInTodaysPlan() {
        val s = AppState.parse(webJson)
        val day = LocalDate.parse("2026-12-17")
        val once = s.withQuestPlanToggled("a", day, 1)
        assertEquals(2, once.blocks.size)
        assertEquals(60, once.blocks.last().minutes)
        val removed = once.withQuestPlanToggled("a", day, 2)
        assertEquals(1, removed.blocks.size)
        assertTrue(removed.blocks.none { it.questId == "a" && it.date == day })
        assertEquals(2, removed.updatedAt)
    }

    @Test fun findsTheLatestSessionOfAQuest() {
        val s = AppState.parse(webJson)
            .withCompletion("a", java.time.Instant.parse("2026-12-17T08:00:00Z"), 1, id = "early")
            .withCompletion("a", java.time.Instant.parse("2026-12-17T09:00:00Z"), 2, id = "late")
        assertEquals("late", s.latestCompletionId("a"))
        assertEquals(null, s.latestCompletionId("nope"))
    }

    @Test fun addsTasksAndUndoesCompletions() {
        val s = AppState.parse(webJson).withTaskAdded("Dentist", LocalDate.parse("2026-12-20"), "10:30", 5)
        assertEquals("10:30", s.tasks.last().start)
        val logged = s.withBlockCompleted("b", Instant.parse("2026-12-16T09:40:00Z"), 6, id = "x1")
        val undone = logged.withoutCompletion("x1", 7)
        assertEquals(1, undone.completions.size)
        assertEquals(false, undone.blocks.first { it.id == "b" }.done)
    }
}

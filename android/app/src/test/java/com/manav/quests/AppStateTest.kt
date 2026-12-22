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
         "blocks":[{"id":"b","date":"2026-12-16","start":"09:00","questId":"a","minutes":60,"done":true}]}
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
}

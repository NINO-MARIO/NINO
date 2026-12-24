package app.nino.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class RingLogTest {
    @Test
    fun scrubRedactsCredentialsHeadersCookiesAndQueryParameters() {
        val raw = "Authorization: Basic basic-secret-value Bearer bearer-secret-value " +
            "api_key=api-secret-value session_id=session-secret-value cookie: SID=cookie-secret-value " +
            "https://user:password@example.test/path?access_token=query-secret-value"
        val clean = RingLog.scrub(raw)

        listOf(
            "basic-secret-value",
            "bearer-secret-value",
            "api-secret-value",
            "session-secret-value",
            "cookie-secret-value",
            "user:password",
            "query-secret-value"
        ).forEach { assertFalse("secret leaked: $it", clean.contains(it)) }
        assertTrue(clean.contains("***"))

        val url = RingLog.scrub("https://user:password@example.test/path?access_token=query-secret-value&session_id=session-secret-value")
        assertFalse(url.contains("user:password"))
        assertFalse(url.contains("query-secret-value"))
        assertFalse(url.contains("session-secret-value"))

    }

    @Test
    fun scrubNeutralizesLineBreaksAndControlCharacters() {
        val clean = RingLog.scrub("first\r\nsecond\u0000third\tlast")
        assertFalse(clean.contains("\n"))
        assertFalse(clean.contains("\r"))
        assertFalse(clean.contains("\u0000"))
        assertFalse(clean.contains("\t"))
        assertTrue(clean.contains("first second third last"))
    }

    @Test
    fun storedTagsAndFormattedLinesCannotInjectNewLogRecords() {
        val log = RingLog(null, 50, 16384L, 1)
        log.log(RingLog.E, "native\n<tag>", "token=private-token-value\nforged-line")
        val rows = log.tail(1, RingLog.D, null)

        assertEquals(1, rows.size)
        assertFalse(rows[0].tag.contains("\n"))
        assertFalse(rows[0].tag.contains("<"))
        assertFalse(rows[0].msg.contains("private-token-value"))
        assertFalse(RingLog.format(rows[0]).contains("\n"))
    }

    @Test
    fun inMemoryRingRemainsBoundedAndKeepsNewestEvidence() {
        val log = RingLog(null, 50, 16384L, 1)
        for (i in 0 until 51) log.log(RingLog.I, "test", "event-$i")

        val rows = log.tail(100, RingLog.D, null)
        assertEquals(50, rows.size)
        assertEquals("event-1", rows.first().msg)
        assertEquals("event-50", rows.last().msg)
    }
}

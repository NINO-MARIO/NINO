package app.nino

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class BridgeRequestIdsTest {
    @Test
    fun rejectsBlankAndOversizedIds() {
        val ids = BridgeRequestIds(maxLength = 8)
        assertFalse(ids.claim(""))
        assertFalse(ids.claim("   "))
        assertFalse(ids.claim("123456789"))
        assertFalse(ids.isActive(""))
    }

    @Test
    fun rejectsDuplicateUntilOriginalRequestReleasesId() {
        val ids = BridgeRequestIds()
        assertTrue(ids.claim("page-1"))
        assertFalse(ids.claim("page-1"))
        assertTrue(ids.isActive("page-1"))

        ids.release("page-1")
        assertTrue(ids.claim("page-1"))
    }

    @Test
    fun releasingUnknownOrCompletedIdDoesNotAffectAnotherRequest() {
        val ids = BridgeRequestIds()
        assertTrue(ids.claim("older"))
        assertTrue(ids.claim("newer"))

        ids.release("not-active")
        ids.release("older")

        assertFalse(ids.isActive("older"))
        assertTrue(ids.isActive("newer"))
    }

    @Test
    fun concurrentClaimsAllowExactlyOneOwner() {
        val ids = BridgeRequestIds()
        val start = java.util.concurrent.CountDownLatch(1)
        val done = java.util.concurrent.CountDownLatch(2)
        val wins = java.util.concurrent.atomic.AtomicInteger(0)
        val workers = List(2) {
            Thread {
                start.await()
                if (ids.claim("same-id")) wins.incrementAndGet()
                done.countDown()
            }.also { it.start() }
        }

        start.countDown()
        assertTrue(done.await(2, java.util.concurrent.TimeUnit.SECONDS))
        workers.forEach { it.join(1000) }
        assertTrue(wins.get() == 1)
        assertTrue(ids.isActive("same-id"))
    }
}

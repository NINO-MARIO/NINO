package app.nino

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger

class BridgeRequestRegistryTest {
    @Test
    fun acceptsPageScopedNativeBridgeIds() {
        assertTrue(BridgeRequestRegistry.isValidId("nabc123-42"))
        assertTrue(BridgeRequestRegistry.isValidId("request.v2_test:7"))
    }

    @Test
    fun rejectsEmptyOversizedAndMalformedIds() {
        assertFalse(BridgeRequestRegistry.isValidId(""))
        assertFalse(BridgeRequestRegistry.isValidId("x".repeat(BridgeRequestRegistry.MAX_ID_LENGTH + 1)))
        assertFalse(BridgeRequestRegistry.isValidId("id with spaces"))
        assertFalse(BridgeRequestRegistry.isValidId("id/with/slash"))
        assertFalse(BridgeRequestRegistry.isValidId("ไทย"))
    }

    @Test
    fun duplicateIdCannotReplaceOriginalOwner() {
        val registry = BridgeRequestRegistry()
        val first = Any()
        val duplicate = Any()

        assertTrue(registry.reserve("npage-1", first))
        assertFalse(registry.reserve("npage-1", duplicate))
        assertTrue(registry.isActive("npage-1"))
        assertFalse(registry.release("npage-1", duplicate))
        assertTrue(registry.isActive("npage-1"))
        assertTrue(registry.release("npage-1", first))
        assertFalse(registry.isActive("npage-1"))
    }

    @Test
    fun oldCompletionCannotReleaseNewerRequestWithSameId() {
        val registry = BridgeRequestRegistry()
        val oldOwner = Any()
        val newOwner = Any()

        assertTrue(registry.reserve("npage-2", oldOwner))
        assertTrue(registry.release("npage-2", oldOwner))
        assertTrue(registry.reserve("npage-2", newOwner))

        assertFalse(registry.release("npage-2", oldOwner))
        assertTrue(registry.isActive("npage-2"))
        assertTrue(registry.release("npage-2", newOwner))
    }

    @Test
    fun invalidIdNeverEntersRegistry() {
        val registry = BridgeRequestRegistry()
        assertFalse(registry.reserve("", Any()))
        assertFalse(registry.reserve("x".repeat(129), Any()))
        assertFalse(registry.isActive(""))
    }

    @Test
    fun concurrentDuplicateReservationHasExactlyOneWinner() {
        val registry = BridgeRequestRegistry()
        val owners = List(16) { Any() }
        val ready = CountDownLatch(owners.size)
        val start = CountDownLatch(1)
        val winners = AtomicInteger(0)
        val executor = Executors.newFixedThreadPool(owners.size)

        try {
            val futures = owners.map { owner ->
                executor.submit {
                    ready.countDown()
                    check(start.await(5, TimeUnit.SECONDS))
                    if (registry.reserve("same-page-id", owner)) winners.incrementAndGet()
                }
            }

            assertTrue("workers did not become ready", ready.await(5, TimeUnit.SECONDS))
            start.countDown()
            futures.forEach { it.get(5, TimeUnit.SECONDS) }

            assertEquals(1, winners.get())
            assertTrue(registry.isActive("same-page-id"))
            assertTrue(owners.any { registry.release("same-page-id", it) })
            assertFalse(registry.isActive("same-page-id"))
        } finally {
            start.countDown()
            executor.shutdownNow()
        }
    }
}

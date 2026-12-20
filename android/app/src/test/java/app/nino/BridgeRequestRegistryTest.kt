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
    @Test
    fun llmCancelDispatchesTheMatchingBridgeRequestFlagToGenerationOwner() {
        val registry = BridgeLlmCancellationRegistry()
        val flag = java.util.concurrent.atomic.AtomicBoolean(false)
        assertTrue(registry.register("chat-A", flag))

        var routedId = ""
        var routedFlag: java.util.concurrent.atomic.AtomicBoolean? = null
        assertTrue(registry.cancel("chat-A") { id, token ->
            routedId = id
            routedFlag = token
            token.set(true) // Mirrors the request-scoped cancellation accepted by NinoLlm.
        })

        assertEquals("chat-A", routedId)
        assertTrue(routedFlag === flag)
        assertTrue(flag.get())
        assertTrue(registry.release("chat-A", flag))
    }

    @Test
    fun llmCancelBeforeWorkerStartsAndStaleCleanupCannotAffectNextOwner() {
        val registry = BridgeLlmCancellationRegistry()
        val first = java.util.concurrent.atomic.AtomicBoolean(false)
        assertTrue(registry.register("chat-A", first))

        // A cancel message may arrive after llmOp registers but before its worker enters NinoLlm.chat.
        assertTrue(registry.cancel("chat-A") { _, token -> token.set(true) })
        assertTrue(first.get())
        assertTrue(registry.release("chat-A", first))

        val second = java.util.concurrent.atomic.AtomicBoolean(false)
        assertTrue(registry.register("chat-A", second))
        assertFalse(registry.release("chat-A", first))

        var routedFlag: java.util.concurrent.atomic.AtomicBoolean? = null
        assertTrue(registry.cancel("chat-A") { _, token ->
            routedFlag = token
            token.set(true)
        })
        assertTrue(routedFlag === second)
        assertTrue(second.get())
        assertTrue(registry.release("chat-A", second))
    }

    @Test
    fun llmCancelForUnknownOrFinishedRequestDoesNotInvokeGenerationOwner() {
        val registry = BridgeLlmCancellationRegistry()
        var calls = 0
        assertFalse(registry.cancel("missing") { _, _ -> calls++ })

        val flag = java.util.concurrent.atomic.AtomicBoolean(false)
        assertTrue(registry.register("chat-B", flag))
        assertTrue(registry.release("chat-B", flag))
        assertFalse(registry.cancel("chat-B") { _, _ -> calls++ })
        assertEquals(0, calls)
    }

}

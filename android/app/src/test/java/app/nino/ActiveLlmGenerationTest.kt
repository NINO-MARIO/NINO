package app.nino

import java.util.concurrent.atomic.AtomicBoolean
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ActiveLlmGenerationTest {
    @Test
    fun cancellingNonOwnerNeverStopsActiveGeneration() {
        val gate = ActiveLlmGeneration()
        val active = AtomicBoolean(false)
        val http = AtomicBoolean(false)
        var stopCalls = 0

        assertTrue(gate.begin("chat-A", active))
        assertFalse(gate.cancel("http-X", http) { stopCalls++ })

        assertTrue(http.get())
        assertFalse(active.get())
        assertTrue(gate.isActive("chat-A"))
        assertEquals(0, stopCalls)
    }

    @Test
    fun queuedRequestCancelledBeforeLockDoesNotClaimOrStopActiveOwner() {
        val gate = ActiveLlmGeneration()
        val active = AtomicBoolean(false)
        val queued = AtomicBoolean(false)
        var stopCalls = 0

        assertTrue(gate.begin("chat-A", active))
        assertFalse(gate.cancel("chat-B", queued) { stopCalls++ })
        gate.finish("chat-A")

        assertFalse(gate.begin("chat-B", queued))
        assertFalse(gate.isActive("chat-B"))
        assertEquals(0, stopCalls)
    }

    @Test
    fun activeRequestCancellationStopsExactlyOnce() {
        val gate = ActiveLlmGeneration()
        val active = AtomicBoolean(false)
        var stopCalls = 0

        assertTrue(gate.begin("chat-A", active))
        assertTrue(gate.cancel("chat-A", active) { stopCalls++ })
        assertFalse(gate.cancel("chat-A", active) { stopCalls++ })

        assertTrue(active.get())
        assertEquals(1, stopCalls)
        gate.finish("chat-A")
        assertFalse(gate.isActive("chat-A"))
    }

    @Test
    fun staleCancellationCannotStopNextGeneration() {
        val gate = ActiveLlmGeneration()
        val first = AtomicBoolean(false)
        val second = AtomicBoolean(false)
        var stopCalls = 0

        assertTrue(gate.begin("chat-A", first))
        gate.finish("chat-A")
        assertTrue(gate.begin("chat-B", second))

        assertFalse(gate.cancel("chat-A", first) { stopCalls++ })
        assertTrue(gate.isActive("chat-B"))
        assertFalse(second.get())
        assertEquals(0, stopCalls)
    }

    @Test
    fun cancelledRequestCannotBeginAndFinishIsIdentityScoped() {
        val gate = ActiveLlmGeneration()
        val cancelled = AtomicBoolean(false)
        val active = AtomicBoolean(false)

        gate.cancel("chat-A", cancelled) { throw AssertionError("no active generation to stop") }
        assertFalse(gate.begin("chat-A", cancelled))

        assertTrue(gate.begin("chat-B", active))
        gate.finish("chat-A")
        assertTrue(gate.isActive("chat-B"))
        assertFalse(active.get())
    }

    @Test
    fun cancelAndBeginAreSerializedByTheSameGate() {
        val gate = ActiveLlmGeneration()
        val cancelled = AtomicBoolean(false)
        var stopCalls = 0

        assertFalse(gate.cancel("chat-A", cancelled) { stopCalls++ })
        assertFalse(gate.begin("chat-A", cancelled))
        assertTrue(cancelled.get())
        assertEquals(0, stopCalls)
    }
}

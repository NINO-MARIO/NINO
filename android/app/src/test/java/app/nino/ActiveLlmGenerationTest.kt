package app.nino

import java.util.concurrent.CountDownLatch
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.TimeUnit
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
    fun nativeCancelFlagIsResetBeforeNextGenerationClaimsOwnership() {
        val gate = ActiveLlmGeneration()
        val nativeCancelled = AtomicBoolean(false)
        val first = AtomicBoolean(false)
        val second = AtomicBoolean(false)

        assertTrue(gate.begin("chat-A", first) { nativeCancelled.set(false) })
        assertTrue(gate.cancel("chat-A", first) { nativeCancelled.set(true) })
        gate.finish("chat-A")
        assertTrue(nativeCancelled.get())

        var resetObservedNoNewOwner = false
        assertTrue(gate.begin("chat-B", second) {
            resetObservedNoNewOwner = !gate.isActive("chat-B")
            nativeCancelled.set(false)
        })

        assertTrue(resetObservedNoNewOwner)
        assertFalse(nativeCancelled.get())
        assertTrue(gate.isActive("chat-B"))
    }

    @Test
    fun failedNativeResetDoesNotPublishAnOwnerOrBlockRetry() {
        val gate = ActiveLlmGeneration()
        val first = AtomicBoolean(false)
        val second = AtomicBoolean(false)

        try {
            gate.begin("chat-A", first) {
                throw IllegalStateException("native reset failed")
            }
            throw AssertionError("begin should propagate native reset failure")
        } catch (_: IllegalStateException) {
            // No generation may be published if the native reset failed.
        }

        assertFalse(gate.isActive("chat-A"))
        assertTrue(gate.begin("chat-B", second))
        assertTrue(gate.isActive("chat-B"))
    }

    @Test
    fun nativeResetIsSkippedForCancelledOrBusyRequest() {
        val gate = ActiveLlmGeneration()
        val cancelled = AtomicBoolean(true)
        val active = AtomicBoolean(false)
        val queued = AtomicBoolean(false)
        var resetCalls = 0

        assertFalse(gate.begin("cancelled", cancelled) { resetCalls++ })
        assertTrue(gate.begin("active", active) { resetCalls++ })
        assertFalse(gate.begin("queued", queued) { resetCalls++ })

        assertEquals(1, resetCalls)
        assertTrue(gate.isActive("active"))
    }

    @Test
    fun cancelWaitsForNativeResetAndCannotBeErasedBeforeGenerationStarts() {
        val gate = ActiveLlmGeneration()
        val cancelled = AtomicBoolean(false)
        val nativeCancelled = AtomicBoolean(true)
        val stopCalls = AtomicInteger(0)
        val resetEntered = CountDownLatch(1)
        val allowResetReturn = CountDownLatch(1)
        val beginDone = CountDownLatch(1)
        val cancelDone = CountDownLatch(1)
        val beginResult = AtomicBoolean(false)

        val beginThread = Thread {
            beginResult.set(gate.begin("chat-A", cancelled) {
                resetEntered.countDown()
                allowResetReturn.await()
                nativeCancelled.set(false)
            })
            beginDone.countDown()
        }
        beginThread.start()
        assertTrue(resetEntered.await(1, TimeUnit.SECONDS))

        val cancelThread = Thread {
            gate.cancel("chat-A", cancelled) {
                nativeCancelled.set(true)
                stopCalls.incrementAndGet()
            }
            cancelDone.countDown()
        }
        cancelThread.start()

        assertFalse("cancel must wait until reset and ownership publication finish",
            cancelDone.await(100, TimeUnit.MILLISECONDS))
        allowResetReturn.countDown()

        assertTrue(beginDone.await(1, TimeUnit.SECONDS))
        assertTrue(cancelDone.await(1, TimeUnit.SECONDS))
        beginThread.join(1000)
        cancelThread.join(1000)

        assertTrue(beginResult.get())
        assertTrue(cancelled.get())
        assertTrue(nativeCancelled.get())
        assertEquals(1, stopCalls.get())
        assertTrue(gate.isActive("chat-A"))
        gate.finish("chat-A")
    }

    @Test
    fun cancelAndBeginRaceHasOnlyTheTwoValidLinearizedOutcomes() {
        val gate = ActiveLlmGeneration()
        val cancelled = AtomicBoolean(false)
        val beginResult = AtomicBoolean(false)
        val stopCalls = AtomicInteger(0)
        val start = CountDownLatch(1)
        val done = CountDownLatch(2)

        val beginThread = Thread {
            start.await()
            beginResult.set(gate.begin("chat-A", cancelled))
            done.countDown()
        }
        val cancelThread = Thread {
            start.await()
            gate.cancel("chat-A", cancelled) { stopCalls.incrementAndGet() }
            done.countDown()
        }

        beginThread.start()
        cancelThread.start()
        start.countDown()
        done.await()
        beginThread.join()
        cancelThread.join()

        assertTrue(cancelled.get())
        if (beginResult.get()) {
            assertEquals(1, stopCalls.get())
            assertTrue(gate.isActive("chat-A"))
            gate.finish("chat-A")
        } else {
            assertEquals(0, stopCalls.get())
            assertFalse(gate.isActive("chat-A"))
        }
    }
    @Test
    fun failedNativeStopCanBeRetried() {
        val gate = ActiveLlmGeneration()
        val active = AtomicBoolean(false)
        var stopCalls = 0

        assertTrue(gate.begin("chat-A", active))
        try {
            gate.cancel("chat-A", active) {
                stopCalls++
                throw IllegalStateException("native stop failed")
            }
        } catch (_: IllegalStateException) {
            // The request remains cancelled, but the native stop may be retried.
        }

        assertTrue(active.get())
        assertTrue(gate.cancel("chat-A", active) { stopCalls++ })
        assertFalse(gate.cancel("chat-A", active) { stopCalls++ })
        assertEquals(2, stopCalls)
        gate.finish("chat-A")
    }


    @Test
    fun secondRequestCannotClaimTheSingleNativeSlotUntilOwnerFinishes() {
        val gate = ActiveLlmGeneration()
        val first = AtomicBoolean(false)
        val second = AtomicBoolean(false)

        assertTrue(gate.begin("chat-A", first))
        assertFalse(gate.begin("chat-B", second))
        assertTrue(gate.isActive("chat-A"))
        assertFalse(gate.isActive("chat-B"))

        gate.finish("chat-A")
        assertTrue(gate.begin("chat-B", second))
        assertTrue(gate.isActive("chat-B"))
    }

    @Test
    fun finishCannotReleaseOwnerUntilNativeStopReturns() {
        val gate = ActiveLlmGeneration()
        val active = AtomicBoolean(false)
        val stopCalls = AtomicInteger(0)
        val nativeEntered = CountDownLatch(1)
        val allowNativeReturn = CountDownLatch(1)
        val finishStarted = CountDownLatch(1)
        val finishDone = CountDownLatch(1)

        assertTrue(gate.begin("chat-A", active))

        val cancelThread = Thread {
            gate.cancel("chat-A", active) {
                stopCalls.incrementAndGet()
                nativeEntered.countDown()
                allowNativeReturn.await()
            }
        }
        cancelThread.start()
        assertTrue(nativeEntered.await(1, TimeUnit.SECONDS))

        val finishThread = Thread {
            finishStarted.countDown()
            gate.finish("chat-A")
            finishDone.countDown()
        }
        finishThread.start()
        assertTrue(finishStarted.await(1, TimeUnit.SECONDS))
        assertFalse("finish must wait while native stop owns the gate",
            finishDone.await(100, TimeUnit.MILLISECONDS))

        allowNativeReturn.countDown()
        assertTrue(finishDone.await(1, TimeUnit.SECONDS))
        cancelThread.join(1000)
        finishThread.join(1000)
        assertFalse(cancelThread.isAlive)
        assertFalse(finishThread.isAlive)

        val next = AtomicBoolean(false)
        assertTrue(gate.begin("chat-B", next))
        assertFalse(gate.cancel("chat-A", active) { stopCalls.incrementAndGet() })
        assertEquals(1, stopCalls.get())
        assertTrue(gate.isActive("chat-B"))
    }

}

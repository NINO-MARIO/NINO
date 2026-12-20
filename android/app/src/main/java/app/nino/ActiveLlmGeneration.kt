package app.nino

import java.util.concurrent.atomic.AtomicBoolean

/**
 * Request-scoped ownership for the single native LLM generation slot.
 *
 * The model lock serializes inference; this gate serializes ownership changes
 * with native cancellation so a stale request cannot stop a later generation.
 */
internal class ActiveLlmGeneration {
    private var activeRequestId: String? = null
    private var activeCancelRequested = false

    /**
     * Resets native per-generation cancellation state before publishing the new owner.
     * The reset runs under the same monitor as cancel(), so cancellation cannot land
     * between reset and ownership publication and then be erased by native reset.
     */
    @Synchronized
    fun begin(
        requestId: String,
        cancelled: AtomicBoolean,
        resetNative: () -> Unit = {}
    ): Boolean {
        require(requestId.isNotBlank()) { "requestId must not be blank" }
        if (cancelled.get() || activeRequestId != null) return false
        resetNative()
        activeRequestId = requestId
        activeCancelRequested = false
        return true
    }

    @Synchronized
    fun cancel(requestId: String, cancelled: AtomicBoolean, nativeStop: () -> Unit): Boolean {
        cancelled.set(true)
        if (activeRequestId != requestId || activeCancelRequested) return false
        // Mark the stop as issued only after the native call returns. If JNI throws,
        // a later cancellation attempt may retry instead of being silently suppressed.
        nativeStop()
        activeCancelRequested = true
        return true
    }

    @Synchronized
    fun finish(requestId: String) {
        if (activeRequestId == requestId) {
            activeRequestId = null
            activeCancelRequested = false
        }
    }

    @Synchronized
    fun isActive(requestId: String): Boolean = activeRequestId == requestId
}

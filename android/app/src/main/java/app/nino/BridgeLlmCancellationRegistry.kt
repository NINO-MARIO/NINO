package app.nino

import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Tracks the cancellation token for each in-flight NativeBridge LLM operation.
 * The callback is deliberately injected: production routes it to NinoLlm.cancelGeneration,
 * while JVM tests can verify request/flag ownership without loading JNI or Android.
 */
internal class BridgeLlmCancellationRegistry {
    private val requests = ConcurrentHashMap<String, AtomicBoolean>()

    fun register(requestId: String, flag: AtomicBoolean): Boolean =
        requestId.isNotEmpty() && requests.putIfAbsent(requestId, flag) == null

    fun cancel(requestId: String, cancelGeneration: (String, AtomicBoolean) -> Unit): Boolean {
        val flag = requests[requestId] ?: return false
        cancelGeneration(requestId, flag)
        return true
    }

    fun release(requestId: String, flag: AtomicBoolean): Boolean =
        requests.remove(requestId, flag)
}

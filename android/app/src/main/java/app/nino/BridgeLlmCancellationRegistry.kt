package app.nino

import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Tracks the cancellation token for each in-flight NativeBridge LLM operation.
 * The callback is injected so JVM tests can verify request/flag ownership without JNI.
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

    fun snapshot(): List<Pair<String, AtomicBoolean>> =
        requests.entries.map { entry -> entry.key to entry.value }

    fun clear() = requests.clear()
}

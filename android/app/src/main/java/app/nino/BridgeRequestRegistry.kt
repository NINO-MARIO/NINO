package app.nino

import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Owns request IDs for the lifetime of a native bridge operation.
 *
 * IDs are routing keys, not credentials. A duplicate cannot safely receive a
 * reply under the same ID because the existing JavaScript callback would own it.
 */
internal class BridgeRequestRegistry {
    private data class RequestOwner(val identity: Any, val cancellation: AtomicBoolean?)
    private val owners = ConcurrentHashMap<String, RequestOwner>()

    fun reserve(id: String, owner: Any, cancellation: AtomicBoolean? = null): Boolean {
        if (!isValidId(id)) return false
        return owners.putIfAbsent(id, RequestOwner(owner, cancellation)) == null
    }

    fun cancellation(id: String): AtomicBoolean? = owners[id]?.cancellation

    fun cancel(id: String): Boolean {
        val flag = owners[id]?.cancellation ?: return false
        flag.set(true)
        return true
    }

    fun cancelAll() {
        owners.values.forEach { it.cancellation?.set(true) }
    }

    fun release(id: String, owner: Any): Boolean {
        val current = owners[id] ?: return false
        if (current.identity !== owner) return false
        return owners.remove(id, current)
    }

    fun isActive(id: String): Boolean = owners.containsKey(id)

    companion object {
        const val MAX_ID_LENGTH = 128

        fun isValidId(id: String): Boolean {
            if (id.isEmpty() || id.length > MAX_ID_LENGTH) return false
            return id.all { c ->
                c in 'a'..'z' || c in 'A'..'Z' || c in '0'..'9' ||
                    c == '.' || c == '_' || c == ':' || c == '-'
            }
        }
    }
}

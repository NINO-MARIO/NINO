package app.nino

import java.util.concurrent.ConcurrentHashMap

/**
 * Owns request IDs for the lifetime of a native bridge operation.
 *
 * IDs are routing keys, not credentials. A duplicate cannot safely receive a
 * reply under the same ID because the existing JavaScript callback would own it.
 */
internal class BridgeRequestRegistry {
    private val owners = ConcurrentHashMap<String, Any>()

    fun reserve(id: String, owner: Any): Boolean {
        if (!isValidId(id)) return false
        return owners.putIfAbsent(id, owner) == null
    }

    fun release(id: String, owner: Any): Boolean = owners.remove(id, owner)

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

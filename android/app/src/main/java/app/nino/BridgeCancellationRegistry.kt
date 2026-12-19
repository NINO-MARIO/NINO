package app.nino

import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicBoolean

/** Request-scoped cancellation flags with bounded IDs and identity-safe cleanup. */
internal class BridgeCancellationRegistry {
    private val entries = ConcurrentHashMap<String, AtomicBoolean>()

    fun register(id: String, flag: AtomicBoolean): Boolean {
        if (!isValidRequestId(id)) return false
        return entries.putIfAbsent(id, flag) == null
    }

    fun get(id: String): AtomicBoolean? =
        if (isValidRequestId(id)) entries[id] else null

    fun remove(id: String, expected: AtomicBoolean): Boolean =
        if (isValidRequestId(id)) entries.remove(id, expected) else false

    companion object {
        const val MAX_ID_LENGTH = 128
        private val ID_PATTERN = Regex("[A-Za-z0-9._:-]{1,128}")

        fun isValidRequestId(id: String): Boolean =
            id.length in 1..MAX_ID_LENGTH && ID_PATTERN.matches(id)
    }
}

package app.nino

/**
 * Tracks bridge request IDs from acceptance through their terminal reply.
 *
 * IDs are correlation keys, not credentials. They must be non-blank, bounded,
 * and unique among in-flight requests so a duplicate cannot replace a cancel
 * handle or receive another request's completion.
 */
internal class BridgeRequestIds(private val maxLength: Int = 128) {
    private val active = HashSet<String>()

    @Synchronized
    fun claim(id: String): Boolean {
        if (id.isBlank() || id.length > maxLength) return false
        return active.add(id)
    }

    @Synchronized
    fun release(id: String) {
        active.remove(id)
    }

    @Synchronized
    fun isActive(id: String): Boolean = id in active
}

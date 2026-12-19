package app.nino

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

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
}

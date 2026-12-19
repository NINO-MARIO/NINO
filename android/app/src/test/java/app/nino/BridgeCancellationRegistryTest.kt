package app.nino

import java.util.concurrent.atomic.AtomicBoolean
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test

class BridgeCancellationRegistryTest {
    @Test fun acceptsExpectedIds() {
        assertTrue(BridgeCancellationRegistry.isValidRequestId("n1790000000000-42"))
        assertTrue(BridgeCancellationRegistry.isValidRequestId("request.v2:42_test"))
        assertTrue(BridgeCancellationRegistry.isValidRequestId("a".repeat(128)))
    }

    @Test fun rejectsEmptyOversizedAndUnexpectedCharacters() {
        assertFalse(BridgeCancellationRegistry.isValidRequestId(""))
        assertFalse(BridgeCancellationRegistry.isValidRequestId("a".repeat(129)))
        assertFalse(BridgeCancellationRegistry.isValidRequestId("request id"))
        assertFalse(BridgeCancellationRegistry.isValidRequestId("../request"))
        assertFalse(BridgeCancellationRegistry.isValidRequestId("รหัส"))
    }

    @Test fun duplicateRegistrationCannotReplaceExistingOwner() {
        val registry = BridgeCancellationRegistry()
        val first = AtomicBoolean(false)
        val second = AtomicBoolean(false)
        assertTrue(registry.register("same-id", first))
        assertFalse(registry.register("same-id", second))
        assertSame(first, registry.get("same-id"))
    }

    @Test fun oldCleanupCannotRemoveAnotherRegistration() {
        val registry = BridgeCancellationRegistry()
        val first = AtomicBoolean(false)
        val second = AtomicBoolean(false)
        assertTrue(registry.register("request-1", first))
        assertFalse(registry.remove("request-1", second))
        assertSame(first, registry.get("request-1"))
        assertTrue(registry.remove("request-1", first))
        assertNull(registry.get("request-1"))
    }

    @Test fun invalidIdsCannotEnterOrAddressRegistry() {
        val registry = BridgeCancellationRegistry()
        val flag = AtomicBoolean(false)
        assertFalse(registry.register("", flag))
        assertFalse(registry.register("x".repeat(129), flag))
        assertNull(registry.get(""))
        assertFalse(registry.remove("", flag))
    }
}

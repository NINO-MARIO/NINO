package app.nino

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class NativeModelLoadStateTest {
    @Test
    fun failedReplacementNeverAdvertisesThePreviousModelAsReady() {
        val state = NativeModelLoadState()
        state.markNativeLoadAttempted()
        state.markLoaded("model-A")
        assertTrue(state.loaded)
        assertEquals("model-A", state.loadedId)

        // Beginning a replacement clears the ready state before JNI operations.
        state.beginLoad()
        assertFalse(state.loaded)
        assertEquals("", state.loadedId)
        assertFalse(state.isLoadedFor("model-A"))
        // If native load throws, markLoaded is never reached.
        assertTrue(state.nativeMayBeLoaded)
    }

    @Test
    fun failedNativeLoadIsCleanedUpBeforeRetry() {
        val state = NativeModelLoadState()
        state.markNativeLoadAttempted()
        state.beginLoad()

        // Simulate a failed JNI load: the handle may be partially populated.
        assertFalse(state.loaded)
        assertTrue(state.nativeMayBeLoaded)

        // The next attempt must unload the uncertain handle before resetting/loading.
        state.beginLoad()
        assertTrue(state.nativeMayBeLoaded)
        state.markNativeUnloadSucceeded()
        assertFalse(state.nativeMayBeLoaded)
        state.markNativeLoadAttempted()
        state.markLoaded("model-B")

        assertTrue(state.loaded)
        assertEquals("model-B", state.loadedId)
        assertTrue(state.isLoadedFor("model-B"))
        assertFalse(state.isLoadedFor("model-A"))
    }

    @Test
    fun failedNativeUnloadKeepsCleanupMarkerButClearsReadyState() {
        val state = NativeModelLoadState()
        state.markNativeLoadAttempted()
        state.markLoaded("model-A")

        // markUnloaded runs before JNI unload; if JNI throws, the marker remains true.
        state.markUnloaded()
        assertFalse(state.loaded)
        assertEquals("", state.loadedId)
        assertTrue(state.nativeMayBeLoaded)

        // A later cleanup retry can clear the marker only after JNI confirms success.
        state.markNativeUnloadSucceeded()
        assertFalse(state.nativeMayBeLoaded)
    }
}

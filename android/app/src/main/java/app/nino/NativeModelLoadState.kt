package app.nino

/**
 * Separates the user-visible ready state from the JNI handle's uncertain load state.
 *
 * A JNI load can fail after partially touching the handle. In that case the app must report
 * the model as unavailable, but remember to attempt native cleanup before the next load.
 * All transitions are made while NinoLlm's model lock is held.
 */
internal class NativeModelLoadState {
    @Volatile private var loadedModel: String? = null

    @Volatile
    var nativeMayBeLoaded: Boolean = false
        private set

    val loaded: Boolean
        get() = loadedModel != null

    val loadedId: String
        get() = loadedModel ?: ""

    fun beginLoad() {
        loadedModel = null
    }

    fun markNativeUnloadSucceeded() {
        nativeMayBeLoaded = false
    }

    fun markNativeLoadAttempted() {
        nativeMayBeLoaded = true
    }

    fun markLoaded(modelId: String) {
        loadedModel = modelId
    }

    fun markUnloaded() {
        loadedModel = null
    }

    fun isLoadedFor(modelId: String): Boolean = loadedModel == modelId
}

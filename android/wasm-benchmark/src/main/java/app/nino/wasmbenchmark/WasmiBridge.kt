package app.nino.wasmbenchmark

/** JNI boundary for the test-only Wasmi runtime. No host imports or app permissions are exposed. */
internal class WasmiBridge {
    external fun nativeBenchmark(wasm: ByteArray, iterationsPerSample: Int): String

    companion object {
        init {
            System.loadLibrary("nino_wasmi_benchmark")
        }
    }
}

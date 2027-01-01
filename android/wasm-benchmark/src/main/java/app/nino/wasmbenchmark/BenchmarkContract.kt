package app.nino.wasmbenchmark

/** Shared intent keys only; this class deliberately has no runtime-engine dependencies. */
internal object BenchmarkContract {
    const val EXTRA_WASM = "fixture_wasm"
    const val EXTRA_ITERATIONS = "iterations_per_sample"
    const val EXTRA_REPORT = "benchmark_report"
    const val EXTRA_ERROR = "benchmark_error"
}

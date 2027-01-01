package app.nino.wasmbenchmark

import android.app.Activity
import android.os.Bundle
import android.os.Debug
import android.widget.TextView
import com.dylibso.chicory.runtime.ByteBufferMemory
import com.dylibso.chicory.runtime.Instance
import com.dylibso.chicory.wasm.Parser
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.util.concurrent.Executors
import kotlin.math.ceil

/** Runs only Chicory in its own Android process so its PSS is not mixed with Wasmi. */
internal class ChicoryBenchmarkActivity : Activity() {
    private val executor = Executors.newSingleThreadExecutor()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(TextView(this).apply { text = "Running Chicory interpreter benchmark…" })
        val wasm = intent.getByteArrayExtra(EXTRA_WASM)
        val iterations = intent.getIntExtra(EXTRA_ITERATIONS, DEFAULT_ITERATIONS)
        if (wasm == null || wasm.isEmpty()) {
            setResult(RESULT_CANCELED, intent().putExtra(EXTRA_ERROR, "missing_fixture"))
            finish()
            return
        }
        executor.execute {
            try {
                val report = runBenchmark(wasm, iterations)
                runOnUiThread {
                    setResult(RESULT_OK, intent().putExtra(EXTRA_REPORT, report.toString()))
                    finish()
                }
            } catch (error: Throwable) {
                runOnUiThread {
                    setResult(RESULT_CANCELED, intent().putExtra(
                        EXTRA_ERROR, error.javaClass.simpleName + ":" + (error.message ?: "unknown")
                    ))
                    finish()
                }
            }
        }
    }

    private fun runBenchmark(wasm: ByteArray, requestedIterations: Int): JSONObject {
        val iterations = requestedIterations.coerceIn(1, MAX_ITERATIONS)
        val cpuStart = Debug.threadCpuTimeNanos()
        val parseStart = System.nanoTime()
        val module = Parser.parse(ByteArrayInputStream(wasm))
        val parseNs = System.nanoTime() - parseStart

        val instantiateStart = System.nanoTime()
        val instance = Instance.builder(module)
            .withMemoryFactory { limits -> ByteBufferMemory(limits) }
            .build()
        val instantiateNs = System.nanoTime() - instantiateStart
        val add = instance.export("add")

        val firstStart = System.nanoTime()
        val first = add.apply(20L, 22L)[0]
        val firstCallNs = System.nanoTime() - firstStart
        check(first == 42L) { "Chicory fixture correctness failed" }

        repeat(WARMUP_SAMPLES) {
            repeat(iterations) { add.apply(20L, 22L) }
        }

        val samples = LongArray(SAMPLE_COUNT)
        var checksum = 0L
        repeat(SAMPLE_COUNT) { sample ->
            val start = System.nanoTime()
            repeat(iterations) { checksum += add.apply(20L, 22L)[0] }
            samples[sample] = System.nanoTime() - start
        }
        val expected = 42L * iterations * SAMPLE_COUNT
        check(checksum == expected) { "Chicory checksum mismatch" }

        val memoryInfo = Debug.MemoryInfo()
        Debug.getMemoryInfo(memoryInfo)
        return JSONObject()
            .put("version", "1.7.5")
            .put("mode", "interpreter")
            .put("memoryImplementation", "ByteBufferMemory")
            .put("engineInitNs", JSONObject.NULL)
            .put("parseNs", parseNs)
            .put("instantiateNs", instantiateNs)
            .put("firstCallNs", firstCallNs)
            .put("sampleCount", SAMPLE_COUNT)
            .put("iterationsPerSample", iterations)
            .put("batchP50Ns", percentile(samples, 0.50))
            .put("batchP95Ns", percentile(samples, 0.95))
            .put("batchMaxNs", samples.maxOrNull() ?: 0L)
            .put("checksum", checksum)
            .put("threadCpuNs", Debug.threadCpuTimeNanos() - cpuStart)
            .put("postRunPssKb", memoryInfo.totalPss)
            .put("processPssScope", "isolated_chicory_process")
            .put("runtimeCompiler", "NOT_ENABLED")
    }

    private fun percentile(values: LongArray, quantile: Double): Long {
        val sorted = values.sorted()
        val index = (ceil(quantile * sorted.size).toInt() - 1).coerceIn(0, sorted.lastIndex)
        return sorted[index]
    }

    override fun onDestroy() {
        executor.shutdownNow()
        super.onDestroy()
    }

    private fun intent() = android.content.Intent()

    companion object {
        const val EXTRA_WASM = "fixture_wasm"
        const val EXTRA_ITERATIONS = "iterations_per_sample"
        const val EXTRA_REPORT = "benchmark_report"
        const val EXTRA_ERROR = "benchmark_error"
        private const val DEFAULT_ITERATIONS = 1_000
        private const val MAX_ITERATIONS = 100_000
        private const val SAMPLE_COUNT = 30
        private const val WARMUP_SAMPLES = 5
    }
}

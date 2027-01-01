package app.nino.wasmbenchmark

import android.app.Activity
import android.os.Bundle
import android.os.Debug
import android.widget.TextView
import org.json.JSONObject
import java.util.concurrent.Executors

/** Runs only the Wasmi JNI library in its own Android process for comparable process PSS. */
internal class WasmiBenchmarkActivity : Activity() {
    private val executor = Executors.newSingleThreadExecutor()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(TextView(this).apply { text = "Running Wasmi interpreter benchmark…" })
        val wasm = intent.getByteArrayExtra(ChicoryBenchmarkActivity.EXTRA_WASM)
        val iterations = intent.getIntExtra(ChicoryBenchmarkActivity.EXTRA_ITERATIONS, 1_000)
        if (wasm == null || wasm.isEmpty()) {
            setResult(RESULT_CANCELED, android.content.Intent().putExtra(
                ChicoryBenchmarkActivity.EXTRA_ERROR, "missing_fixture"
            ))
            finish()
            return
        }
        executor.execute {
            try {
                val cpuStart = Debug.threadCpuTimeNanos()
                val raw = WasmiBridge().nativeBenchmark(wasm, iterations)
                val cpuNs = Debug.threadCpuTimeNanos() - cpuStart
                val report = JSONObject(raw)
                check(!report.has("error")) { "Wasmi native benchmark failed" }

                val memoryInfo = Debug.MemoryInfo()
                Debug.getMemoryInfo(memoryInfo)
                report.put("version", "2.0.6")
                    .put("mode", "Rust interpreter via JNI")
                    .put("threadCpuNs", cpuNs)
                    .put("postRunPssKb", memoryInfo.totalPss)
                    .put("processPssScope", "isolated_wasmi_process")

                runOnUiThread {
                    setResult(RESULT_OK, android.content.Intent().putExtra(
                        ChicoryBenchmarkActivity.EXTRA_REPORT, report.toString()
                    ))
                    finish()
                }
            } catch (error: Throwable) {
                runOnUiThread {
                    setResult(RESULT_CANCELED, android.content.Intent().putExtra(
                        ChicoryBenchmarkActivity.EXTRA_ERROR,
                        error.javaClass.simpleName + ":" + (error.message ?: "unknown")
                    ))
                    finish()
                }
            }
        }
    }

    override fun onDestroy() {
        executor.shutdownNow()
        super.onDestroy()
    }
}

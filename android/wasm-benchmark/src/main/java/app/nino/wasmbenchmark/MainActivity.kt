package app.nino.wasmbenchmark

import android.app.Activity
import android.os.Build
import android.os.Bundle
import android.os.Debug
import android.content.Intent
import android.net.Uri
import android.view.ViewGroup
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import com.dylibso.chicory.runtime.ByteBufferMemory
import com.dylibso.chicory.runtime.Instance
import com.dylibso.chicory.wasm.Parser
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.File
import java.security.MessageDigest
import java.time.Instant
import java.util.concurrent.Executors
import kotlin.math.ceil

/**
 * Standalone benchmark app. It is deliberately not a dependency of :app and has no
 * INTERNET permission. Results are measurements from this process, not CI estimates.
 */
class MainActivity : Activity() {
    private val executor = Executors.newSingleThreadExecutor()
    private lateinit var statusView: TextView
    private lateinit var reportView: TextView
    private lateinit var saveButton: Button
    private var latestReport: String? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val title = TextView(this).apply {
            text = "NINO · WASM Runtime Benchmark"
            textSize = 22f
            setPadding(0, 0, 0, 18)
        }
        statusView = TextView(this).apply {
            text = "พร้อมทดสอบ · Chicory 1.7.5 / Wasmi 2.0.6"
            textSize = 15f
            setPadding(0, 0, 0, 12)
        }
        reportView = TextView(this).apply {
            text = "ทดสอบด้วย fixture เดียวกัน ไม่มี network หรือ host imports"
            textSize = 13f
            setTextIsSelectable(true)
        }
        val runButton = Button(this).apply {
            text = "เริ่มทดสอบทั้งสอง Runtime"
            setOnClickListener { runBenchmark() }
        }
        saveButton = Button(this).apply {
            text = "บันทึก JSON"
            isEnabled = false
            setOnClickListener { saveReport() }
        }

        val content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(24, 28, 24, 24)
            addView(title)
            addView(statusView)
            addView(runButton, LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
            ))
            addView(saveButton, LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
            ))
            addView(reportView)
        }
        setContentView(ScrollView(this).apply { addView(content) })
    }

    private fun runBenchmark() {
        statusView.text = "กำลังทดสอบ… อย่าปิดแอประหว่างเก็บตัวอย่าง"
        saveButton.isEnabled = false
        executor.execute {
            try {
                val wasm = readFixture()
                val fixtureHash = sha256(wasm)
                val iterationsPerSample = 1_000
                val chicory = runChicory(wasm, iterationsPerSample)
                val wasmi = runWasmi(wasm, iterationsPerSample)

                val report = JSONObject()
                    .put("schemaVersion", 1)
                    .put("createdAtUtc", Instant.now().toString())
                    .put("sourceSha", BuildConfig.SOURCE_SHA)
                    .put("device", JSONObject()
                        .put("manufacturer", Build.MANUFACTURER)
                        .put("model", Build.MODEL)
                        .put("androidRelease", Build.VERSION.RELEASE)
                        .put("apiLevel", Build.VERSION.SDK_INT)
                        .put("abis", Build.SUPPORTED_ABIS.joinToString(",")))
                    .put("environmentClass", "UNCLASSIFIED_RECORD_DEVICE_TYPE_MANUALLY")
                    .put("fixture", JSONObject()
                        .put("sha256", fixtureHash)
                        .put("bytes", wasm.size)
                        .put("exports", "add,memory")
                        .put("initialMemoryBytes", 65_536)
                        .put("declaredMaximumMemoryPages", 4)
                        .put("imports", 0))
                    .put("protocol", JSONObject()
                        .put("warmupSamples", 5)
                        .put("sampleCount", 30)
                        .put("iterationsPerSample", iterationsPerSample)
                        .put("percentiles", "nearest-rank p50/p95 over 30 batch durations")
                        .put("cancellation", "NOT_RUN")
                        .put("fuelExhaustion", "NOT_RUN")
                        .put("deniedImportFixture", "NOT_RUN")
                        .put("peakMemory", "NOT_MEASURED; PSS is a post-run snapshot"))
                    .put("engines", JSONObject()
                        .put("chicory", chicory)
                        .put("wasmi", wasmi))
                    .toString(2)

                latestReport = report
                runOnUiThread {
                    statusView.text = "ทดสอบเสร็จแล้ว · ตรวจ checksum ผ่าน"
                    reportView.text = report
                    saveButton.isEnabled = true
                }
            } catch (error: Throwable) {
                runOnUiThread {
                    statusView.text = "ทดสอบไม่สำเร็จ"
                    reportView.text = error.javaClass.simpleName + ": " + (error.message ?: "unknown")
                    saveButton.isEnabled = false
                }
            }
        }
    }

    private fun runChicory(wasm: ByteArray, iterations: Int): JSONObject {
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
            .put("runtimeCompiler", "NOT_ENABLED")
    }

    private fun runWasmi(wasm: ByteArray, iterations: Int): JSONObject {
        val cpuStart = Debug.threadCpuTimeNanos()
        val raw = WasmiBridge().nativeBenchmark(wasm, iterations)
        val cpuNs = Debug.threadCpuTimeNanos() - cpuStart
        val result = JSONObject(raw)
        check(!result.has("error")) { "Wasmi native benchmark failed" }

        val memoryInfo = Debug.MemoryInfo()
        Debug.getMemoryInfo(memoryInfo)
        result.put("version", "2.0.6")
            .put("mode", "Rust interpreter via JNI")
            .put("threadCpuNs", cpuNs)
            .put("postRunPssKb", memoryInfo.totalPss)
        return result
    }

    private fun readFixture(): ByteArray {
        val hex = assets.open("fixture.hex").bufferedReader().use { it.readText() }
            .filterNot { it.isWhitespace() }
        require(hex.isNotEmpty() && hex.length % 2 == 0) { "Invalid shared WASM fixture hex" }
        return ByteArray(hex.length / 2) { index ->
            hex.substring(index * 2, index * 2 + 2).toInt(16).toByte()
        }
    }

    private fun sha256(bytes: ByteArray): String =
        MessageDigest.getInstance("SHA-256").digest(bytes)
            .joinToString("") { "%02x".format(it) }

    private fun percentile(values: LongArray, quantile: Double): Long {
        val sorted = values.sorted()
        val index = (ceil(quantile * sorted.size).toInt() - 1).coerceIn(0, sorted.lastIndex)
        return sorted[index]
    }

    private fun saveReport() {
        if (latestReport == null) return
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "application/json"
            putExtra(Intent.EXTRA_TITLE, "nino-wasm-benchmark.json")
        }
        startActivityForResult(intent, REQUEST_SAVE_REPORT)
    }

    @Deprecated("Deprecated by Android, retained for the API-26 compatible document picker")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != REQUEST_SAVE_REPORT || resultCode != RESULT_OK) return
        val uri: Uri = data?.data ?: return
        try {
            contentResolver.openOutputStream(uri)?.bufferedWriter()?.use {
                it.write(latestReport ?: return)
            }
            statusView.text = "บันทึกรายงาน JSON แล้ว"
        } catch (error: Throwable) {
            statusView.text = "บันทึกไม่สำเร็จ: " + (error.message ?: "unknown")
        }
    }

    override fun onDestroy() {
        executor.shutdownNow()
        super.onDestroy()
    }

    companion object {
        private const val SAMPLE_COUNT = 30
        private const val WARMUP_SAMPLES = 5
        private const val REQUEST_SAVE_REPORT = 7102
    }
}

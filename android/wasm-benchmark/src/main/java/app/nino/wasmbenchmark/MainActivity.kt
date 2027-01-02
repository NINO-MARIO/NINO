package app.nino.wasmbenchmark

import android.app.Activity
import android.content.ContentValues
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.view.ViewGroup
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import org.json.JSONObject
import java.io.File
import java.security.MessageDigest
import java.time.Instant

/** Orchestrates two isolated engine processes and exports their common evidence report. */
class MainActivity : Activity() {
    private lateinit var statusView: TextView
    private lateinit var reportView: TextView
    private lateinit var runButton: Button
    private lateinit var saveButton: Button
    private var latestReport: String? = null
    private var fixture: ByteArray? = null
    private var fixtureHash: String = ""
    private var chicoryReport: JSONObject? = null
    private var chicoryStartedNs: Long = 0L
    private var wasmiStartedNs: Long = 0L
    private var chicoryRoundTripNs: Long = 0L
    private var wasmiRoundTripNs: Long = 0L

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
            text = "ใช้ fixture เดียวกัน โดยแยก Runtime คนละ Android process"
            textSize = 13f
            setTextIsSelectable(true)
        }
        runButton = Button(this).apply {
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
        try {
            fixture = readFixture()
            fixtureHash = sha256(fixture!!)
            chicoryReport = null
            latestReport = null
            saveButton.isEnabled = false
            runButton.isEnabled = false
            statusView.text = "กำลังทดสอบ Chicory ใน process แยก…"
            chicoryStartedNs = System.nanoTime()
            val intent = Intent(this, ChicoryBenchmarkActivity::class.java).apply {
                putExtra(BenchmarkContract.EXTRA_WASM, fixture)
                putExtra(BenchmarkContract.EXTRA_ITERATIONS, ITERATIONS_PER_SAMPLE)
            }
            startActivityForResult(intent, REQUEST_CHICORY)
        } catch (error: Throwable) {
            fail("เตรียม fixture ไม่สำเร็จ: " + (error.message ?: "unknown"))
        }
    }

    @Deprecated("Deprecated by Android, retained for the API-26 compatible process handoff")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        when (requestCode) {
            REQUEST_CHICORY -> {
                chicoryRoundTripNs = System.nanoTime() - chicoryStartedNs
                if (resultCode != RESULT_OK) {
                    fail("Chicory ไม่สำเร็จ: " + (data?.getStringExtra(BenchmarkContract.EXTRA_ERROR) ?: "unknown"))
                    return
                }
                try {
                    chicoryReport = JSONObject(
                        data?.getStringExtra(BenchmarkContract.EXTRA_REPORT)
                            ?: error("Chicory report missing")
                    )
                    statusView.text = "Chicory ผ่าน checksum · กำลังทดสอบ Wasmi ใน process แยก…"
                    wasmiStartedNs = System.nanoTime()
                    val intent = Intent(this, WasmiBenchmarkActivity::class.java).apply {
                        putExtra(BenchmarkContract.EXTRA_WASM, fixture)
                        putExtra(BenchmarkContract.EXTRA_ITERATIONS, ITERATIONS_PER_SAMPLE)
                    }
                    startActivityForResult(intent, REQUEST_WASMI)
                } catch (error: Throwable) {
                    fail("อ่านผล Chicory ไม่สำเร็จ: " + (error.message ?: "unknown"))
                }
            }
            REQUEST_WASMI -> {
                wasmiRoundTripNs = System.nanoTime() - wasmiStartedNs
                if (resultCode != RESULT_OK) {
                    fail("Wasmi ไม่สำเร็จ: " + (data?.getStringExtra(BenchmarkContract.EXTRA_ERROR) ?: "unknown"))
                    return
                }
                try {
                    val wasmi = JSONObject(
                        data?.getStringExtra(BenchmarkContract.EXTRA_REPORT)
                            ?: error("Wasmi report missing")
                    )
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
                        .put("benchmarkApkBytes", File(applicationInfo.sourceDir).length())
                        .put("fixture", JSONObject()
                            .put("sha256", fixtureHash)
                            .put("bytes", fixture?.size ?: 0)
                            .put("exports", "add,memory")
                            .put("initialMemoryBytes", 65_536)
                            .put("declaredMaximumMemoryPages", 4)
                            .put("imports", 0))
                        .put("protocol", JSONObject()
                            .put("warmupSamples", 5)
                            .put("sampleCount", 30)
                            .put("iterationsPerSample", ITERATIONS_PER_SAMPLE)
                            .put("percentiles", "nearest-rank p50/p95 over 30 batch durations")
                            .put("engineOrder", "CHICORY_THEN_WASMI")
                            .put("engineProcesses", "separate Android processes; PSS is scoped to each engine process")
                            .put("chicoryProcessRoundTripNs", chicoryRoundTripNs)
                            .put("wasmiProcessRoundTripNs", wasmiRoundTripNs)
                            .put("cancellation", "NOT_RUN")
                            .put("fuelExhaustion", "NOT_RUN")
                            .put("deniedImportFixture", "NOT_RUN")
                            .put("peakMemory", "NOT_MEASURED; PSS is a post-run process snapshot"))
                        .put("engines", JSONObject()
                            .put("chicory", chicoryReport)
                            .put("wasmi", wasmi))
                        .toString(2)

                    latestReport = report
                    statusView.text = "ทดสอบเสร็จแล้ว · checksum ทั้งสอง Runtime ผ่าน"
                    reportView.text = report
                    saveButton.isEnabled = true
                    runButton.isEnabled = true
                } catch (error: Throwable) {
                    fail("ประกอบรายงานไม่สำเร็จ: " + (error.message ?: "unknown"))
                }
            }
        }
    }

    private fun fail(message: String) {
        statusView.text = "ทดสอบไม่สำเร็จ"
        reportView.text = message
        runButton.isEnabled = true
        saveButton.isEnabled = false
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

    private fun saveReport() {
        val report = latestReport ?: return
        val fileName = "nino-wasm-benchmark-" + System.currentTimeMillis() + ".json"
        try {
            val location = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                saveToDownloads(fileName, report)
            } else {
                saveToAppDocuments(fileName, report)
            }
            statusView.text = "บันทึกรายงาน JSON แล้ว: " + location
        } catch (error: Throwable) {
            statusView.text = "บันทึกไม่สำเร็จ: " + (error.message ?: "unknown")
        }
    }

    private fun saveToDownloads(fileName: String, report: String): String {
        val collection = MediaStore.Downloads.EXTERNAL_CONTENT_URI
        val values = ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, fileName)
            put(MediaStore.MediaColumns.MIME_TYPE, "application/json")
            put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/NINO")
            put(MediaStore.MediaColumns.IS_PENDING, 1)
        }
        val uri = contentResolver.insert(collection, values)
            ?: error("Android Downloads provider did not create a report destination")
        try {
            val output = contentResolver.openOutputStream(uri, "w")
                ?: error("Android Downloads provider did not open the report destination")
            output.bufferedWriter(Charsets.UTF_8).use { it.write(report) }
            val completedValues = ContentValues().apply {
                put(MediaStore.MediaColumns.IS_PENDING, 0)
            }
            check(contentResolver.update(uri, completedValues, null, null) > 0) {
                "Android Downloads provider did not publish the completed report"
            }
            return Environment.DIRECTORY_DOWNLOADS + "/NINO/" + fileName
        } catch (error: Throwable) {
            contentResolver.delete(uri, null, null)
            throw error
        }
    }

    private fun saveToAppDocuments(fileName: String, report: String): String {
        val documentsRoot = getExternalFilesDir(Environment.DIRECTORY_DOCUMENTS) ?: filesDir
        val directory = File(documentsRoot, "NINO")
        if (!directory.isDirectory && !directory.mkdirs()) {
            error("Could not create the app-specific Documents directory")
        }
        val destination = File(directory, fileName)
        destination.writeText(report, Charsets.UTF_8)
        return destination.absolutePath
    }

    companion object {
        private const val ITERATIONS_PER_SAMPLE = 1_000
        private const val REQUEST_CHICORY = 7101
        private const val REQUEST_WASMI = 7102
    }
}

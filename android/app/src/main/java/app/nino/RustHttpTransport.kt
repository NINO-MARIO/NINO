package app.nino

import android.content.Context
import java.nio.ByteBuffer
import java.nio.CharBuffer
import java.nio.charset.CodingErrorAction
import java.nio.charset.StandardCharsets

internal interface RustHttpSink {
    fun onResponse(status: Int)
    fun onChunk(bytes: ByteArray)
}

/**
 * Thin Kotlin/JNI adapter. Vault ownership and request authorization remain in NativeBridge;
 * this class only transfers a bounded request to the Rust transport.
 */
internal object RustHttpTransport {
    @Volatile
    var isReady: Boolean = false
        private set

    private external fun nativeInit(context: Context): Boolean
    private external fun nativeRegister(requestId: String): Boolean
    private external fun nativeRequest(
        requestId: String,
        url: String,
        method: String,
        headersJson: String,
        body: ByteArray,
        maxBytes: Long,
        timeoutMs: Long,
        sink: RustHttpSink
    ): String
    private external fun nativeCancel(requestId: String)
    private external fun nativeCancelAll()

    @Synchronized
    fun initialize(context: Context): Boolean {
        if (!BuildConfig.RUST_HTTP) return false
        if (isReady) return true
        return try {
            System.loadLibrary("nino_http")
            isReady = nativeInit(context.applicationContext)
            isReady
        } catch (_: Throwable) {
            isReady = false
            false
        }
    }

    fun register(requestId: String): Boolean =
        isReady && nativeRegister(requestId)

    fun request(
        requestId: String,
        url: String,
        method: String,
        headersJson: String,
        body: ByteArray,
        maxBytes: Long,
        timeoutMs: Long,
        sink: RustHttpSink
    ): String {
        check(isReady) { "Rust HTTP transport is not initialized" }
        return nativeRequest(requestId, url, method, headersJson, body, maxBytes, timeoutMs, sink)
    }

    fun cancel(requestId: String) {
        if (isReady) nativeCancel(requestId)
    }

    fun cancelAll() {
        if (isReady) nativeCancelAll()
    }
}

/** Preserves UTF-8 characters when a network chunk ends in the middle of a multibyte sequence. */
internal class RustHttpUtf8Decoder {
    private val decoder = StandardCharsets.UTF_8.newDecoder()
        .onMalformedInput(CodingErrorAction.REPLACE)
        .onUnmappableCharacter(CodingErrorAction.REPLACE)
    private var pending = ByteArray(0)
    private var finished = false

    fun push(bytes: ByteArray): String {
        check(!finished) { "decoder already finished" }
        return decode(bytes, false)
    }

    fun finish(): String {
        if (finished) return ""
        finished = true
        return decode(ByteArray(0), true)
    }

    private fun decode(next: ByteArray, end: Boolean): String {
        val combined = ByteArray(pending.size + next.size)
        System.arraycopy(pending, 0, combined, 0, pending.size)
        System.arraycopy(next, 0, combined, pending.size, next.size)
        val input = ByteBuffer.wrap(combined)
        val output = CharBuffer.allocate(combined.size * 2 + 8)
        val result = decoder.decode(input, output, end)
        if (result.isError) result.throwException()
        if (end) {
            val flushed = decoder.flush(output)
            if (flushed.isError) flushed.throwException()
            pending = ByteArray(0)
        } else {
            pending = ByteArray(input.remaining())
            input.get(pending)
        }
        output.flip()
        return output.toString()
    }
}

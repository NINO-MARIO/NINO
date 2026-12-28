package app.nino

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class RustHttpUtf8DecoderTest {
    @Test
    fun preservesThaiAndSupplementaryCharactersAcrossEveryByteBoundary() {
        val expected = "ภาษาไทย NINO 🧠✨"
        val bytes = expected.toByteArray(Charsets.UTF_8)
        val decoder = RustHttpUtf8Decoder()
        val actual = buildString {
            bytes.forEach { byte ->
                append(decoder.push(byteArrayOf(byte)))
            }
            append(decoder.finish())
        }
        assertEquals(expected, actual)
    }

    @Test
    fun finishIsIdempotentAndPushAfterFinishIsRejected() {
        val decoder = RustHttpUtf8Decoder()
        assertEquals("NINO", decoder.push("NINO".toByteArray(Charsets.UTF_8)))
        assertEquals("", decoder.finish())
        assertEquals("", decoder.finish())
        assertThrows(IllegalStateException::class.java) {
            decoder.push(byteArrayOf(0x41))
        }
    }
}

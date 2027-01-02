package app.nino

import java.util.Base64
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class HomeSecurityPolicyTest {
    @Test
    fun homeLlmPayloadIsUtf8EncodedBeforeEnteringJavascript() {
        val payload = """{"text":"ภาษาไทย \"quoted\" </script> );window.evil()","line":"first\\nsecond"}"""
        val script = HomeLlmEventScript.build("ninoHomeLlmDone", payload)
        assertNotNull(script)
        assertFalse(script!!.contains(payload))
        val encoded = Regex("""atob\('([A-Za-z0-9+/=]+)'\)""").find(script)?.groupValues?.get(1)
        assertNotNull(encoded)
        assertEquals(payload, String(Base64.getDecoder().decode(encoded), Charsets.UTF_8))
    }

    @Test
    fun homeLlmCallbackNamesAreAllowlisted() {
        assertNotNull(HomeLlmEventScript.build("ninoHomeLlmDone", "{}"))
        assertNotNull(HomeLlmEventScript.build("ninoHomeLlmError", "{}"))
        assertNotNull(HomeLlmEventScript.build("ninoHomeLlmProgress", "{}"))
        assertNull(HomeLlmEventScript.build("ninoHomeLlmDone);alert(1);//", "{}"))
        assertNull(HomeLlmEventScript.build("arbitraryGlobal", "{}"))
    }

    @Test
    fun documentWriteRequiresPickerContentUriAndExplicitWriteGrant() {
        assertTrue(HomeSaveUriPolicy.allows("content", "com.android.providers.downloads.documents", true))
        assertTrue(HomeSaveUriPolicy.allows("CONTENT", "example.provider", true))
        assertFalse(HomeSaveUriPolicy.allows("file", "example.provider", true))
        assertFalse(HomeSaveUriPolicy.allows("https", "example.provider", true))
        assertFalse(HomeSaveUriPolicy.allows("content", null, true))
        assertFalse(HomeSaveUriPolicy.allows("content", "example.provider", false))
    }
}

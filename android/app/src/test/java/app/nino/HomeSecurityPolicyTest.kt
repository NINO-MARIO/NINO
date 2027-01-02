package app.nino

import java.nio.file.Paths
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class HomeSecurityPolicyTest {
    @Test
    fun homeLlmPayloadIsStructuredDataNotExecutableJavascript() {
        val payload = """{"text":"ภาษาไทย \"quoted\" </script> );window.evil()","line":"first\\nsecond"}"""
        val message = HomeLlmEventMessage.build("ninoHomeLlmDone", payload)
        assertFalse(message == null)
        val envelope = JSONObject(message!!)
        assertEquals("nino-home-llm", envelope.getString("type"))
        assertEquals("ninoHomeLlmDone", envelope.getString("name"))
        assertEquals("ภาษาไทย \"quoted\" </script> );window.evil()", envelope.getJSONObject("payload").getString("text"))
    }

    @Test
    fun homeLlmMessageNamesAreAllowlisted() {
        assertFalse(HomeLlmEventMessage.build("ninoHomeLlmDone", "{}") == null)
        assertFalse(HomeLlmEventMessage.build("ninoHomeLlmError", "{}") == null)
        assertFalse(HomeLlmEventMessage.build("ninoHomeLlmProgress", "{}") == null)
        assertFalse(HomeLlmEventMessage.build("ninoHomeLlmChunk", "{}") == null)
        assertNull(HomeLlmEventMessage.build("ninoHomeLlmDone);alert(1);//", "{}"))
        assertNull(HomeLlmEventMessage.build("arbitraryGlobal", "{}"))
        assertNull(HomeLlmEventMessage.build("ninoHomeLlmDone", "not-json"))
    }

    @Test
    fun documentWriteRequiresGrantedExternalContentProviderAndSafePath() {
        assertTrue(HomeSaveUriPolicy.allows(
            "content", "com.android.providers.downloads.documents",
            Paths.get("/document/primary:Downloads/nino.txt"),
            "com.android.providers.downloads", "app.nino", true
        ))
        assertTrue(HomeSaveUriPolicy.allows(
            "CONTENT", "example.provider", Paths.get("/document/item/123"),
            "example.provider", "app.nino", true
        ))
        assertFalse(HomeSaveUriPolicy.allows(
            "file", "example.provider", Paths.get("/document/item/123"),
            "example.provider", "app.nino", true
        ))
        assertFalse(HomeSaveUriPolicy.allows(
            "https", "example.provider", Paths.get("/document/item/123"),
            "example.provider", "app.nino", true
        ))
        assertFalse(HomeSaveUriPolicy.allows(
            "content", null, Paths.get("/document/item/123"),
            "example.provider", "app.nino", true
        ))
        assertFalse(HomeSaveUriPolicy.allows(
            "content", "example.provider", Paths.get("/document/item/123"),
            "app.nino", "app.nino", true
        ))
        assertFalse(HomeSaveUriPolicy.allows(
            "content", "example.provider", Paths.get("/document/item/123"),
            "example.provider", "app.nino", false
        ))
        assertFalse(HomeSaveUriPolicy.allows(
            "content", "example.provider", Paths.get("/data/data/app.nino/shared_prefs/prefs.xml"),
            "example.provider", "app.nino", true
        ))
        assertFalse(HomeSaveUriPolicy.allows(
            "content", "example.provider", Paths.get("/document/../../data/data/app.nino/private.xml").normalize(),
            "example.provider", "app.nino", true
        ))
    }
}

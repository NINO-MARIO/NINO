package app.nino

import java.net.URL
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class NativeVaultPolicyTest {
    private fun allowed(name: String, url: String, header: String = "", query: String = "") =
        NativeBridge.allowsVaultTarget(name, URL(url), header, query)

    @Test
    fun githubTokenIsBoundToExactHttpsApiOrigin() {
        assertTrue(allowed("github_token", "https://api.github.com/repos/example/NINO"))
        assertTrue(allowed("github_token", "https://API.GITHUB.COM:443/repos/example/NINO"))
        assertFalse(allowed("github_token", "http://api.github.com/repos/example/NINO"))
        assertFalse(allowed("github_token", "https://api.github.com:444/repos/example/NINO"))
        assertFalse(allowed("github_token", "https://api.github.com.attacker.example/repos/example/NINO"))
        assertFalse(allowed("github_token", "https://api.github.com@attacker.example/repos/example/NINO"))
        assertFalse(allowed("github_token", "https://attacker.example/api.github.com/repos/example/NINO"))
    }

    @Test
    fun githubTokenCannotBeMovedToAnotherHeaderOrQuery() {
        assertFalse(allowed("github_token", "https://api.github.com/repos/example/NINO", header = "x-goog-api-key"))
        assertFalse(allowed("github_token", "https://api.github.com/repos/example/NINO", query = "access_token"))
        assertTrue(allowed("github_token", "https://api.github.com/repos/example/NINO"))
    }

    @Test
    fun geminiKeyIsBoundToGoogleGenerativeLanguageOrigin() {
        assertTrue(allowed("gemini_key", "https://generativelanguage.googleapis.com/v1beta/models", header = "x-goog-api-key"))
        assertTrue(allowed("gemini_key", "https://GENERATIVELANGUAGE.GOOGLEAPIS.COM:443/v1beta/models", header = "X-Goog-Api-Key"))
        assertFalse(allowed("gemini_key", "http://generativelanguage.googleapis.com/v1beta/models", header = "x-goog-api-key"))
        assertFalse(allowed("gemini_key", "https://generativelanguage.googleapis.com:444/v1beta/models", header = "x-goog-api-key"))
        assertFalse(allowed("gemini_key", "https://generativelanguage.googleapis.com.attacker.example/v1beta/models", header = "x-goog-api-key"))
        assertFalse(allowed("gemini_key", "https://generativelanguage.googleapis.com@attacker.example/v1beta/models", header = "x-goog-api-key"))
        assertFalse(allowed("gemini_key", "https://attacker.example/v1beta/models", header = "x-goog-api-key"))
    }

    @Test
    fun ninearmKeyIsBoundToExactGatewayOriginAndBearerOnly() {
        assertTrue(allowed("ninearm_key", "https://gateway.9arm.co/v1/chat/completions"))
        assertTrue(allowed("ninearm_key", "https://GATEWAY.9ARM.CO:443/v1/chat/completions"))
        assertFalse(allowed("ninearm_key", "http://gateway.9arm.co/v1/chat/completions"))
        assertFalse(allowed("ninearm_key", "https://gateway.9arm.co:444/v1/chat/completions"))
        assertFalse(allowed("ninearm_key", "https://gateway.9arm.co.attacker.example/v1"))
        assertFalse(allowed("ninearm_key", "https://gateway.9arm.co@attacker.example/v1"))
        assertFalse(allowed("ninearm_key", "https://gateway.9arm.co/v1", header = "x-api-key"))
        assertFalse(allowed("ninearm_key", "https://gateway.9arm.co/v1", query = "key"))
    }

    @Test
    fun openAiKeyIsBoundToExactResponsesOriginAndBearerOnly() {
        assertTrue(allowed("openai_key", "https://api.openai.com/v1/responses"))
        assertTrue(allowed("openai_key", "https://API.OPENAI.COM:443/v1/responses"))
        assertFalse(allowed("openai_key", "https://api.openai.com/v1/models"))
        assertFalse(allowed("openai_key", "https://api.openai.com/v1/keys"))
        assertFalse(allowed("openai_key", "https://api.openai.com/v1/../keys"))
        assertFalse(allowed("openai_key", "https://api.openai.com/v1/responses/../keys"))
        assertFalse(allowed("openai_key", "http://api.openai.com/v1/responses"))
        assertFalse(allowed("openai_key", "https://api.openai.com:444/v1/responses"))
        assertFalse(allowed("openai_key", "https://api.openai.com.attacker.example/v1/responses"))
        assertFalse(allowed("openai_key", "https://api.openai.com@attacker.example/v1/responses"))
        assertFalse(allowed("openai_key", "https://api.openai.com/v1/responses", header = "x-api-key"))
        assertFalse(allowed("openai_key", "https://api.openai.com/v1/responses", query = "key"))
        assertFalse(allowed("openai_key", "https://api.openai.com/v1/responses?redirect=evil"))
        assertFalse(allowed("openai_key", "https://api.openai.com/v1/responses#fragment"))
    }

    @Test
    fun retiredProxyCredentialsAreUnregisteredAndDenied() {
        assertFalse(allowed("claude_proxy_token", "https://api.anthropic.com/v1/messages"))
        assertFalse(allowed("gp_token", "https://generativelanguage.googleapis.com/v1beta/models"))
        assertNull(NativeBridge.vaultCredentialLabel("claude_proxy_token"))
        assertNull(NativeBridge.vaultCredentialLabel("gp_token"))
    }

    @Test
    fun everyRegisteredProviderCredentialHasAMissingKeyErrorLabel() {
        assertEquals("GitHub Token", NativeBridge.vaultCredentialLabel("github_token"))
        assertEquals("Gemini API key", NativeBridge.vaultCredentialLabel("gemini_key"))
        assertEquals("9arm API key", NativeBridge.vaultCredentialLabel("ninearm_key"))
        assertEquals("OpenAI API key", NativeBridge.vaultCredentialLabel("openai_key"))
        assertNull(NativeBridge.vaultCredentialLabel("unregistered_secret"))
    }

    @Test
    fun vaultAuthenticatedHttpErrorsNeverExposeTransportDetails() {
        val urlError = "failed to connect to https://proxy.example/v1?key=secret%2Bvalue"
        val headerError = "request failed with x-goog-api-key: secret-value"
        assertEquals(
            "คำขอที่ใช้ข้อมูลรับรองจากตู้นิรภัยล้มเหลว",
            NativeBridge.safeHttpErrorMessage(urlError, true)
        )
        assertEquals(
            "คำขอที่ใช้ข้อมูลรับรองจากตู้นิรภัยล้มเหลว",
            NativeBridge.safeHttpErrorMessage(headerError, true)
        )
        assertEquals("connection reset", NativeBridge.safeHttpErrorMessage("connection reset", false))
    }

    @Test
    fun vaultAuthenticatedNonSuccessResponsesDoNotForwardBodies() {
        assertFalse(NativeBridge.shouldForwardHttpBody(401, true))
        assertFalse(NativeBridge.shouldForwardHttpBody(500, true))
        assertTrue(NativeBridge.shouldForwardHttpBody(200, true))
        assertTrue(NativeBridge.shouldForwardHttpBody(401, false))
    }


    @Test
    fun unknownVaultCredentialsAreDeniedUntilTheyHaveAnExplicitPolicy() {
        assertFalse(allowed("unregistered_secret", "https://example.com/api"))
    }

    @Test
    fun geminiKeyCannotBeMovedToAnotherHeaderOrQuery() {
        assertFalse(allowed("gemini_key", "https://generativelanguage.googleapis.com/v1beta/models"))
        assertFalse(allowed("gemini_key", "https://generativelanguage.googleapis.com/v1beta/models", header = "Authorization"))
        assertFalse(allowed("gemini_key", "https://generativelanguage.googleapis.com/v1beta/models", header = "x-goog-api-key", query = "key"))
        assertTrue(allowed("gemini_key", "https://generativelanguage.googleapis.com/v1beta/models", header = "x-goog-api-key"))
    }
}

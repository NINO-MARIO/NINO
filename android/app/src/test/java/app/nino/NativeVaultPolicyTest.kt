package app.nino

import java.net.URL
import org.junit.Assert.assertFalse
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
        assertFalse(allowed("github_token", "https://api.github.com/repos/example/NINO", query = "key"))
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
    fun unknownVaultCredentialsAreDeniedUntilTheyHaveAnExplicitPolicy() {
        assertFalse(allowed("unregistered_secret", "https://example.com/api"))
    }

    @Test
    fun geminiKeyCannotBeMovedToAnotherHeaderOrQuery() {
        assertFalse(allowed("gemini_key", "https://generativelanguage.googleapis.com/v1beta/models"))
        assertFalse(allowed("gemini_key", "https://generativelanguage.googleapis.com/v1beta/models", header = "Authorization"))
        assertFalse(allowed("gemini_key", "https://generativelanguage.googleapis.com/v1beta/models", query = "key"))
        assertTrue(allowed("gemini_key", "https://generativelanguage.googleapis.com/v1beta/models", header = "x-goog-api-key"))
    }
}

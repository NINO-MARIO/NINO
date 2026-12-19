package app.nino

import java.net.URL
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class NativeVaultPolicyTest {
    private fun allowed(url: String, header: String = "", query: String = "") =
        NativeBridge.allowsVaultTarget("github_token", URL(url), header, query)

    @Test
    fun githubTokenIsBoundToExactHttpsApiOrigin() {
        assertTrue(allowed("https://api.github.com/repos/example/NINO"))
        assertTrue(allowed("https://API.GITHUB.COM:443/repos/example/NINO"))
        assertFalse(allowed("http://api.github.com/repos/example/NINO"))
        assertFalse(allowed("https://api.github.com:444/repos/example/NINO"))
        assertFalse(allowed("https://api.github.com.attacker.example/repos/example/NINO"))
        assertFalse(allowed("https://api.github.com@attacker.example/repos/example/NINO"))
        assertFalse(allowed("https://attacker.example/api.github.com/repos/example/NINO"))
    }

    @Test
    fun githubTokenCannotBeMovedToAnotherHeaderOrQuery() {
        assertFalse(allowed("https://api.github.com/repos/example/NINO", header = "x-goog-api-key"))
        assertFalse(allowed("https://api.github.com/repos/example/NINO", query = "key"))
        assertTrue(allowed("https://api.github.com/repos/example/NINO"))
    }
}

package app.nino

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ToolAuthorizationTest {
    private var now = 1_000L
    private var sequence = 0
    private fun subject(ttl: Long = 100L) = ToolAuthorization(
        clock = { now },
        tokenFactory = { "t".repeat(32) + (++sequence).toString() },
        ttlMs = ttl
    )

    @Test
    fun policyCatalogIncludesKnownReadWriteAndBlockedTools() {
        val auth = subject()
        assertEquals("T0", auth.policy("gh_tree")?.riskTier)
        assertFalse(auth.policy("gh_tree")!!.approvalRequired)
        assertEquals("T2", auth.policy("gh_edit")?.riskTier)
        assertTrue(auth.policy("gh_edit")!!.approvalRequired)
        assertEquals("T3", auth.policy("multi")?.riskTier)
        assertTrue(auth.policy("self_upgrade")!!.blocked)
        assertEquals("T3", auth.policy("unknown_tool")?.riskTier)
        assertNull(auth.policy("__proto__"))
    }

    @Test
    fun githubToolNetworkFlagsMatchRemoteAndLocalExecution() {
        val auth = subject()
        val remote = listOf(
            "gh_tree", "gh_outline", "gh_read", "gh_grep", "gh_history",
            "gh_multi_read", "gh_read_func", "gh_diagnose", "gh_push", "gh_edit",
            "gh_create", "gh_move", "gh_mkdir", "gh_commit", "gh_pr",
            "gh_pull", "gh_delete", "gh_restore"
        )
        val localOnly = listOf("gh_diff", "gh_status", "gh_discard")
        remote.forEach { name -> assertTrue("$name must disclose network access", auth.policy(name)!!.networkAccess) }
        localOnly.forEach { name -> assertFalse("$name must not claim network access", auth.policy(name)!!.networkAccess) }
        assertEquals("local-write", auth.policy("gh_push")!!.category)
    }

    @Test
    fun futureToolNamesDefaultToNativeT3Approval() {
        val auth = subject()
        val policy = auth.policy("future_tool_v2")
        assertNotNull(policy)
        assertEquals("T3", policy!!.riskTier)
        assertEquals("unclassified", policy.category)
        assertTrue(policy.approvalRequired)
        assertTrue(policy.mutatesState)
        assertTrue(policy.networkAccess)
        val grant = auth.issue("future_tool_v2", "request-future-001", emptyMap<String, Any?>())
        assertEquals("T3", grant.riskTier)
        assertTrue(grant.approvalRequired)
    }

    @Test
    fun grantIsBoundToToolRequestAndCanonicalArgumentsAndCanBeConsumedOnce() {
        val auth = subject()
        val args = linkedMapOf<String, Any?>(
            "path" to "src/a.js",
            "ops" to listOf(mapOf("op" to "replace", "with" to "new"))
        )
        val grant = auth.issue("gh_edit", "request-001", args)
        assertEquals("T2", grant.riskTier)
        assertTrue(grant.approvalRequired)
        assertTrue(auth.consume(grant.token, "gh_edit", "request-001", linkedMapOf(
            "ops" to listOf(mapOf("with" to "new", "op" to "replace")),
            "path" to "src/a.js"
        )))
        assertFalse(auth.consume(grant.token, "gh_edit", "request-001", args))
    }

    @Test
    fun mismatchedToolRequestOrArgumentsBurnsTheGrant() {
        val auth = subject()
        val args = mapOf("path" to "src/a.js")
        val wrongTool = auth.issue("gh_edit", "request-002", args)
        assertFalse(auth.consume(wrongTool.token, "gh_delete", "request-002", args))
        assertFalse(auth.consume(wrongTool.token, "gh_edit", "request-002", args))

        val wrongRequest = auth.issue("gh_edit", "request-003", args)
        assertFalse(auth.consume(wrongRequest.token, "gh_edit", "request-004", args))

        val wrongArgs = auth.issue("gh_edit", "request-005", args)
        assertFalse(auth.consume(wrongArgs.token, "gh_edit", "request-005", mapOf("path" to "src/b.js")))
    }

    @Test
    fun expiredGrantCannotBeConsumed() {
        val auth = subject(ttl = 50L)
        val grant = auth.issue("gh_edit", "request-006", mapOf("path" to "src/a.js"))
        now += 51L
        assertFalse(auth.consume(grant.token, "gh_edit", "request-006", mapOf("path" to "src/a.js")))
    }

    @Test
    fun revokeAndClearRemovePendingGrants() {
        val auth = subject()
        val first = auth.issue("gh_edit", "request-007", emptyMap<String, Any?>())
        assertTrue(auth.revoke(first.token))
        assertFalse(auth.consume(first.token, "gh_edit", "request-007", emptyMap<String, Any?>()))
        val second = auth.issue("gh_edit", "request-008", emptyMap<String, Any?>())
        auth.clear()
        assertFalse(auth.consume(second.token, "gh_edit", "request-008", emptyMap<String, Any?>()))
    }

    @Test
    fun argumentArrayOrderIsSignificant() {
        val auth = subject()
        val args = mapOf("calls" to listOf(mapOf("name" to "gh_read"), mapOf("name" to "gh_edit")))
        val grant = auth.issue("multi", "request-009", args)
        assertFalse(auth.consume(grant.token, "multi", "request-009",
            mapOf("calls" to listOf(mapOf("name" to "gh_edit"), mapOf("name" to "gh_read")))))
    }

    @Test
    fun approvalSummaryDoesNotRevealSecretsOrCommandBodies() {
        val auth = subject()
        val summary = auth.scopeSummary(mapOf(
            "repo" to "NINO-MARIO/NINO",
            "branch" to "feature/test",
            "path" to "src/main.js",
            "apiKey" to "secret-key",
            "body" to "private content",
            "cmd" to "dangerous command",
            "url" to "https://user:password@example.com:8443/v1/items?token=secret#fragment",
            "calls" to listOf(
                mapOf("name" to "gh_read", "args" to mapOf("repo" to "NINO-MARIO/NINO", "path" to "src/a.js")),
                mapOf("name" to "gh_edit", "args" to mapOf("path" to "src/b.js", "content" to "private nested body"))
            )
        ))
        assertTrue(summary.contains("NINO-MARIO/NINO"))
        assertTrue(summary.contains("src/main.js"))
        assertTrue(summary.contains("https://example.com:8443/v1/items"))
        assertTrue(summary.contains("gh_read"))
        assertTrue(summary.contains("gh_edit"))
        assertTrue(summary.contains("src/a.js"))
        assertTrue(summary.contains("src/b.js"))
        assertFalse(summary.contains("user:password"))
        assertFalse(summary.contains("token=secret"))
        assertFalse(summary.contains("secret-key"))
        assertFalse(summary.contains("private content"))
        assertFalse(summary.contains("dangerous command"))
        assertFalse(summary.contains("private nested body"))
    }

    @Test
    fun policyNamesAndGrantMetadataAreStable() {
        val auth = subject()
        val policy = auth.policy("gh_tree")
        assertNotNull(policy)
        val grant = auth.issue("gh_tree", "request-010", mapOf("depth" to 2))
        assertFalse(grant.approvalRequired)
        assertEquals("T0", grant.riskTier)
        assertTrue(grant.argsDigest.isNotEmpty())
    }
}

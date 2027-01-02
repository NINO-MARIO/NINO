package app.nino

import java.math.BigDecimal
import java.net.URI
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

/**
 * Host-owned tool policy and one-time authorization grants.
 *
 * NativeBridge must display Consent.ask before calling issue() for T2/T3 operations.
 */
internal class ToolAuthorization(
    private val clock: () -> Long = { System.currentTimeMillis() },
    private val tokenFactory: () -> String = { secureToken() },
    private val ttlMs: Long = DEFAULT_TTL_MS
) {
    data class Policy(
        val riskTier: String,
        val category: String,
        val approvalRequired: Boolean,
        val mutatesState: Boolean,
        val networkAccess: Boolean,
        val description: String,
        val blocked: Boolean = false
    )

    data class Grant(
        val token: String,
        val toolName: String,
        val requestId: String,
        val argsDigest: String,
        val riskTier: String,
        val approvalRequired: Boolean,
        val expiresAt: Long
    )

    private data class StoredGrant(val grant: Grant, val sessionId: String)

    private val sessionId = UUID.randomUUID().toString()
    private val grants = ConcurrentHashMap<String, StoredGrant>()

    fun policy(toolName: String): Policy? {
        if (!TOOL_NAME.matches(toolName)) return null
        return POLICIES[toolName] ?: UNCLASSIFIED_POLICY
    }
    fun allPolicies(): Map<String, Policy> = POLICIES

    fun issue(toolName: String, requestId: String, args: Any?): Grant {
        val policy = this.policy(toolName) ?: throw IllegalArgumentException("invalid tool name")
        if (policy.blocked) throw IllegalArgumentException("tool blocked by native policy")
        if (!TOOL_NAME.matches(toolName) || !REQUEST_ID.matches(requestId)) {
            throw IllegalArgumentException("invalid tool identity")
        }
        require(ttlMs in 1L..300_000L) { "invalid grant lifetime" }
        val digest = digest(args)
        val now = clock()
        purgeExpired(now)
        val token = tokenFactory()
        if (token.length !in 32..160 || grants.containsKey(token)) {
            throw IllegalStateException("invalid or duplicate grant token")
        }
        val grant = Grant(
            token = token,
            toolName = toolName,
            requestId = requestId,
            argsDigest = digest,
            riskTier = policy.riskTier,
            approvalRequired = policy.approvalRequired,
            expiresAt = now + ttlMs
        )
        grants[token] = StoredGrant(grant, sessionId)
        return grant
    }

    /** Removes the grant before validation, so even a failed consume cannot be replayed. */
    fun consume(token: String, toolName: String, requestId: String, args: Any?): Boolean {
        if (token.isBlank() || token.length > 160) return false
        val stored = grants.remove(token) ?: return false
        val grant = stored.grant
        if (stored.sessionId != sessionId || clock() > grant.expiresAt) return false
        if (toolName != grant.toolName || requestId != grant.requestId) return false
        return try {
            digest(args) == grant.argsDigest
        } catch (_: Exception) {
            false
        }
    }

    fun revoke(token: String): Boolean = grants.remove(token) != null
    fun clear() { grants.clear() }

    fun scopeSummary(args: Any?): String {
        val map = args as? Map<*, *> ?: return "ขอบเขต: ไม่ระบุ"
        val visibleKeys = listOf("repo", "owner", "branch", "path", "from", "to", "book", "page", "model", "provider", "title", "id", "tag", "method", "url")
        val parts = mutableListOf<String>()
        for (key in visibleKeys) {
            val value = map[key] ?: continue
            val safe = if (key == "url" && value is String) safeUrl(value) else safeScalar(value)
            if (safe == null) continue
            parts += "$key=$safe"
        }
        val hiddenKeys = listOf("content", "body", "text", "value", "code", "cmd", "query", "ops", "calls", "rows", "paths", "headers")
        for (key in hiddenKeys) {
            val value = map[key] ?: continue
            if (key == "calls" && value is Collection<*>) {
                parts += safeCallsSummary(value)
                continue
            }
            val count = when (value) {
                is String -> value.length
                is Collection<*> -> value.size
                is Map<*, *> -> value.size
                else -> value.toString().length
            }
            parts += "$key=(ซ่อนเนื้อหา, $count หน่วย)"
        }
        return if (parts.isEmpty()) "ขอบเขต: เครื่องมือและอาร์กิวเมนต์ที่ระบุ" else "ขอบเขต: " + parts.joinToString(" · ").take(500)
    }

    private fun safeUrl(value: String): String {
        return try {
            val uri = URI(value)
            val scheme = uri.scheme?.lowercase() ?: return "(URL ไม่ถูกต้อง)"
            val host = uri.host ?: return "(URL ไม่ถูกต้อง)"
            val port = if (uri.port >= 0) ":" + uri.port else ""
            val path = (uri.rawPath ?: "").replace(Regex("[\\r\\n\\u0000-\\u001f]"), " ").take(120)
            (scheme + "://" + host + port + path).take(180)
        } catch (_: Exception) {
            "(URL ไม่ถูกต้อง)"
        }
    }

    /** Summarize nested calls without showing payloads, commands, bodies, or secrets. */
    private fun safeCallsSummary(value: Collection<*>): String {
        val visibleKeys = listOf("repo", "owner", "branch", "path", "from", "to", "book", "page", "model", "provider", "title", "id", "tag", "method", "url")
        val summaries = value.take(8).map { item ->
            val call = item as? Map<*, *>
            val rawName = call?.get("name") as? String
            val name = rawName?.takeIf { TOOL_NAME.matches(it) } ?: "unknown_tool"
            val args = call?.get("args") as? Map<*, *>
            val fields = visibleKeys.mapNotNull { key ->
                val field = args?.get(key) ?: return@mapNotNull null
                val safe = if (key == "url" && field is String) safeUrl(field) else safeScalar(field)
                if (safe == null) null else key + "=" + safe
            }
            if (fields.isEmpty()) name else name + "{" + fields.joinToString(", ").take(120) + "}"
        }
        val remaining = (value.size - summaries.size).coerceAtLeast(0)
        val suffix = if (remaining > 0) ", +" + remaining + " more" else ""
        return "calls=[" + (summaries.joinToString("; ") + suffix).take(360) + "]"
    }

    private fun safeScalar(value: Any?): String? = when (value) {
        null -> null
        is String -> value.replace(Regex("[\\r\\n\\u0000-\\u001f]"), " ").take(100)
        is Number, is Boolean -> value.toString().take(40)
        is Collection<*> -> "(" + value.size + " รายการ)"
        is Map<*, *> -> "(" + value.size + " ฟิลด์)"
        else -> null
    }

    private fun digest(value: Any?): String {
        val canonical = canonicalJson(value)
        require(canonical.toByteArray(Charsets.UTF_8).size <= MAX_ARGS_BYTES) { "tool arguments too large" }
        val bytes = MessageDigest.getInstance("SHA-256").digest(canonical.toByteArray(Charsets.UTF_8))
        return bytes.joinToString("") { "%02x".format(it) }
    }

    private fun canonicalJson(value: Any?): String = when (value) {
        null -> "null"
        is String -> quote(value)
        is Boolean -> value.toString()
        is Byte, is Short, is Int, is Long, is BigDecimal -> number(value as Number)
        is Float -> { require(value.isFinite()) { "non-finite number" }; number(value) }
        is Double -> { require(value.isFinite()) { "non-finite number" }; number(value) }
        is Number -> number(value)
        is Map<*, *> -> {
            val entries = value.entries.map {
                val key = it.key as? String ?: throw IllegalArgumentException("JSON object key must be a string")
                key to it.value
            }.sortedBy { it.first }
            entries.joinToString(prefix = "{", postfix = "}", separator = ",") {
                quote(it.first) + ":" + canonicalJson(it.second)
            }
        }
        is List<*> -> value.joinToString(prefix = "[", postfix = "]", separator = ",") { canonicalJson(it) }
        is Array<*> -> value.toList().joinToString(prefix = "[", postfix = "]", separator = ",") { canonicalJson(it) }
        else -> throw IllegalArgumentException("unsupported JSON value")
    }

    private fun number(value: Number): String {
        val decimal = BigDecimal(value.toString())
        return if (decimal.compareTo(BigDecimal.ZERO) == 0) "0" else decimal.stripTrailingZeros().toPlainString()
    }

    private fun quote(value: String): String {
        val out = StringBuilder(value.length + 2).append('"')
        for (ch in value) {
            when (ch) {
                '"' -> out.append("\\\"")
                '\\' -> out.append("\\\\")
                '\b' -> out.append("\\b")
                '\u000c' -> out.append("\\f")
                '\n' -> out.append("\\n")
                '\r' -> out.append("\\r")
                '\t' -> out.append("\\t")
                else -> if (ch.code < 0x20) out.append("\\u%04x".format(ch.code)) else out.append(ch)
            }
        }
        return out.append('"').toString()
    }

    private fun purgeExpired(now: Long) {
        grants.entries.removeIf { now > it.value.grant.expiresAt }
    }

    companion object {
        const val DEFAULT_TTL_MS = 30_000L
        private const val MAX_ARGS_BYTES = 256 * 1024
        private val TOOL_NAME = Regex("^[a-z][a-z0-9_]{0,79}$")
        private val REQUEST_ID = Regex("^[A-Za-z0-9][A-Za-z0-9._:-]{2,127}$")
        private val random = SecureRandom()

        private fun secureToken(): String {
            val bytes = ByteArray(32)
            random.nextBytes(bytes)
            return bytes.joinToString("") { "%02x".format(it) }
        }

        private fun p(tier: String, category: String, approval: Boolean, mutates: Boolean, network: Boolean, description: String, blocked: Boolean = false) =
            Policy(tier, category, approval, mutates, network, description, blocked)

        private val UNCLASSIFIED_POLICY = p(
            "T3", "unclassified", true, true, true,
            "เครื่องมือนี้ยังไม่มี Native policy จึงจัดเป็น T3 และต้องอนุมัติทุกครั้ง"
        )

        private val POLICIES = mapOf(
            "gh_tree" to p("T0", "network-read", false, false, true, "อ่านโครงสร้างรีโป"),
            "gh_outline" to p("T0", "network-read", false, false, true, "อ่านโครงสร้างไฟล์"),
            "gh_read" to p("T0", "network-read", false, false, true, "อ่านไฟล์"),
            "gh_grep" to p("T0", "network-read", false, false, true, "ค้นหาข้อความในไฟล์"),
            "gh_diff" to p("T0", "local-read", false, false, false, "ตรวจ diff"),
            "gh_status" to p("T0", "local-read", false, false, false, "อ่านสถานะรีโป"),
            "gh_history" to p("T0", "network-read", false, false, true, "อ่านประวัติรีโป"),
            "gh_multi_read" to p("T0", "network-read", false, false, true, "อ่านหลายช่วงจากหลายไฟล์แบบอ่านอย่างเดียว"),
            "gh_read_func" to p("T0", "network-read", false, false, true, "อ่าน declaration ของฟังก์ชันหรือคลาส"),
            "gh_diagnose" to p("T0", "network-read", false, false, true, "วิเคราะห์ไฟล์แบบอ่านอย่างเดียว"),
            "knowledge_read" to p("T0", "local-read", false, false, false, "อ่านคลังความรู้"),
            "knowledge_search" to p("T0", "local-read", false, false, false, "ค้นคลังความรู้"),
            "self_diagnose" to p("T0", "local-read", false, false, false, "ตรวจสุขภาพระบบแบบอ่านอย่างเดียว"),
            "self_test" to p("T0", "local-read", false, false, false, "ตรวจสถานะระบบแบบอ่านอย่างเดียว"),
            "wallet" to p("T0", "local-read", false, false, false, "อ่านสถานะงบและความคืบหน้า"),
            "budget_check" to p("T0", "local-read", false, false, false, "ตรวจงบและความคืบหน้าปัจจุบัน"),
            "skill_load" to p("T0", "local-read", false, false, false, "อ่าน Skill.md ในเครื่อง"),
            "recall" to p("T0", "local-read", false, false, false, "ค้นคืนความทรงจำโดยคืนบริบทเดิมหลังอ่าน"),
            "outline" to p("T0", "local-read", false, false, false, "อ่านแผนที่ฟังก์ชันของไฟล์ในเซสชัน"),
            "read_range" to p("T0", "local-read", false, false, false, "อ่านช่วงบรรทัดของไฟล์ในเซสชัน"),
            "grep_files" to p("T0", "local-read", false, false, false, "ค้นข้อความในไฟล์ของเซสชัน"),
            "progress_check" to p("T0", "local-read", false, false, false, "อ่านความคืบหน้าและบริบทงาน"),
            "app_diag" to p("T0", "local-read", false, false, false, "อ่านรายงานวินิจฉัยระบบ"),
            "godview_list" to p("T0", "local-read", false, false, false, "อ่านรายการภาพตรวจสอบที่บันทึกไว้"),
            "lib_health" to p("T0", "local-read", false, false, false, "ตรวจสุขภาพคลังหนังสือแบบอ่านอย่างเดียว"),
            "cache_report" to p("T0", "local-read", false, false, false, "อ่านรายงานสถิติแคชพรอมต์"),
            "ask_user" to p("T1", "user-interaction", false, false, false, "หยุดรอคำตอบจากผู้ใช้"),
            "journal_note" to p("T2", "local-write", true, true, false, "แก้ไขสมุดบันทึกงาน"),
            "skill_save" to p("T2", "local-write", true, true, false, "เขียน Skill.md ในเครื่อง"),
            "skill_pull" to p("T2", "local-write", true, true, true, "อ่าน Skill.md จากรีโมตแล้วเขียนทับฉบับในเครื่องพร้อมสำรอง"),
            "skill_sync" to p("T2", "repository-write", true, true, true, "อ่านสถานะไฟล์แล้ว stage Skill.md สำหรับ commit"),
            "plan_table" to p("T2", "local-write", true, true, false, "บันทึกตารางแผนและอาจแก้ Skill.md"),
            "remember" to p("T2", "local-write", true, true, false, "เขียนหรือแก้ความทรงจำในเซสชัน"),
            "update_memory" to p("T2", "local-write", true, true, false, "เขียนความจำของเซสชัน"),
            "knowledge_write" to p("T2", "local-write", true, true, false, "เขียนคลังความรู้"),
            "gh_edit" to p("T2", "repository-write", true, true, true, "แก้ไขไฟล์ในรีโป"),
            "gh_create" to p("T2", "repository-write", true, true, true, "สร้างไฟล์ในรีโป"),
            "gh_move" to p("T2", "repository-write", true, true, true, "ย้ายไฟล์ในรีโป"),
            "gh_mkdir" to p("T2", "repository-write", true, true, true, "สร้างโฟลเดอร์ในรีโปผ่านไฟล์ .gitkeep"),
            "gh_commit" to p("T2", "repository-write", true, true, true, "สร้าง commit"),
            "gh_push" to p("T2", "local-write", true, true, true, "อ่านฐานจาก GitHub แล้วส่งไฟล์จากที่เก็บของ NINO เข้า stage ในเครื่อง"),
            "gh_pr" to p("T2", "repository-write", true, true, true, "สร้าง Pull Request"),
            "gh_pull" to p("T2", "repository-write", true, true, true, "ดึงการเปลี่ยนแปลงจากรีโมต"),
            "web_fetch" to p("T2", "network-read", true, false, true, "อ่านข้อมูลจากเครือข่าย"),
            "web_search" to p("T2", "network-read", true, false, true, "ค้นหาข้อมูลบนเครือข่าย"),
            "tool_recover" to p("T2", "local-write", true, true, false, "เรียกกระบวนการกู้คืนเครื่องมือ"),
            "edit" to p("T2", "local-write", true, true, false, "แก้ไขไฟล์ในเซสชัน"),
            "edit_batch" to p("T2", "local-write", true, true, false, "แก้ไขหลายจุดในไฟล์ของเซสชัน"),
            "undo" to p("T2", "local-write", true, true, false, "ย้อนการแก้ไขไฟล์ในเซสชัน"),
            "now" to p("T2", "local-log-write", true, true, false, "อ่านเวลาปัจจุบันและเขียนบันทึกเวลาในเครื่อง"),
            "delegate" to p("T2", "external-delegation", true, true, true, "ส่งงานและไฟล์ที่เลือกไปยังโมเดลภายนอกพร้อมบันทึกสถิติ"),
            "research" to p("T2", "research-write", true, true, true, "ค้นเว็บและโมเดลภายนอกก่อนสร้าง Skill ในคลัง"),
            "app_status" to p("T2", "network-read", true, false, true, "อ่านสถานะ OTA และสถานะระบบจากแหล่งระยะไกล"),
            "app_versions" to p("T2", "network-read", true, false, true, "อ่านประวัติเวอร์ชัน OTA"),
            "app_logs" to p("T2", "sensitive-local-read", true, false, false, "อ่าน log ภายในแอป"),
            "godview_snap" to p("T2", "screenshot-capture", true, true, false, "จับภาพหน้าจอและบันทึก snapshot"),
            "godview_compare" to p("T2", "sensitive-local-read", true, false, false, "อ่านและเปรียบเทียบ snapshot ภาพกับ DOM"),
            "godview_dom" to p("T2", "sensitive-local-read", true, false, false, "อ่านโครงสร้าง DOM ปัจจุบันของแอป"),
            "switch_mode" to p("T3", "autonomous-orchestration", true, true, true, "เริ่มวงจร Agent อัตโนมัติที่อาจเรียกเครื่องมือ GitHub แบบเขียนได้"),
            "multi" to p("T3", "tool-orchestration", true, true, true, "เรียกเครื่องมืออื่นต่อเนื่องได้สูงสุด 8 คำสั่ง"),
            "app_build" to p("T3", "system-build", true, true, true, "สร้างและติดตั้งเวอร์ชันแอปใหม่ผ่าน CI/OTA"),
            "app_rollback" to p("T3", "system-rollback", true, true, true, "ย้อนเวอร์ชันแอปและรีบูต"),
            "term_exec" to p("T3", "arbitrary-shell", true, true, true, "รันคำสั่ง Shell บนอุปกรณ์จริง"),
            "gh_delete" to p("T3", "destructive-write", true, true, true, "ลบไฟล์ในรีโป"),
            "gh_discard" to p("T3", "destructive-write", true, true, false, "ทิ้งการเปลี่ยนแปลง"),
            "gh_restore" to p("T3", "destructive-write", true, true, true, "คืนไฟล์จากประวัติ"),
            "run_js" to p("T3", "arbitrary-code", true, true, false, "รันโค้ดที่ส่งเข้ามาใน sandbox"),
            "self_upgrade" to p("T3", "system-upgrade", true, true, false, "การอัปเกรดระบบถูกปิดกั้นใน Tool Brain", true)
        )
    }
}

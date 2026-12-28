package app.nino

import android.content.Context
import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.os.Build
import org.json.JSONArray
import org.json.JSONObject

/**
 * ข้อมูลเครื่องและรายการแอปที่เปิดได้ ใช้ร่วมกันโดยหน้าโฮม แอปตั้งค่า และร้านแอป
 * ไม่มีสิทธิ์พิเศษ: แอปที่เปิดได้ดูผ่าน <queries> ใน manifest (MAIN + LAUNCHER) ไม่ต้องใช้ QUERY_ALL_PACKAGES
 */
object AppInfo {

    fun ownPackage(ctx: Context): PackageInfo? = try {
        ctx.packageManager.getPackageInfo(ctx.packageName, 0)
    } catch (e: PackageManager.NameNotFoundException) {
        null
    }

    /** JSON ของรุ่นเครื่อง เวอร์ชัน Android และเวอร์ชัน NINO */
    fun deviceJson(ctx: Context): String {
        val pi = ownPackage(ctx)
        val o = JSONObject()
        o.put("model", Build.MODEL ?: "")
        o.put("manufacturer", Build.MANUFACTURER ?: "")
        o.put("android", Build.VERSION.RELEASE ?: "")
        o.put("sdk", Build.VERSION.SDK_INT)
        o.put("appVersionName", pi?.versionName ?: "")
        @Suppress("DEPRECATION")
        o.put("appVersionCode", pi?.versionCode ?: 0)
        o.put("bridgeApi", NativeBridge.BRIDGE_API)
        return o.toString()
    }

    /** รายการแอปที่เปิดได้ในเครื่อง ไม่รวม NINO เอง เรียงตามชื่อ จำกัดไว้ 200 รายการ */
    fun launchableJson(ctx: Context): String {
        val pm = ctx.packageManager
        val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val found = pm.queryIntentActivities(intent, 0)
        val rows = ArrayList<Pair<String, String>>()
        val seen = HashSet<String>()
        for (ri in found) {
            val pkg = ri.activityInfo?.packageName ?: continue
            if (pkg == ctx.packageName || !seen.add(pkg)) continue
            val label = ri.loadLabel(pm)?.toString()?.trim().orEmpty().ifEmpty { pkg }
            rows.add(Pair(label, pkg))
        }
        rows.sortBy { it.first.lowercase() }
        val arr = JSONArray()
        for ((label, pkg) in rows.take(200)) {
            arr.put(JSONObject().put("id", pkg).put("label", label.take(24)))
        }
        return arr.toString()
    }

    /** เปิดแอปที่ติดตั้งแล้ว คืน false ถ้าเปิดไม่ได้ (ไม่ได้ติดตั้งหรือไม่มีหน้าเริ่มต้น) */
    fun launch(ctx: Context, pkg: String): Boolean {
        if (pkg == ctx.packageName) return false
        val i = ctx.packageManager.getLaunchIntentForPackage(pkg) ?: return false
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        return try {
            ctx.startActivity(i)
            true
        } catch (e: Exception) {
            false
        }
    }
}

package app.nino

import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.view.Gravity
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView

/**
 * Flux-Sim (build type sim เท่านั้น): หน้าโฮมแบบ launcher
 * วอลเปเปอร์ว่าง ไอคอนแอปคอลัมน์เดียว กดไอคอน NINO เพื่อเปิดแอปจริงในเครื่องนี้
 * ไม่มี WebView และไม่เรียก OTA ที่นี่
 */
class SimHomeActivity : Activity() {
    private fun dp(v: Int): Int = (v * resources.displayMetrics.density).toInt()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val root = FrameLayout(this)
        root.setBackgroundResource(R.drawable.sim_wallpaper)

        // แถบข้อความบนสุด บอกว่าเป็นโหมดทดสอบ (ไม่ใช่แถบสถานะของระบบ)
        val banner = TextView(this)
        banner.text = "FLUX-SIM · โหมดทดสอบ · OTA ปิด"
        banner.setTextColor(Color.parseColor("#3ff3ff"))
        banner.textSize = 11f
        banner.gravity = Gravity.CENTER
        banner.setPadding(0, dp(40), 0, 0)
        root.addView(
            banner,
            FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
        )

        // คอลัมน์ไอคอนเดียว วางชิดซ้ายบน พื้นที่ที่เหลือว่างไว้ตามแบบหน้าโฮม
        val column = LinearLayout(this)
        column.orientation = LinearLayout.VERTICAL
        column.setPadding(dp(20), dp(88), 0, 0)
        column.addView(
            appIcon(),
            LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT)
        )
        root.addView(
            column,
            FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT)
        )
        setContentView(root)
    }

    private fun appIcon(): LinearLayout {
        val item = LinearLayout(this)
        item.orientation = LinearLayout.VERTICAL
        item.gravity = Gravity.CENTER_HORIZONTAL
        item.isClickable = true
        item.setOnClickListener { startActivity(Intent(this, MainActivity::class.java)) }

        val icon = ImageView(this)
        icon.setImageResource(R.mipmap.ic_launcher)
        icon.setPadding(dp(8), dp(8), dp(8), dp(8))
        val frame = GradientDrawable()
        frame.setColor(Color.parseColor("#0b1a2e"))
        frame.setStroke(dp(2), Color.parseColor("#3ff3ff"))
        frame.cornerRadius = dp(18).toFloat()
        icon.background = frame
        item.addView(icon, LinearLayout.LayoutParams(dp(64), dp(64)))

        val label = TextView(this)
        label.text = "NINO"
        label.setTextColor(Color.parseColor("#f5fbff"))
        label.textSize = 11f
        label.gravity = Gravity.CENTER
        label.setPadding(0, dp(6), 0, 0)
        item.addView(label, LinearLayout.LayoutParams(dp(72), ViewGroup.LayoutParams.WRAP_CONTENT))
        return item
    }
}

package app.nino

import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.view.Gravity
import android.view.ViewGroup
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView

/**
 * Flux-Sim (build type sim เท่านั้น): หน้าโฮมของเครื่องทดสอบ มีไอคอน NINO กดแล้วเปิดหน้า NINO
 * ไม่มี WebView และไม่เรียก OTA ที่นี่
 */
class SimHomeActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setBackgroundColor(Color.parseColor("#05070d"))
            setPadding(48, 96, 48, 48)
        }
        root.addView(TextView(this).apply {
            text = "FLUX-SIM"
            setTextColor(Color.parseColor("#3ff3ff"))
            textSize = 18f
            gravity = Gravity.CENTER
        })
        root.addView(TextView(this).apply {
            text = "โหมดทดสอบ · OTA ปิด"
            setTextColor(Color.parseColor("#ff3fb4"))
            textSize = 12f
            gravity = Gravity.CENTER
            setPadding(0, 8, 0, 48)
        })
        val tile = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(24, 24, 24, 24)
            background = GradientDrawable().apply {
                setStroke(3, Color.parseColor("#3ff3ff"))
                cornerRadius = 24f
            }
            isClickable = true
            setOnClickListener { startActivity(Intent(this@SimHomeActivity, MainActivity::class.java)) }
        }
        tile.addView(ImageView(this).apply {
            setImageResource(R.mipmap.ic_launcher)
            layoutParams = LinearLayout.LayoutParams(160, 160)
        })
        tile.addView(TextView(this).apply {
            text = "NINO"
            setTextColor(Color.parseColor("#f5fbff"))
            textSize = 16f
            gravity = Gravity.CENTER
            setPadding(0, 16, 0, 0)
        })
        root.addView(
            tile,
            LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT)
        )
        setContentView(root)
    }
}

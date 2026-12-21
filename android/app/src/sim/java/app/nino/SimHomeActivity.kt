package app.nino

import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Flux-Sim home: a clear, touch-friendly launcher for the isolated simulation build.
 * This screen never embeds WebView, enables OTA, or shares app data with the production package.
 */
class SimHomeActivity : Activity() {
    private val ui = Handler(Looper.getMainLooper())
    private lateinit var clock: TextView
    private lateinit var date: TextView

    private val clockTick = object : Runnable {
        override fun run() {
            if (::clock.isInitialized) {
                val now = Date()
                clock.text = SimpleDateFormat("HH:mm", Locale.getDefault()).format(now)
                date.text = SimpleDateFormat("EEEE · d MMMM yyyy", Locale("th", "TH")).format(now)
                ui.postDelayed(this, 30_000L)
            }
        }
    }

    private fun dp(value: Int): Int =
        (value * resources.displayMetrics.density + 0.5f).toInt()

    private fun panel(
        fill: String = "#101F32",
        stroke: String = "#24445D",
        radius: Int = 22
    ) = GradientDrawable().apply {
        setColor(Color.parseColor(fill))
        setStroke(dp(1), Color.parseColor(stroke))
        cornerRadius = dp(radius).toFloat()
    }

    private fun text(
        value: String,
        size: Float,
        color: String,
        bold: Boolean = false
    ) = TextView(this).apply {
        text = value
        textSize = size
        setTextColor(Color.parseColor(color))
        if (bold) setTypeface(typeface, Typeface.BOLD)
        gravity = Gravity.CENTER
        includeFontPadding = true
    }

    private fun addGap(parent: LinearLayout, height: Int) {
        parent.addView(View(this), LinearLayout.LayoutParams(1, dp(height)))
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val root = FrameLayout(this).apply {
            setBackgroundResource(R.drawable.sim_wallpaper)
            contentDescription = "Flux-Sim home"
        }
        val scroll = ScrollView(this).apply {
            isFillViewport = true
            clipToPadding = false
            overScrollMode = View.OVER_SCROLL_NEVER
        }
        val content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(dp(22), dp(24), dp(22), dp(28))
        }
        scroll.addView(content, FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        ))
        root.addView(scroll, FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        ))

        val top = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        val brand = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.START
        }
        brand.addView(text("NINO", 22f, "#F3FAFF", true).apply { gravity = Gravity.START })
        brand.addView(text("SIMULATION HOME", 10f, "#80A7C4", true).apply { gravity = Gravity.START })
        top.addView(brand, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        val badge = TextView(this).apply {
            text = "TEST BUILD  ·  OTA OFF"
            textSize = 9f
            setTextColor(Color.parseColor("#8BE9F3"))
            typeface = Typeface.create(typeface, Typeface.BOLD)
            gravity = Gravity.CENTER
            setPadding(dp(10), dp(8), dp(10), dp(8))
            background = panel("#102B3A", "#28647A", 30)
            contentDescription = "โหมดทดสอบ ปิด OTA"
        }
        top.addView(badge)
        content.addView(top, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        ))

        addGap(content, 38)
        clock = text("--:--", 54f, "#F4FAFF", true).apply {
            letterSpacing = 0.02f
            contentDescription = "เวลาปัจจุบัน"
        }
        content.addView(clock)
        date = text("", 13f, "#91AFC5").apply {
            contentDescription = "วันที่ปัจจุบัน"
        }
        content.addView(date)
        addGap(content, 30)

        val hero = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(dp(22), dp(24), dp(22), dp(22))
            background = panel("#0B192A", "#34718C", 26)
            isClickable = true
            isFocusable = true
            contentDescription = "เปิดแอป NINO"
            setOnClickListener { openNino() }
        }
        val iconFrame = FrameLayout(this).apply {
            background = panel("#102D43", "#4BC8E4", 23)
            elevation = dp(8).toFloat()
        }
        val icon = ImageView(this).apply {
            setImageResource(R.mipmap.ic_launcher)
            contentDescription = "ไอคอน NINO"
            scaleType = ImageView.ScaleType.FIT_CENTER
            setPadding(dp(8), dp(8), dp(8), dp(8))
        }
        iconFrame.addView(icon, FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        ))
        hero.addView(iconFrame, LinearLayout.LayoutParams(dp(88), dp(88)))
        addGap(hero, 18)
        hero.addView(text("NINO", 25f, "#F5FBFF", true))
        hero.addView(text("พื้นที่ทำงานหลักของคุณ", 13f, "#9BB8CE"))
        addGap(hero, 20)

        val launch = TextView(this).apply {
            text = "เปิด NINO   ›"
            textSize = 15f
            typeface = Typeface.create(typeface, Typeface.BOLD)
            setTextColor(Color.parseColor("#04131D"))
            gravity = Gravity.CENTER
            minHeight = dp(50)
            background = panel("#70DDF0", "#A0F1F7", 15)
            isClickable = true
            isFocusable = true
            contentDescription = "เปิด NINO"
            setOnClickListener { openNino() }
        }
        hero.addView(launch, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, dp(50)
        ))
        content.addView(hero, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        ))

        addGap(content, 22)
        content.addView(text("สถานะสภาพแวดล้อม", 13f, "#B7CBD9", true).apply {
            gravity = Gravity.START
        }, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        ))
        addGap(content, 10)

        val statusRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        statusRow.addView(statusCard("OTA", "ปิดใช้งาน", "ไม่ส่งอัปเดต"), LinearLayout.LayoutParams(0, dp(94), 1f))
        val gap = View(this)
        statusRow.addView(gap, LinearLayout.LayoutParams(dp(10), 1))
        statusRow.addView(statusCard("ข้อมูลแอป", "แยกชุด", "ไม่ปะปนแอปจริง"), LinearLayout.LayoutParams(0, dp(94), 1f))
        content.addView(statusRow, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, dp(94)
        ))

        addGap(content, 22)
        content.addView(text(
            "Flux-Sim เป็นพื้นที่ทดสอบแยกต่างหาก\nการเปลี่ยนแปลงที่นี่ไม่ใช่การเผยแพร่เวอร์ชันจริง",
            11f, "#6F8DA5"
        ).apply { setLineSpacing(dp(3).toFloat(), 1f) })
        setContentView(root)
    }

    private fun statusCard(title: String, value: String, detail: String): LinearLayout =
        LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(dp(8), dp(10), dp(8), dp(10))
            background = panel("#0A1726", "#203D55", 17)
            addView(text(title, 10f, "#7F9FB8", true))
            addView(text(value, 15f, "#C9F5FA", true))
            addView(text(detail, 9f, "#7893A9"))
        }

    private fun openNino() {
        startActivity(Intent(this, MainActivity::class.java))
    }

    override fun onResume() {
        super.onResume()
        clockTick.run()
    }

    override fun onPause() {
        ui.removeCallbacks(clockTick)
        super.onPause()
    }
}

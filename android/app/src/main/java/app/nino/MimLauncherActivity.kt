package app.nino

import android.app.Activity
import android.content.Intent
import android.os.Bundle

/**
 * Dedicated MiM launcher entry. It reuses the existing chat runtime and opens
 * the MiM surface directly, preserving the shared offline memory and engine.
 */
class MimLauncherActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        startActivity(
            Intent(this, MainActivity::class.java).apply {
                putExtra(MainActivity.EXTRA_SKIP_INTRO, true)
                putExtra(MainActivity.EXTRA_OPEN_MIM, true)
            }
        )
        finish()
    }
}

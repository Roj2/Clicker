package dev.roji.clicker

import android.app.AlertDialog
import android.content.res.Configuration
import android.graphics.Color
import android.os.Bundle
import android.view.ViewGroup.MarginLayoutParams
import android.webkit.WebView
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.core.graphics.Insets
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import java.io.File
import kotlin.math.ceil

class MainActivity : TauriActivity() {
  private var web: WebView? = null
  private var bridge: Bridge? = null

  private val back = object : OnBackPressedCallback(true) {
    override fun handleOnBackPressed() {
      val page = web
      if (page == null) {
        moveTaskToBack(true)
        return
      }
      // The page closes what is open and answers true. Otherwise the app goes to the background,
      // which keeps it ready instead of starting from nothing next time.
      page.evaluateJavascript("window.__clickerBack ? window.__clickerBack() : false") { handled ->
        if (handled != "true") moveTaskToBack(true)
      }
    }
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    answerBackFirst()
  }

  override fun onWebViewCreate(webView: WebView) {
    web = webView
    webView.setBackgroundColor(Color.parseColor(if (looksDark()) "#0b0b0d" else "#f2f2f5"))
    ViewCompat.setOnApplyWindowInsetsListener(webView) { _, insets -> fit(webView, insets) }
    val installed = Bridge(this, webView).also { bridge = it }.install()
    if (!installed) {
      AlertDialog.Builder(this)
        .setTitle("Update needed")
        .setMessage("Update “Android System WebView” in the Play Store, then open Clicker again.")
        .setPositiveButton("Close") { _, _ -> finish() }
        .setCancelable(false)
        .show()
    }
  }

  // Every page starts without the --inset-* values, so they are sent again after each one loads.
  override fun onWebViewHistoryChanged(webView: WebView) {
    super.onWebViewHistoryChanged(webView)
    answerBackFirst()
    if (!showsSite(webView)) showBars(light = !looksDark())
    ViewCompat.requestApplyInsets(webView)
  }

  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    web?.let { if (!showsSite(it)) showBars(light = !looksDark()) }
  }

  // The newest callback wins, and Tauri adds one after onCreate that goes back a page in the history,
  // even with a sheet open. Adding ours again puts it in front.
  private fun answerBackFirst() {
    back.remove()
    onBackPressedDispatcher.addCallback(this, back)
  }

  fun showBars(light: Boolean) {
    WindowCompat.getInsetsController(window, window.decorView).apply {
      isAppearanceLightStatusBars = light
      isAppearanceLightNavigationBars = light
    }
  }

  // A full-screen window is not resized for the keyboard, so dvh would still count the space under
  // it. Shrinking the web view makes 100dvh the part that is really visible.
  private fun fit(webView: WebView, insets: WindowInsetsCompat): WindowInsetsCompat {
    val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
    val keyboard = insets.getInsets(WindowInsetsCompat.Type.ime()).bottom
    // Our own pages draw under the bars and keep clear of them. The login page can't, so it gets margins.
    val ours = showsSite(webView) || webView.url?.startsWith("$BUILT_IN/") != false
    val outside = if (ours) Insets.NONE else bars
    val inside = if (ours) bars else Insets.NONE

    val margins = webView.layoutParams as? MarginLayoutParams
    val bottom = if (keyboard > 0) keyboard else outside.bottom
    if (margins != null && (margins.topMargin != outside.top || margins.bottomMargin != bottom || margins.leftMargin != outside.left || margins.rightMargin != outside.right)) {
      margins.setMargins(outside.left, outside.top, outside.right, bottom)
      webView.layoutParams = margins
    }

    val density = resources.displayMetrics.density
    val css = { px: Int -> "${ceil(px / density).toInt()}px" }
    webView.evaluateJavascript(
      """
      (function (s) {
        s.setProperty('--inset-top', '${css(inside.top)}');
        s.setProperty('--inset-right', '${css(inside.right)}');
        s.setProperty('--inset-bottom', '${if (keyboard > 0) "0px" else css(inside.bottom)}');
        s.setProperty('--inset-left', '${css(inside.left)}');
      })(document.documentElement.style)
      """.trimIndent(),
      null,
    )
    // Newer web views subtract the keyboard themselves, which would count it twice.
    return WindowInsetsCompat.Builder(insets).setInsets(WindowInsetsCompat.Type.ime(), Insets.NONE).build()
  }

  private fun showsSite(webView: WebView): Boolean {
    val address = bridge?.address ?: return false
    return webView.url?.startsWith("$address/") == true
  }

  // The theme chosen in Clicker, so the built-in page doesn't flash the phone's own theme first.
  // Only the site can change it; until it has, the phone's theme is used.
  private val themeFile by lazy { File(dataDir, "theme.txt") }

  fun savedTheme(): String? =
    runCatching { themeFile.readText().trim() }.getOrNull()?.takeIf { it == "light" || it == "dark" }

  fun rememberTheme(theme: String?) {
    if ((theme == "light" || theme == "dark") && theme != savedTheme()) themeFile.writeText(theme)
  }

  private fun looksDark() = savedTheme()?.let { it == "dark" } ?: phoneIsDark()

  private fun phoneIsDark() =
    resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
}

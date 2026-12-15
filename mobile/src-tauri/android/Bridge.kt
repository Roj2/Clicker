package dev.roji.clicker

import android.content.Intent
import android.net.Uri
import android.webkit.CookieManager
import android.webkit.WebStorage
import android.webkit.WebView
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import java.io.File
import org.json.JSONObject

const val BUILT_IN = "http://tauri.localhost"

/**
 * Messages between the pages and the app. Each object exists only on its own origin, so the
 * Cloudflare login page and any other site see neither of them.
 */
class Bridge(private val activity: MainActivity, private val web: WebView) {
  private val secrets = SecretStore(activity)
  private val addressFile = File(activity.dataDir, "address.txt")
  private var listeningTo: String? = null

  // By key, so a page can only ever open these. Same list as the About screen (links.ts).
  private val links = mapOf(
    "author" to "https://rogie.tacder.dev",
    "source" to "https://github.com/Roj2/clicker",
    "license" to "https://github.com/Roj2/clicker/blob/master/LICENSE",
    "issues" to "https://github.com/Roj2/clicker/issues",
  )

  val address: String?
    get() = runCatching { addressFile.readText().trim() }.getOrNull()?.ifEmpty { null }

  fun install(): Boolean {
    if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return false
    listen("clickerSetup", BUILT_IN) { type, value ->
      when (type) {
        "getAddress" -> address
        "getTheme" -> activity.savedTheme()
        "setAddress" -> { setAddress(value); null }
        else -> error("unknown message")
      }
    }
    address?.let(::listenToSite)
    return true
  }

  private fun listenToSite(origin: String) {
    if (listeningTo == origin) return
    if (listeningTo != null) WebViewCompat.removeWebMessageListener(web, "clickerApp")
    listeningTo = origin
    listen("clickerApp", origin) { type, value ->
      when (type) {
        "getToken" -> secrets.get()
        "setToken" -> { secrets.set(requireNotNull(value)); null }
        "clearToken" -> { secrets.clear(); null }
        "setTheme" -> {
          activity.rememberTheme(value)
          activity.showBars(light = value == "light")
          null
        }
        "changeAddress" -> { open("$BUILT_IN/?change"); null }
        "reconnect" -> { open("$BUILT_IN/"); null }
        "openLink" -> { openOutside(links.getValue(requireNotNull(value))); null }
        else -> error("unknown message")
      }
    }
  }

  private fun setAddress(value: String?) {
    require(value != null && Regex("https://[a-z0-9.-]+(:[0-9]+)?").matches(value))
    val moved = address != value
    if (moved) {
      // The pairing and the login belong to the old address.
      secrets.clear()
      WebStorage.getInstance().deleteAllData()
      addressFile.writeText(value)
    }
    // Posted, so the answer leaves first. Changing listeners inside a listener destroys the channel
    // it answers on, which lost the answer or crashed the web view.
    web.post {
      listenToSite(value)
      if (moved) CookieManager.getInstance().removeAllCookies { web.loadUrl(value) } else web.loadUrl(value)
    }
  }

  private fun open(url: String) {
    web.post { web.loadUrl(url) }
  }

  private fun openOutside(url: String) {
    // runCatching: a phone with no browser would otherwise crash the app here, off the listener.
    activity.runOnUiThread { runCatching { activity.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) } }
  }

  private fun listen(name: String, origin: String, handle: (type: String, value: String?) -> String?) {
    WebViewCompat.addWebMessageListener(web, name, setOf(origin)) { _, message, _, isMainFrame, reply ->
      if (!isMainFrame) return@addWebMessageListener
      val answer = JSONObject()
      try {
        val request = JSONObject(message.data ?: "")
        answer.put("id", request.optInt("id"))
        val value = if (request.isNull("value")) null else request.getString("value")
        answer.put("value", handle(request.getString("type"), value) ?: JSONObject.NULL).put("ok", true)
      } catch (e: Exception) {
        answer.put("ok", false)
      }
      reply.postMessage(answer.toString())
    }
  }
}

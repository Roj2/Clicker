package dev.roji.clicker

import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.webkit.CookieManager
import android.webkit.WebStorage
import android.webkit.WebView
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import java.io.ByteArrayOutputStream
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread
import org.json.JSONObject

const val BUILT_IN = "http://tauri.localhost"
const val RELEASES = "https://github.com/Roj2/clicker/releases"
const val LATEST_RELEASE = "https://api.github.com/repos/Roj2/clicker/releases/latest"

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
    listen("clickerSetup", BUILT_IN) { type, value, _ ->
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
    listen("clickerApp", origin) { type, value, later ->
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
        "checkUpdate" -> { later(::latestRelease); null }
        "downloadUpdate" -> { openInBrowser(releaseApk(value)); null }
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

  /** The page sees only the installed version, the latest tag and whether its APK is attached. */
  private fun latestRelease(): String {
    val answer = JSONObject().put("current", activity.packageManager.getPackageInfo(activity.packageName, 0).versionName)
    try {
      val conn = URL(LATEST_RELEASE).openConnection() as HttpURLConnection
      try {
        conn.connectTimeout = 10_000
        conn.readTimeout = 10_000
        conn.setRequestProperty("Accept", "application/vnd.github+json")
        // GitHub refuses requests without a User-Agent.
        conn.setRequestProperty("User-Agent", "Clicker-Android")
        val code = conn.responseCode
        if (code == 403 || code == 429) {
          // GitHub allows 60 checks an hour per internet connection, shared by every device on it.
          val retryAfter = conn.getHeaderField("Retry-After")?.toLongOrNull()
          val reset = conn.getHeaderField("X-RateLimit-Reset")?.toLongOrNull()
            ?.takeIf { conn.getHeaderField("X-RateLimit-Remaining") == "0" }
          val retryAt = retryAfter?.let { System.currentTimeMillis() / 1000 + it } ?: reset
          if (retryAt != null) return answer.put("error", "busy").put("retryAt", retryAt).toString()
        }
        check(code == 200) { "GitHub answered $code" }
        val release = JSONObject(readCapped(conn))
        val tag = release.getString("tag_name")
        val assets = release.getJSONArray("assets")
        val apk = (0 until assets.length()).any { assets.getJSONObject(it).getString("name") == "Clicker-$tag-arm64.apk" }
        answer.put("latest", tag).put("apk", apk)
      } finally {
        conn.disconnect()
      }
    } catch (e: Exception) {
      answer.put("error", e.javaClass.simpleName)
    }
    return answer.toString()
  }

  // A release answer is a few kilobytes; a bigger one is not GitHub's, so stop reading.
  private fun readCapped(conn: HttpURLConnection, limit: Int = 1_000_000): String {
    val out = ByteArrayOutputStream()
    conn.inputStream.use { input ->
      val buffer = ByteArray(8192)
      while (true) {
        val n = input.read(buffer)
        if (n < 0) break
        check(out.size() + n <= limit) { "answer too large" }
        out.write(buffer, 0, n)
      }
    }
    return out.toString("UTF-8")
  }

  // The page only sends a version; the link is built here, so it can't point anywhere else.
  private fun releaseApk(version: String?): String {
    require(version != null && Regex("[0-9]+\\.[0-9]+\\.[0-9]+").matches(version))
    return "$RELEASES/download/v$version/Clicker-v$version-arm64.apk"
  }

  private fun openInBrowser(url: String) {
    // On phones with the GitHub app a github.com link opens there, and it can't install an APK,
    // so the link goes to the default browser by name. "android" is the chooser: no default set.
    val probe = Intent(Intent.ACTION_VIEW, Uri.parse("https://example.com")).addCategory(Intent.CATEGORY_BROWSABLE)
    val browser = activity.packageManager.resolveActivity(probe, PackageManager.MATCH_DEFAULT_ONLY)?.activityInfo?.packageName
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).addCategory(Intent.CATEGORY_BROWSABLE)
    if (browser != null && browser != "android") intent.setPackage(browser)
    activity.startActivity(intent)
  }

  /** A handler answers right away, or hands slow work to later(), which answers from a thread. */
  private fun listen(
    name: String,
    origin: String,
    handle: (type: String, value: String?, later: (() -> String?) -> Unit) -> String?,
  ) {
    WebViewCompat.addWebMessageListener(web, name, setOf(origin)) { _, message, _, isMainFrame, reply ->
      if (!isMainFrame) return@addWebMessageListener
      val request = runCatching { JSONObject(message.data ?: "") }.getOrNull()
      fun answer(result: Result<String?>) {
        val out = JSONObject().put("ok", result.isSuccess).put("value", result.getOrNull() ?: JSONObject.NULL)
        request?.let { out.put("id", it.optInt("id")) }
        // The page may have moved on by the time a slow answer arrives.
        runCatching { reply.postMessage(out.toString()) }
      }
      var deferred = false
      val result = runCatching {
        requireNotNull(request)
        val value = if (request.isNull("value")) null else request.getString("value")
        handle(request.getString("type"), value) { work ->
          deferred = true
          thread { val done = runCatching(work); activity.runOnUiThread { answer(done) } }
        }
      }
      if (!deferred) answer(result)
    }
  }
}

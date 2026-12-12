package dev.cameronpak.muser1

import android.app.Activity
import android.graphics.Color
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.TextView

/**
 * Local addition: a plain page viewer for links Muse puts in the chat. The r1 has no browser and no
 * Back key: the round button closes the page, and a tap of the side button goes back.
 */
class WebActivity : Activity() {
    private lateinit var web: WebView
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        val url = intent.getStringExtra("url").orEmpty()
        // A Space: its files come from this app's own copy of the bundle, fetched from the workspace as needed.
        val slug = intent.getStringExtra("space").orEmpty()
        val space = SpaceFiles.slug.matches(slug)
        if (!space && !url.startsWith("https://") && !url.startsWith("http://")) { finish(); return }
        web = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.useWideViewPort = true
            settings.loadWithOverviewMode = true
            settings.builtInZoomControls = true
            settings.displayZoomControls = false
            settings.allowFileAccess = false
            if (space) { settings.builtInZoomControls = false; settings.mediaPlaybackRequiresUserGesture = false }
            webViewClient = if (!space) WebViewClient() /* links stay inside this viewer */ else object : WebViewClient() {
                override fun shouldInterceptRequest(view: WebView, request: android.webkit.WebResourceRequest): android.webkit.WebResourceResponse? {
                    if (request.url.host != SpaceFiles.host(slug)) return null // the open web, such as a font
                    val path = request.url.path.orEmpty().trimStart('/').ifBlank { "index.html" }
                    val bytes = if (request.method == "GET") SpaceFiles.read(this@WebActivity, slug, path) else null
                    android.util.Log.i("MuseR1", "space file: " + (if (bytes == null) "missing" else "ok") + " ." + path.substringAfterLast('.', "") + " " + request.method)
                    return if (bytes == null) android.webkit.WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", emptyMap(), java.io.ByteArrayInputStream(ByteArray(0)))
                    else android.webkit.WebResourceResponse(SpaceFiles.mime(path), if (SpaceFiles.mime(path).startsWith("text/") || path.endsWith(".json")) "UTF-8" else null, java.io.ByteArrayInputStream(bytes))
                }
            }
            setBackgroundColor(Color.WHITE)
        }
        val density = resources.displayMetrics.density
        val close = TextView(this).apply {
            text = "\u2715"; textSize = 18f; setTextColor(Color.WHITE); gravity = Gravity.CENTER
            background = android.graphics.drawable.GradientDrawable().apply { shape = android.graphics.drawable.GradientDrawable.OVAL; setColor(Color.argb(210, 20, 20, 24)) }
            contentDescription = UiText.translate(this@WebActivity, "Close page")
            setOnClickListener { finish() }
        }
        val size = (46 * density).toInt()
        setContentView(FrameLayout(this).apply {
            setBackgroundColor(Color.BLACK)
            addView(web, FrameLayout.LayoutParams(-1, -1))
            addView(close, FrameLayout.LayoutParams(size, size, Gravity.TOP or Gravity.END).apply { topMargin = (10 * density).toInt(); rightMargin = (10 * density).toInt() })
        })
        window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
        web.loadUrl(if (space) "https://" + SpaceFiles.host(slug) + "/index.html" else url)
    }
    @Deprecated("Deprecated in Java")
    override fun onBackPressed() { if (::web.isInitialized && web.canGoBack()) web.goBack() else finish() }
    override fun onDestroy() { if (::web.isInitialized) web.destroy(); super.onDestroy() }
}

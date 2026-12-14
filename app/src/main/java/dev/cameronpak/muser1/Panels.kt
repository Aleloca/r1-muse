package dev.cameronpak.muser1

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Typeface
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.View
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import java.io.ByteArrayOutputStream
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.abs
import kotlin.math.min

/** One line of the settings list. `value` is shown at the right and read again after each tap. */
internal class SettingsRow(val group: String, val title: String, val value: () -> String = { "" }, val hold: (() -> Unit)? = null, val action: () -> Unit)

/**
 * Local addition: a settings page. With `paged` it is laid out as Android's own settings are: a first page with a
 * search field and a few named pages, each opening its own rows (see SettingsMap). Without it, one list of rows
 * under their group names, for the smaller lists (Bluetooth, apps, Spaces).
 * A tap runs the row's action and refreshes the values.
 */
@SuppressLint("ViewConstructor")
internal class SettingsPanel(context: Context, private val accent: Int, private val rows: () -> List<SettingsRow>,
                             private val onBack: () -> Unit, private val heading: String = "Settings",
                             private val paged: Boolean = false, private val choices: (String) -> SettingsChoice? = { null }) : ScrollView(context) {
    private val list = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL }
    private val head = LinearLayout(context).apply { gravity = Gravity.CENTER_VERTICAL }
    private val body = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL }
    private val grey = Color.rgb(160, 162, 172); private val card = Color.rgb(22, 22, 26)
    private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()
    private fun tr(value: String) = UiText.translate(context, value)
    private fun rounded(radius: Int, fill: Int) = android.graphics.drawable.GradientDrawable().apply { cornerRadius = dp(radius).toFloat(); setColor(fill) }
    /** The page that is open; null is the first page. */
    private var open: String? = null
    private var typed = ""
    /** Empties the search field in one tap, without the keyboard. */
    private val clear: TextView = TextView(context).apply {
        text = "\u2715"; textSize = 15f; setTextColor(Color.WHITE); gravity = Gravity.CENTER; visibility = View.GONE
        background = android.graphics.drawable.GradientDrawable().apply { shape = android.graphics.drawable.GradientDrawable.OVAL; setColor(Color.rgb(70, 70, 80)) }
        setOnClickListener { performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP); field.setText(""); field.clearFocus()
            (context.getSystemService(Context.INPUT_METHOD_SERVICE) as android.view.inputmethod.InputMethodManager).hideSoftInputFromWindow(windowToken, 0) }
    }
    private val field: android.widget.EditText = android.widget.EditText(context).apply {
        setSingleLine(); textSize = 16f; setTextColor(Color.WHITE); setHintTextColor(Color.rgb(120, 122, 132)); background = null
        imeOptions = android.view.inputmethod.EditorInfo.IME_ACTION_SEARCH; setPadding(dp(10), 0, 0, 0)
        // The keyboard covers most of this screen: its search key puts it away so the rows found can be seen.
        setOnEditorActionListener { view, _, _ -> (context.getSystemService(Context.INPUT_METHOD_SERVICE) as android.view.inputmethod.InputMethodManager).hideSoftInputFromWindow(view.windowToken, 0); view.clearFocus(); true }
        addTextChangedListener(object : android.text.TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {}
            override fun afterTextChanged(s: android.text.Editable?) { val now = s?.toString().orEmpty(); if (now != typed) { typed = now; clear.visibility = if (now.isEmpty()) View.GONE else View.VISIBLE; fill() } }
        })
    }
    private val search = LinearLayout(context).apply {
        gravity = Gravity.CENTER_VERTICAL; setPadding(dp(14), 0, dp(10), 0); background = rounded(24, Color.rgb(34, 34, 40))
        addView(android.widget.ImageView(context).apply { setImageResource(R.drawable.ic_set_search); setColorFilter(Color.rgb(160, 162, 172)) }, LinearLayout.LayoutParams(dp(22), dp(22)))
        addView(field, LinearLayout.LayoutParams(0, -1, 1f))
        addView(clear, LinearLayout.LayoutParams(dp(30), dp(30)))
    }
    init {
        setBackgroundColor(Color.BLACK); isVerticalScrollBarEnabled = false
        addView(list, LayoutParams(-1, -2))
        list.addView(head)
        list.addView(search, LinearLayout.LayoutParams(-1, dp(46)).apply { leftMargin = dp(12); rightMargin = dp(12); topMargin = dp(6); bottomMargin = dp(4) })
        list.addView(body)
        list.addView(View(context), LinearLayout.LayoutParams(-1, dp(24)))
        rebuild()
    }
    // A swipe from left to right goes back, as the ‹ button does: to the first page, and from there out of the settings.
    private val swipe = android.view.GestureDetector(context, object : android.view.GestureDetector.SimpleOnGestureListener() {
        override fun onFling(start: MotionEvent?, end: MotionEvent, velocityX: Float, velocityY: Float): Boolean {
            if (start == null) return false
            val dx = end.x - start.x; val dy = end.y - start.y
            if (dx < dp(70) || dx < 2 * abs(dy)) return false
            performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP); back(); return true
        }
    })
    override fun dispatchTouchEvent(event: MotionEvent): Boolean { swipe.onTouchEvent(event); return super.dispatchTouchEvent(event) }
    /** Back to the first page with nothing typed: how the page opens each time. */
    fun start() { open = null; field.setText(""); field.clearFocus(); rebuild() }
    private fun back() {
        (context.getSystemService(Context.INPUT_METHOD_SERVICE) as android.view.inputmethod.InputMethodManager).hideSoftInputFromWindow(windowToken, 0)
        if (paged && open != null) { open = null; rebuild(); scrollTo(0, 0) } else onBack()
    }
    fun rebuild() {
        head.removeAllViews(); head.setPadding(dp(12), dp(14), dp(12), dp(6))
        head.addView(TextView(context).apply {
            text = "‹"; textSize = 26f; setTextColor(Color.WHITE); gravity = Gravity.CENTER; defaultFocusHighlightEnabled = false
            background = rounded(22, Color.rgb(28, 28, 30))
            setOnClickListener { back() }
        }, LinearLayout.LayoutParams(dp(52), dp(44)))
        head.addView(TextView(context).apply {
            // The Charm heads its settings pages in spaced capitals.
            text = tr(open ?: heading).uppercase(); textSize = 15f; setTextColor(Color.WHITE); setPadding(dp(18), 0, 0, 0)
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD); letterSpacing = .2f
        })
        field.hint = tr("Search settings")
        search.visibility = if (paged && open == null) View.VISIBLE else View.GONE
        fill()
    }
    private fun fill() {
        body.removeAllViews()
        val all = rows()
        when {
            !paged -> {
                var group = ""
                for (row in all) { if (row.group != group) { group = row.group; caption(group) }; row(row) }
            }
            open != null -> SettingsMap.rows(all, open!!).forEach { row(it) }
            typed.isNotBlank() -> {
                // What was typed is looked for in every row's name and value, as shown; each match says which page it is on.
                val found = SettingsMap.search(all.map { tr(it.title) to tr(it.value()) }, typed)
                found.forEach { row(all[it], SettingsMap.page(all[it])) }
                if (found.isEmpty()) body.addView(TextView(context).apply { text = tr("No results"); textSize = 15f; setTextColor(grey); gravity = Gravity.CENTER; setPadding(0, dp(28), 0, 0) })
            }
            else -> SettingsMap.pages(all).forEach { page(it, SettingsMap.summary(SettingsMap.rows(all, it).map { row -> tr(row.title) })) }
        }
    }
    private fun caption(group: String) = body.addView(TextView(context).apply {
        text = tr(group); textSize = 11f; typeface = Typeface.MONOSPACE; letterSpacing = .18f; isAllCaps = true
        setTextColor(accent); setPadding(dp(22), dp(18), dp(22), dp(6))
    })
    private fun words(title: String, under: String?, over: String? = null) = LinearLayout(context).apply {
        orientation = LinearLayout.VERTICAL
        if (over != null) addView(TextView(context).apply { text = over; textSize = 10.5f; setTextColor(accent); typeface = Typeface.MONOSPACE; letterSpacing = .12f; isAllCaps = true; maxLines = 1 })
        addView(TextView(context).apply { text = title; textSize = 16.5f; setTextColor(Color.WHITE); maxLines = 2 })
        if (!under.isNullOrBlank()) addView(TextView(context).apply { text = under; textSize = 12.5f; setTextColor(grey); maxLines = 2; ellipsize = android.text.TextUtils.TruncateAt.END; setPadding(0, dp(2), 0, 0) })
    }
    private fun chevron() = TextView(context).apply { text = "›"; textSize = 22f; setTextColor(Color.rgb(110, 112, 122)); setPadding(dp(10), 0, dp(2), dp(3)) }
    /** A page on the first page: its mark, its name and what is in it. */
    private fun page(name: String, summary: String) {
        val line = LinearLayout(context).apply {
            gravity = Gravity.CENTER_VERTICAL; setPadding(dp(14), dp(10), dp(12), dp(10)); background = rounded(18, card)
            setOnClickListener { performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP); open = name; rebuild(); this@SettingsPanel.scrollTo(0, 0) }
        }
        line.addView(android.widget.ImageView(context).apply {
            setImageResource(when (name) { "Voice and sound" -> R.drawable.ic_set_voice; "Display" -> R.drawable.ic_set_display; "Muse" -> R.drawable.ic_set_muse
                "Device" -> R.drawable.ic_set_device; "About" -> R.drawable.ic_set_about; else -> R.drawable.ic_settings })
            setColorFilter(Color.rgb(24, 24, 28)); setPadding(dp(9), dp(9), dp(9), dp(9))
            background = android.graphics.drawable.GradientDrawable().apply { shape = android.graphics.drawable.GradientDrawable.OVAL; setColor(accent) }
        }, LinearLayout.LayoutParams(dp(40), dp(40)))
        line.addView(words(tr(name), summary).apply { setPadding(dp(14), 0, 0, 0) }, LinearLayout.LayoutParams(0, -2, 1f))
        line.addView(chevron())
        body.addView(line, LinearLayout.LayoutParams(-1, -2).apply { leftMargin = dp(12); rightMargin = dp(12); topMargin = dp(8) })
    }
    /** A setting: its name, its value under it, and a switch where the value is on or off. */
    private fun row(row: SettingsRow, where: String? = null) {
        val value = row.value(); val on = SettingsMap.switched(value); val hint = SettingsMap.hint(row.title)?.let { tr(it) }
        val line = LinearLayout(context).apply {
            gravity = Gravity.CENTER_VERTICAL; setPadding(dp(18), dp(10), dp(14), dp(10)); background = rounded(16, card); minimumHeight = dp(56)
            setOnClickListener {
                performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                val choice = choices(row.title)
                if (choice == null) { row.action(); postDelayed({ if (isAttachedToWindow) fill() }, 200) }
                // Every value the setting can take, with the one in use marked; a tap on one takes it and closes the list.
                else MuseAlertDialogBuilder(context).setTitle(row.title)
                    .setSingleChoiceItems(choice.options.map { tr(it) }.toTypedArray(), choice.current()) { dialog, picked -> choice.pick(picked); dialog.dismiss(); post { if (isAttachedToWindow) rebuild() } }
                    .setNegativeButton("Cancel", null).show()
            }
            row.hold?.let { hold -> setOnLongClickListener { performHapticFeedback(HapticFeedbackConstants.LONG_PRESS); hold(); post { if (isAttachedToWindow) fill() }; true } }
        }
        // Under the name: what the row is for where that needs saying, otherwise its value. A value that gave way to a hint goes to the right.
        line.addView(words(tr(row.title), hint ?: if (on == null) tr(value) else null, where?.let { tr(it) }), LinearLayout.LayoutParams(0, -2, 1f))
        when {
            on != null -> line.addView(Toggle(context, on, accent), LinearLayout.LayoutParams(dp(46), dp(26)).apply { leftMargin = dp(10) })
            hint != null && value.isNotBlank() -> line.addView(TextView(context).apply { text = tr(value); textSize = 14f; setTextColor(accent); maxWidth = dp(120); gravity = Gravity.END; setPadding(dp(10), 0, 0, 0) })
            value.isBlank() -> line.addView(chevron())
        }
        body.addView(line, LinearLayout.LayoutParams(-1, -2).apply { leftMargin = dp(12); rightMargin = dp(12); topMargin = dp(6) })
    }
    /** A switch as Android draws one: a track and a knob at the side that says on. The row takes the tap. */
    @SuppressLint("ViewConstructor")
    private class Toggle(context: Context, private val on: Boolean, private val accent: Int) : View(context) {
        private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        override fun onDraw(canvas: Canvas) {
            val h = height.toFloat(); val w = width.toFloat()
            paint.color = if (on) accent else Color.rgb(58, 58, 66); canvas.drawRoundRect(0f, 0f, w, h, h / 2, h / 2, paint)
            paint.color = if (on) Color.rgb(24, 24, 28) else Color.rgb(170, 172, 182); canvas.drawCircle(if (on) w - h / 2 else h / 2, h / 2, h / 2 - h * .16f, paint)
        }
    }
}

/**
 * Local addition: the voice-notes recorder, modelled on the Charm's yellow screen: a waveform, the Muse
 * in a circle, a LIVE timer and one big button. A note runs up to 60 seconds, the size Muse accepts in
 * one upload, and is handed to `onDone` as a WAV when stopped.
 */
internal class VoiceNotes(context: Context) : View(context) {
    var onBack: () -> Unit = {}
    var onDone: (ByteArray) -> Unit = {}
    var picture: Bitmap? = null
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    private val text = Paint(Paint.ANTI_ALIAS_FLAG).apply { textAlign = Paint.Align.CENTER }
    private val clip = Path()
    private val yellow = Color.rgb(248, 204, 70); private val amber = Color.rgb(226, 170, 36); private val ink = Color.rgb(48, 36, 8)
    private fun dp(value: Float) = value * resources.displayMetrics.density
    private val active = AtomicBoolean(false)
    private var recorder: AudioRecord? = null
    private var thread: Thread? = null
    private val pcm = ByteArrayOutputStream()
    private val levels = FloatArray(7)
    @Volatile private var level = 0f
    private var started = 0L
    private val limitBytes = 16000 * 2 * 60
    init { defaultFocusHighlightEnabled = false }

    val isRecording get() = active.get()

    private fun start() {
        if (active.get()) return
        val size = maxOf(4096, AudioRecord.getMinBufferSize(16000, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT))
        val audio = try {
            AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, 16000, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, size)
        } catch (_: Exception) { null }
        if (audio == null || audio.state != AudioRecord.STATE_INITIALIZED) { audio?.release(); return }
        synchronized(pcm) { pcm.reset() }
        recorder = audio; audio.startRecording(); active.set(true); started = android.os.SystemClock.uptimeMillis()
        thread = Thread({
            val buffer = ByteArray(size)
            try {
                while (active.get()) {
                    val read = audio.read(buffer, 0, buffer.size)
                    if (read <= 0) break
                    var peak = 0
                    var i = 0
                    while (i + 1 < read) { val s = abs((buffer[i].toInt() and 255) or (buffer[i + 1].toInt() shl 8)); if (s > peak) peak = s; i += 2 }
                    level = (peak / 9000f).coerceIn(0f, 1f)
                    val full = synchronized(pcm) { pcm.write(buffer, 0, minOf(read, limitBytes - pcm.size()) and -2); pcm.size() >= limitBytes }
                    if (full) { post { stop(true) }; break }
                }
            } catch (_: Exception) {}
        }, "voice-note").also { it.start() }
        performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
        invalidate()
    }

    fun stop(send: Boolean) {
        if (!active.getAndSet(false)) return
        try { recorder?.stop() } catch (_: Exception) {}
        thread?.join(1500)
        recorder?.release(); recorder = null; thread = null
        val bytes = synchronized(pcm) { pcm.toByteArray() }
        performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
        invalidate()
        if (send && bytes.size >= 16000) onDone(Wave.encode(bytes)) // at least half a second
    }
    override fun onDetachedFromWindow() { stop(false); super.onDetachedFromWindow() }
    override fun onVisibilityChanged(changed: View, visibility: Int) { super.onVisibilityChanged(changed, visibility); if (!isShown) stop(false) }

    private fun button() = RectF(dp(22f), height - dp(96f), width - dp(22f), height - dp(26f))
    private fun back() = RectF(dp(12f), dp(12f), dp(64f), dp(52f))

    override fun onDraw(canvas: Canvas) {
        canvas.drawColor(yellow)
        val recording = active.get()
        // Back.
        val b = back(); paint.style = Paint.Style.FILL; paint.color = amber
        canvas.drawRoundRect(b, b.height() / 2, b.height() / 2, paint)
        text.color = ink; text.typeface = Typeface.DEFAULT_BOLD; text.textSize = dp(22f)
        canvas.drawText("‹", b.centerX(), b.centerY() + dp(8f), text)
        // Waveform circle and the Muse beside it.
        val r = min(width * .21f, dp(82f)); val cy = height * .32f
        val left = width / 2f - r - dp(8f); val right = width / 2f + r + dp(8f)
        paint.color = amber; canvas.drawCircle(left, cy, r, paint)
        for (i in levels.indices.reversed()) levels[i] = if (i == 0) level else levels[i - 1] * .86f + levels[i] * .14f
        paint.color = ink
        val gap = r * 1.2f / (levels.size - 1)
        for (i in levels.indices) {
            val h = r * (.18f + .9f * (if (recording) levels[(i + 3) % levels.size].coerceAtLeast(.05f) else .08f))
            val x = left - r * .6f + i * gap
            canvas.drawRoundRect(x - dp(4f), cy - h / 2, x + dp(4f), cy + h / 2, dp(4f), dp(4f), paint)
        }
        paint.color = ink; canvas.drawCircle(right, cy, r, paint)
        picture?.let { image ->
            val side = min(image.width, image.height)
            clip.rewind(); clip.addCircle(right, cy, r - dp(3f), Path.Direction.CW)
            canvas.save(); canvas.clipPath(clip)
            canvas.drawBitmap(image, Rect((image.width - side) / 2, 0, (image.width + side) / 2, side),
                RectF(right - r, cy - r, right + r, cy + r), paint)
            canvas.restore()
        }
        // LIVE and the timer.
        val seconds = if (recording) ((android.os.SystemClock.uptimeMillis() - started) / 1000).toInt() else 0
        val ty = cy + r + dp(52f)
        if (recording) {
            paint.color = Color.rgb(222, 62, 46)
            canvas.drawRoundRect(dp(26f), ty - dp(22f), dp(84f), ty + dp(4f), dp(6f), dp(6f), paint)
            text.color = Color.WHITE; text.typeface = Typeface.MONOSPACE; text.textSize = dp(14f)
            canvas.drawText(UiText.translate(context, "LIVE"), dp(55f), ty - dp(4f), text)
        }
        text.color = ink; text.typeface = Typeface.MONOSPACE; text.textSize = dp(30f)
        val cx = if (recording) width / 2f + dp(34f) else width / 2f
        canvas.drawText("%02d".format(seconds / 60), cx - dp(72f), ty, text)
        canvas.drawText("%02d".format(seconds % 60), cx + dp(30f), ty, text)
        text.textSize = dp(11f)
        canvas.drawText("MIN", cx - dp(36f), ty, text); canvas.drawText("SEC", cx + dp(66f), ty, text)
        text.typeface = Typeface.DEFAULT; text.textSize = dp(13f)
        canvas.drawText(UiText.translate(context, if (recording) "Tap to stop and send to Muse" else "Tap to record a note, up to a minute"), width / 2f, ty + dp(30f), text)
        // The one big button: record, or stop.
        val k = button(); paint.color = amber
        canvas.drawRoundRect(k, k.height() / 2, k.height() / 2, paint)
        paint.color = ink
        if (recording) canvas.drawRoundRect(k.centerX() - dp(11f), k.centerY() - dp(11f), k.centerX() + dp(11f), k.centerY() + dp(11f), dp(4f), dp(4f), paint)
        else { paint.color = Color.rgb(222, 62, 46); canvas.drawCircle(k.centerX(), k.centerY(), dp(13f), paint) }
        if (recording) postInvalidateOnAnimation()
    }

    @SuppressLint("ClickableViewAccessibility")
    override fun onTouchEvent(event: MotionEvent): Boolean {
        if (event.actionMasked != MotionEvent.ACTION_DOWN) return true
        when {
            back().contains(event.x, event.y) -> { stop(false); onBack() }
            button().contains(event.x, event.y) -> if (active.get()) stop(true) else start()
        }
        return true
    }
}

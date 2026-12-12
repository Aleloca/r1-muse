package dev.cameronpak.muser1

import android.content.Context
import android.graphics.Outline
import android.graphics.SurfaceTexture
import android.media.MediaPlayer
import android.util.Log
import android.view.Surface
import android.view.TextureView
import android.view.View
import android.view.ViewOutlineProvider
import java.io.File

/** Local addition: loops one of the paired Muse's own animation clips, muted, inside a rounded square. */
internal class AvatarVideo(context: Context) : TextureView(context), TextureView.SurfaceTextureListener {
    private var player: MediaPlayer? = null
    private var surface: Surface? = null
    private var file: File? = null
    /** Told when frames start or stop, so the still underneath can hide or show. */
    var onPlaying: (Boolean) -> Unit = {}
    /** Corner radius of the cutout as a share of its side: 0 is a square, .5 a circle. */
    var radius = .24f
        set(value) { if (field != value) { field = value; invalidateOutline() } }
    /** How much of the clip's side the cutout leaves out, 0 to .5: a tighter one shows less backdrop. */
    var cut = 0f
        set(value) { if (field != value) { field = value; invalidateOutline() } }
    /** Told whether the clip now playing has a backdrop that is not black. */
    var onBackdrop: (Boolean) -> Unit = {}

    /** A clip made for a light screen fills its square with a pale colour; one made for a dark screen is black there. */
    private fun checkBackdrop() {
        val grid = 24
        val frame = try { if (isAvailable) getBitmap(grid, grid) else null } catch (_: Exception) { null } ?: return
        // The top edge and upper sides: the Muse itself never reaches them, its body can reach the bottom.
        val bright = listOf(1 to 1, grid - 2 to 1, 1 to grid / 4, grid - 2 to grid / 4).count { (x, y) ->
            val c = frame.getPixel(x, y)
            android.graphics.Color.red(c) + android.graphics.Color.green(c) + android.graphics.Color.blue(c) > 84
        }
        frame.recycle()
        onBackdrop(bright == 4)
    }

    init {
        surfaceTextureListener = this
        isClickable = false
        isFocusable = false
        importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
        outlineProvider = object : ViewOutlineProvider() {
            override fun getOutline(view: View, outline: Outline) =
                (view.width * cut / 2).toInt().let { inset ->
                    if (radius >= .5f) outline.setOval(inset, inset, view.width - inset, view.height - inset)
                    else outline.setRoundRect(inset, inset, view.width - inset, view.height - inset, (view.width - 2 * inset) * radius)
                }
        }
        clipToOutline = true
    }

    /**
     * True while nothing can be seen (the activity is stopped). A clip that goes on decoding then keeps the video
     * hardware awake and the device cannot sleep, so it is paused, and started again when the screen returns.
     */
    var resting = false
        set(value) {
            if (field == value) return
            field = value
            val current = player ?: return
            // A player still preparing is left alone: start() on it reports an error that would tear the clip
            // down. The prepared listener starts it, or not, by this flag.
            try { if (value) { if (current.isPlaying) current.pause() } else if (prepared) current.start() } catch (_: IllegalStateException) {}
        }
    /** Whether the current player has finished preparing. */
    private var prepared = false

    private var oneShot: File? = null
    private var afterOneShot: (() -> Unit)? = null
    /** Play a clip once over the looping one, then return to it. */
    fun playOnce(clip: File, done: () -> Unit = {}) {
        if (surface == null) { done(); return }
        oneShot = clip; afterOneShot = done; restart()
    }
    private fun endOneShot() {
        if (oneShot == null) return
        oneShot = null
        val done = afterOneShot; afterOneShot = null
        restart(); done?.invoke()
    }

    private var fileStamp = 0L
    fun play(next: File?) {
        // The same path with a newer file is a refreshed avatar: reload it.
        val stamp = next?.lastModified() ?: 0L
        if (next?.path == file?.path && stamp == fileStamp && (player != null || next == null)) return
        file = next; fileStamp = stamp
        restart()
    }

    // Releasing a player can block for seconds on this device's video decoder, and it used to run on the main
    // thread: a held side button then met an unresponsive app. The old player is now released on its own thread,
    // and the next one starts only once that is done, so two players never hold the surface at once.
    private val releaser = java.util.concurrent.Executors.newSingleThreadExecutor()
    private var generation = 0
    private fun detach(old: MediaPlayer) {
        old.setOnCompletionListener(null); old.setOnPreparedListener(null); old.setOnInfoListener(null); old.setOnErrorListener(null)
    }
    private fun restart() {
        val old = player; player = null; prepared = false
        val mine = ++generation
        if (old != null) detach(old)
        // Always through the queue, even with nothing to release: an earlier player may still be letting go of the
        // surface there, and the next one must not start until it has.
        releaser.execute { try { old?.release() } catch (_: Exception) {}; post { if (mine == generation) begin() } }
    }
    private fun begin() {
        val source = oneShot ?: file
        val target = surface
        if (source == null || target == null) { onPlaying(false); return }
        try {
            player = MediaPlayer().apply {
                setDataSource(source.path)
                setSurface(target)
                isLooping = oneShot == null
                setOnCompletionListener { post { endOneShot() } }
                setVolume(0f, 0f)
                setOnPreparedListener { prepared = true; if (!resting) it.start() }
                setOnInfoListener { _, what, _ ->
                    if (what == MediaPlayer.MEDIA_INFO_VIDEO_RENDERING_START) { onPlaying(true); postDelayed({ checkBackdrop() }, 150) }
                    false
                }
                setOnErrorListener { _, what, extra ->
                    Log.w("MuseR1", "avatar: video error $what/$extra for ${source.name}")
                    release(); if (oneShot != null) post { endOneShot() } else onPlaying(false); true
                }
                prepareAsync()
            }
        } catch (error: Exception) {
            Log.w("MuseR1", "avatar: cannot play ${source.name}", error)
            release(); onPlaying(false)
        }
    }

    private fun release() {
        val old = player ?: return
        player = null; prepared = false; generation++
        detach(old)
        releaser.execute { try { old.release() } catch (_: Exception) {} }
    }

    override fun onSurfaceTextureAvailable(texture: SurfaceTexture, width: Int, height: Int) {
        surface = Surface(texture); restart()
    }
    override fun onSurfaceTextureSizeChanged(texture: SurfaceTexture, width: Int, height: Int) {}
    override fun onSurfaceTextureDestroyed(texture: SurfaceTexture): Boolean {
        release(); surface?.release(); surface = null; onPlaying(false); return true
    }
    override fun onSurfaceTextureUpdated(texture: SurfaceTexture) {}
}

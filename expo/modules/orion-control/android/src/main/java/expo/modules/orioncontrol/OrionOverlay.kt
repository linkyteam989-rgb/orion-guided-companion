package expo.modules.orioncontrol

import android.accessibilityservice.AccessibilityService
import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.Shader
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.WindowManager
import android.view.animation.AccelerateDecelerateInterpolator
import android.view.animation.LinearInterpolator

// What the person sees while Orión works: a glowing gradient around the whole screen and a finger where she touches.
// It never takes touches or focus, so gestures and the screen reading pass straight through it.
class OrionOverlay(private val service: AccessibilityService) {
  private val handler = Handler(Looper.getMainLooper())
  private var view: OverlayView? = null

  fun show() {
    handler.post {
      if (view != null) return@post
      val created = OverlayView(service)
      val params = WindowManager.LayoutParams(
        WindowManager.LayoutParams.MATCH_PARENT,
        WindowManager.LayoutParams.MATCH_PARENT,
        WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
          WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
          WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
          WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
        PixelFormat.TRANSLUCENT
      )
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        params.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
      } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        params.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
      }
      try {
        (service.getSystemService(Context.WINDOW_SERVICE) as WindowManager).addView(created, params)
        view = created
      } catch (e: Exception) {
        view = null
      }
    }
  }

  fun hide() {
    handler.post {
      val current = view ?: return@post
      view = null
      current.stop()
      try {
        (service.getSystemService(Context.WINDOW_SERVICE) as WindowManager).removeView(current)
      } catch (e: Exception) {
        // Already gone with the service.
      }
    }
  }

  /** Shows the finger travelling from the first point to the second for as long as the gesture lasts. */
  fun touch(x1: Float, y1: Float, x2: Float, y2: Float, duration: Long) {
    handler.post { view?.touch(x1, y1, x2, y2, duration) }
  }

  private class OverlayView(context: Context) : View(context) {
    private val density = resources.displayMetrics.density
    private val edge = 26f * density
    private val edgePaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val ringPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      style = Paint.Style.STROKE
      strokeWidth = 3f * density
      color = Color.WHITE
    }
    private val dotPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.parseColor("#8B5CF6") }
    private val fingerPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { textSize = 44f * density }
    private val origin = IntArray(2)
    private var shaders: Array<LinearGradient> = emptyArray()
    private var glow = 1f
    private var fingerX = 0f
    private var fingerY = 0f
    private var fingerAlpha = 0f
    private var press = 0f
    private var travel: ValueAnimator? = null

    private val pulse = ValueAnimator.ofFloat(0.55f, 1f).apply {
      duration = 1600
      repeatCount = ValueAnimator.INFINITE
      repeatMode = ValueAnimator.REVERSE
      interpolator = AccelerateDecelerateInterpolator()
      addUpdateListener {
        glow = it.animatedValue as Float
        invalidate()
      }
    }

    init {
      importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
      pulse.start()
    }

    fun stop() {
      pulse.cancel()
      travel?.cancel()
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
      super.onSizeChanged(w, h, oldw, oldh)
      val violet = Color.parseColor("#8B5CF6")
      val pink = Color.parseColor("#D946EF")
      val indigo = Color.parseColor("#6366F1")
      val clear = Color.TRANSPARENT
      shaders = arrayOf(
        LinearGradient(0f, 0f, 0f, edge, violet, clear, Shader.TileMode.CLAMP),
        LinearGradient(0f, h.toFloat(), 0f, h - edge, pink, clear, Shader.TileMode.CLAMP),
        LinearGradient(0f, 0f, edge, 0f, indigo, clear, Shader.TileMode.CLAMP),
        LinearGradient(w.toFloat(), 0f, w - edge, 0f, indigo, clear, Shader.TileMode.CLAMP)
      )
    }

    fun touch(x1: Float, y1: Float, x2: Float, y2: Float, duration: Long) {
      travel?.cancel()
      getLocationOnScreen(origin)
      val startX = x1 - origin[0]
      val startY = y1 - origin[1]
      val endX = x2 - origin[0]
      val endY = y2 - origin[1]
      val moving = duration.coerceAtLeast(160)
      // The finger stays a moment after lifting and is gone well before the next look at the screen.
      val fade = 320L
      travel = ValueAnimator.ofFloat(0f, 1f).apply {
        this.duration = moving + fade
        interpolator = LinearInterpolator()
        addUpdateListener {
          val elapsed = (it.animatedValue as Float) * (moving + fade)
          val along = (elapsed / moving).coerceAtMost(1f)
          fingerX = startX + (endX - startX) * along
          fingerY = startY + (endY - startY) * along
          press = along
          fingerAlpha = if (elapsed <= moving) 1f else 1f - (elapsed - moving) / fade
          invalidate()
        }
        start()
      }
    }

    override fun onDraw(canvas: Canvas) {
      val w = width.toFloat()
      val h = height.toFloat()
      if (shaders.size == 4) {
        edgePaint.alpha = (glow * 215).toInt()
        edgePaint.shader = shaders[0]
        canvas.drawRect(0f, 0f, w, edge, edgePaint)
        edgePaint.shader = shaders[1]
        canvas.drawRect(0f, h - edge, w, h, edgePaint)
        edgePaint.shader = shaders[2]
        canvas.drawRect(0f, 0f, edge, h, edgePaint)
        edgePaint.shader = shaders[3]
        canvas.drawRect(w - edge, 0f, w, h, edgePaint)
      }
      if (fingerAlpha > 0.01f) {
        val alpha = (fingerAlpha * 255).toInt()
        dotPaint.alpha = (alpha * 0.45f).toInt()
        ringPaint.alpha = alpha
        fingerPaint.alpha = alpha
        canvas.drawCircle(fingerX, fingerY, 14f * density, dotPaint)
        canvas.drawCircle(fingerX, fingerY, (14f + 12f * press) * density, ringPaint)
        val finger = "\uD83D\uDC46"
        val half = fingerPaint.measureText(finger) / 2f
        // The fingertip of the pointing hand rests on the touched point.
        canvas.drawText(finger, fingerX - half, fingerY + fingerPaint.textSize * 0.98f, fingerPaint)
      }
    }
  }
}

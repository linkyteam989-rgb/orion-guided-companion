package expo.modules.orioncontrol

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Path
import android.graphics.Rect
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.util.Base64
import android.view.Display
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityWindowInfo
import java.io.ByteArrayOutputStream
import kotlin.coroutines.resume
import kotlinx.coroutines.delay
import kotlinx.coroutines.suspendCancellableCoroutine

// Orión's eyes and hands: reads what is on screen and acts on it the way a person would.
class OrionAccessibilityService : AccessibilityService() {
  companion object {
    @Volatile
    var instance: OrionAccessibilityService? = null
    private const val MAX_NODES = 140
  }

  @Volatile
  var changeCount = 0L

  @Volatile
  var lastChangeAt = 0L

  @Volatile
  private var lastNodes: List<AccessibilityNodeInfo> = emptyList()

  private val overlay by lazy { OrionOverlay(this) }

  /** Shows or hides the glowing frame that tells the person Orión is working. */
  fun setWorking(on: Boolean) {
    if (on) overlay.show() else overlay.hide()
  }

  override fun onServiceConnected() {
    super.onServiceConnected()
    instance = this
    OrionHub.send("onServiceState", mapOf("enabled" to true))
  }

  override fun onUnbind(intent: Intent?): Boolean {
    overlay.hide()
    instance = null
    OrionHub.send("onServiceState", mapOf("enabled" to false))
    return super.onUnbind(intent)
  }

  override fun onDestroy() {
    // Android can destroy the service without unbinding it first; the app must still learn it is gone.
    if (instance === this) {
      overlay.hide()
      instance = null
      OrionHub.send("onServiceState", mapOf("enabled" to false))
    }
    super.onDestroy()
  }

  override fun onInterrupt() {}

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    val type = event?.eventType ?: return
    if (
      type == AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED ||
      type == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED ||
      type == AccessibilityEvent.TYPE_WINDOWS_CHANGED ||
      type == AccessibilityEvent.TYPE_VIEW_TEXT_CHANGED ||
      type == AccessibilityEvent.TYPE_VIEW_SCROLLED
    ) {
      changeCount += 1
      lastChangeAt = SystemClock.uptimeMillis()
    }
  }

  // ---- Reading the screen ----

  fun readScreen(): Map<String, Any?> {
    val root = rootInActiveWindow
    val nodes = ArrayList<AccessibilityNodeInfo>()
    val out = ArrayList<Map<String, Any?>>()
    if (root != null) collect(root, nodes, out, 0)
    lastNodes = nodes

    var width = resources.displayMetrics.widthPixels
    var height = resources.displayMetrics.heightPixels
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      val bounds = (getSystemService(Context.WINDOW_SERVICE) as WindowManager).currentWindowMetrics.bounds
      width = bounds.width()
      height = bounds.height()
    }
    val keyboard = try {
      windows.any { it.type == AccessibilityWindowInfo.TYPE_INPUT_METHOD }
    } catch (e: Exception) {
      false
    }
    val focused = nodes.indexOfFirst { it.isEditable && it.isFocused }

    return mapOf(
      "app" to (root?.packageName?.toString() ?: ""),
      "own" to (root?.packageName?.toString() == packageName),
      "width" to width,
      "height" to height,
      "keyboardVisible" to keyboard,
      "focusedNode" to (if (focused >= 0) focused else null),
      "nodes" to out
    )
  }

  private fun collect(
    node: AccessibilityNodeInfo,
    nodes: MutableList<AccessibilityNodeInfo>,
    out: MutableList<Map<String, Any?>>,
    depth: Int
  ) {
    if (out.size >= MAX_NODES || depth > 40) return
    if (node.isVisibleToUser) {
      val text = node.text?.toString()?.take(200) ?: ""
      val desc = node.contentDescription?.toString()?.take(200) ?: ""
      val interesting = text.isNotEmpty() || desc.isNotEmpty() || node.isClickable || node.isLongClickable ||
        node.isEditable || node.isScrollable || node.isCheckable
      if (interesting) {
        val rect = Rect()
        node.getBoundsInScreen(rect)
        if (rect.width() > 0 && rect.height() > 0) {
          val id = nodes.size
          nodes.add(node)
          out.add(
            mapOf(
              "id" to id,
              "role" to (node.className?.toString()?.substringAfterLast('.') ?: ""),
              "text" to text,
              "desc" to desc,
              "bounds" to listOf(rect.left, rect.top, rect.right, rect.bottom),
              "clickable" to (node.isClickable || node.isLongClickable),
              "editable" to node.isEditable,
              "focused" to node.isFocused,
              "scrollable" to node.isScrollable,
              "checked" to node.isChecked,
              "enabled" to node.isEnabled
            )
          )
        }
      }
    }
    for (index in 0 until node.childCount) {
      val child = node.getChild(index) ?: continue
      collect(child, nodes, out, depth + 1)
    }
  }

  fun screenContains(text: String): Boolean {
    val root = rootInActiveWindow ?: return false
    return contains(root, text, 0)
  }

  private fun contains(node: AccessibilityNodeInfo, text: String, depth: Int): Boolean {
    if (depth > 40) return false
    if (node.text?.toString()?.contains(text, ignoreCase = true) == true) return true
    if (node.contentDescription?.toString()?.contains(text, ignoreCase = true) == true) return true
    for (index in 0 until node.childCount) {
      val child = node.getChild(index) ?: continue
      if (contains(child, text, depth + 1)) return true
    }
    return false
  }

  // How many sampled points differ from the previous screenshot; null when there is nothing to compare with.
  // The outer margin is left out: the working frame and the status bar clock move on their own.
  var lastMoved: Int? = null
  private var signature: IntArray? = null
  private var signatureShape = 0L

  private fun compare(bitmap: Bitmap): Int? {
    val cols = 128
    val rows = 192
    val next = IntArray(cols * rows)
    val left = bitmap.width * 0.05f
    val top = bitmap.height * 0.05f
    val w = bitmap.width * 0.9f
    val h = bitmap.height * 0.9f
    for (r in 0 until rows) {
      for (c in 0 until cols) {
        val p = bitmap.getPixel((left + w * (c + 0.5f) / cols).toInt(), (top + h * (r + 0.5f) / rows).toInt())
        next[r * cols + c] = (((p shr 16) and 0xFF) * 3 + ((p shr 8) and 0xFF) * 6 + (p and 0xFF)) / 10
      }
    }
    val shape = bitmap.width.toLong() * 100000L + bitmap.height
    val previous = signature
    val same = shape == signatureShape
    signature = next
    signatureShape = shape
    if (previous == null || !same) return null
    var moved = 0
    for (i in next.indices) if (Math.abs(next[i] - previous[i]) > 14) moved++
    return moved
  }

  suspend fun screenshot(maxSide: Int): String? {
    lastMoved = null
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return null
    return suspendCancellableCoroutine { continuation ->
      val callback = object : TakeScreenshotCallback {
        override fun onSuccess(result: ScreenshotResult) {
          val encoded = try {
            val buffer = result.hardwareBuffer
            val hardware = Bitmap.wrapHardwareBuffer(buffer, result.colorSpace)
            buffer.close()
            if (hardware == null) {
              null
            } else {
              val soft = hardware.copy(Bitmap.Config.ARGB_8888, false)
              val scale = maxSide.toFloat() / maxOf(soft.width, soft.height).toFloat()
              val scaled = if (scale < 1f) {
                Bitmap.createScaledBitmap(soft, Math.round(soft.width * scale), Math.round(soft.height * scale), true)
              } else {
                soft
              }
              lastMoved = compare(scaled)
              val stream = ByteArrayOutputStream()
              scaled.compress(Bitmap.CompressFormat.JPEG, 60, stream)
              Base64.encodeToString(stream.toByteArray(), Base64.NO_WRAP)
            }
          } catch (e: Exception) {
            null
          }
          if (continuation.isActive) continuation.resume(encoded)
        }

        override fun onFailure(errorCode: Int) {
          if (continuation.isActive) continuation.resume(null)
        }
      }
      try {
        takeScreenshot(Display.DEFAULT_DISPLAY, mainExecutor, callback)
      } catch (e: Exception) {
        if (continuation.isActive) continuation.resume(null)
      }
    }
  }

  // ---- Acting ----

  private fun ok(message: String): Map<String, Any?> = mapOf("ok" to true, "message" to message)

  private fun fail(message: String): Map<String, Any?> = mapOf("ok" to false, "message" to message)

  private fun number(action: Map<String, Any?>, key: String): Float? = (action[key] as? Number)?.toFloat()

  private fun focusedInput(): AccessibilityNodeInfo? {
    val focused = rootInActiveWindow?.findFocus(AccessibilityNodeInfo.FOCUS_INPUT) ?: return null
    return if (focused.isEditable) focused else null
  }

  suspend fun perform(action: Map<String, Any?>): Map<String, Any?> {
    val type = action["type"] as? String ?: return fail("La acción no tiene tipo")
    val node = (action["node"] as? Number)?.toInt()?.let { lastNodes.getOrNull(it) }
    if (action["node"] != null && node == null) return fail("Ese elemento ya no existe en la pantalla")
    if (node != null) node.refresh()
    var x = number(action, "x")
    var y = number(action, "y")
    if (node != null) {
      // The middle of the part of the element that is really on screen, so the finger never lands outside it.
      val rect = Rect()
      node.getBoundsInScreen(rect)
      val metrics = resources.displayMetrics
      val visible = Rect(rect)
      if (visible.intersect(0, 0, maxOf(metrics.widthPixels, rect.left + 1), maxOf(metrics.heightPixels, rect.top + 1)) && !visible.isEmpty) {
        x = visible.exactCenterX()
        y = visible.exactCenterY()
      } else {
        x = rect.exactCenterX()
        y = rect.exactCenterY()
      }
    }
    val text = action["text"] as? String
    val target = action["target"] as? String
    val duration = (action["durationMs"] as? Number)?.toLong()

    return when (type) {
      "tap" -> {
        // A real finger touch first: many apps and games ignore the accessibility click yet answer that it worked.
        // A repeat of a touch that did nothing goes the other way round: the element's own click, or a longer press.
        val firm = action["firm"] == true
        if (firm && node != null && node.isClickable && node.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
          ok("Toque hecho")
        } else if (x != null && y != null && gesture(x, y, x, y, if (firm) 180 else 80)) {
          ok("Toque hecho en (${x.toInt()}, ${y.toInt()})")
        } else if (node != null && node.isClickable && node.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
          ok("Toque hecho")
        } else if (x == null || y == null) {
          fail("Falta indicar dónde tocar")
        } else {
          fail("El sistema canceló el toque")
        }
      }
      "long_press" -> {
        if (x == null || y == null) fail("Falta indicar dónde mantener pulsado")
        else if (gesture(x, y, x, y, duration?.coerceIn(500, 3000) ?: 700)) ok("Pulsación larga hecha")
        else fail("El sistema canceló la pulsación")
      }
      "swipe" -> {
        val x2 = number(action, "x2")
        val y2 = number(action, "y2")
        if (x == null || y == null || x2 == null || y2 == null) fail("Faltan los puntos del deslizamiento")
        else if (gesture(x, y, x2, y2, duration?.coerceIn(100, 2000) ?: 350)) ok("Deslizamiento hecho")
        else fail("El sistema canceló el deslizamiento")
      }
      "focus_field" -> {
        if (node != null && node.isEditable) {
          val touched = x != null && y != null && gesture(x, y, x, y, 80)
          if (touched) delay(150)
          node.refresh()
          if (!touched || !node.isFocused) {
            node.performAction(AccessibilityNodeInfo.ACTION_FOCUS)
            node.performAction(AccessibilityNodeInfo.ACTION_CLICK)
          }
          ok("Campo tocado; comprueba que quedó enfocado")
        } else if (x != null && y != null) {
          if (gesture(x, y, x, y, 60)) ok("Toque hecho sobre el campo; comprueba que quedó enfocado") else fail("El sistema canceló el toque")
        } else {
          fail("Falta indicar qué campo abrir")
        }
      }
      "type_text" -> {
        val field = focusedInput()
          ?: return fail("No hay ningún campo de texto abierto y enfocado. Abre primero el campo con focus_field.")
        if (node != null && node.isEditable && !node.isFocused) {
          return fail("Ese campo no está enfocado. Ábrelo primero con focus_field.")
        }
        if (text == null) return fail("Falta el texto que escribir")
        val showingHint = field.isShowingHintText
        val existing = if (showingHint) "" else (field.text?.toString() ?: "")
        setText(field, existing + text)
      }
      "clear_text" -> {
        val field = focusedInput() ?: return fail("No hay ningún campo de texto enfocado")
        setText(field, "")
      }
      "select_all" -> {
        val field = focusedInput() ?: return fail("No hay ningún campo de texto enfocado")
        val arguments = Bundle()
        arguments.putInt(AccessibilityNodeInfo.ACTION_ARGUMENT_SELECTION_START_INT, 0)
        arguments.putInt(AccessibilityNodeInfo.ACTION_ARGUMENT_SELECTION_END_INT, field.text?.length ?: 0)
        if (field.performAction(AccessibilityNodeInfo.ACTION_SET_SELECTION, arguments)) ok("Texto seleccionado") else fail("No se pudo seleccionar el texto")
      }
      "copy_selection" -> {
        val field = focusedInput() ?: return fail("No hay ningún campo de texto enfocado")
        if (field.performAction(AccessibilityNodeInfo.ACTION_COPY)) ok("Selección copiada") else fail("No se pudo copiar")
      }
      "copy_text" -> {
        if (text == null) return fail("Falta el texto que copiar")
        val clipboard = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        clipboard.setPrimaryClip(ClipData.newPlainText("Orión", text))
        ok("Texto copiado al portapapeles")
      }
      "paste" -> {
        val field = focusedInput()
          ?: return fail("No hay ningún campo de texto abierto y enfocado. Abre primero el campo con focus_field.")
        if (field.performAction(AccessibilityNodeInfo.ACTION_PASTE)) ok("Texto pegado") else fail("No se pudo pegar")
      }
      "submit" -> {
        val field = focusedInput() ?: return fail("No hay ningún campo de texto enfocado")
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return fail("Este teléfono no permite enviar con Intro; toca el botón de enviar")
        if (field.performAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_IME_ENTER.id)) ok("Intro pulsado") else fail("El campo no aceptó Intro; toca el botón de enviar")
      }
      "global" -> {
        val code = when (target) {
          "back" -> GLOBAL_ACTION_BACK
          "home" -> GLOBAL_ACTION_HOME
          "recents" -> GLOBAL_ACTION_RECENTS
          "notifications" -> GLOBAL_ACTION_NOTIFICATIONS
          "quick_settings" -> GLOBAL_ACTION_QUICK_SETTINGS
          else -> return fail("Acción del sistema desconocida")
        }
        if (performGlobalAction(code)) ok("Hecho") else fail("El sistema no realizó la acción")
      }
      "open_app" -> {
        if (target == null) fail("Falta el nombre de la app") else openApp(target)
      }
      else -> fail("Acción desconocida: $type")
    }
  }

  private fun setText(field: AccessibilityNodeInfo, value: String): Map<String, Any?> {
    val arguments = Bundle()
    arguments.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, value)
    return if (field.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, arguments)) ok("Texto escrito") else fail("El campo no aceptó el texto")
  }

  private fun openApp(target: String): Map<String, Any?> {
    val manager = packageManager
    var intent = manager.getLaunchIntentForPackage(target)
    if (intent == null) {
      val query = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
      val match = manager.queryIntentActivities(query, 0).firstOrNull {
        it.loadLabel(manager).toString().contains(target, ignoreCase = true)
      }
      if (match != null) intent = manager.getLaunchIntentForPackage(match.activityInfo.packageName)
    }
    if (intent == null) return fail("No encontré la app \"$target\" en el teléfono")
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    return try {
      startActivity(intent)
      ok("App abierta")
    } catch (e: Exception) {
      fail("No se pudo abrir la app")
    }
  }

  private suspend fun gesture(x1: Float, y1: Float, x2: Float, y2: Float, duration: Long): Boolean =
    suspendCancellableCoroutine { continuation ->
      val path = Path()
      path.moveTo(x1, y1)
      if (x1 == x2 && y1 == y2) path.lineTo(x1 + 0.5f, y1) else path.lineTo(x2, y2)
      val description = GestureDescription.Builder()
        .addStroke(GestureDescription.StrokeDescription(path, 0, duration))
        .build()
      val callback = object : GestureResultCallback() {
        override fun onCompleted(gestureDescription: GestureDescription?) {
          if (continuation.isActive) continuation.resume(true)
        }

        override fun onCancelled(gestureDescription: GestureDescription?) {
          if (continuation.isActive) continuation.resume(false)
        }
      }
      overlay.touch(x1, y1, x2, y2, duration)
      val accepted = dispatchGesture(description, callback, null)
      if (!accepted && continuation.isActive) continuation.resume(false)
    }
}

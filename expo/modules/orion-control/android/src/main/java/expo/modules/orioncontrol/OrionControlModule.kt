package expo.modules.orioncontrol

import android.content.ContentValues
import android.content.ComponentName
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.SystemClock
import android.provider.MediaStore
import android.provider.Settings
import android.util.Base64
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext

class ServiceOffException : CodedException("ERR_ORION_SERVICE_OFF", "El control de pantalla de Orión no está activado", null)

class ImageSaveException : CodedException("ERR_ORION_IMAGE", "No se pudo guardar la imagen en la galería", null)

private val REACTING = setOf("tap", "long_press", "swipe", "focus_field", "global", "open_app")

// The bridge between the app's agent loop and Orión's Android services.
class OrionControlModule : Module() {
  private var shotCount: Long? = null

  private val context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val service
    get() = OrionAccessibilityService.instance ?: throw ServiceOffException()

  override fun definition() = ModuleDefinition {
    Name("OrionControl")

    Events("onSpeech", "onStopRequested", "onServiceState", "onSessionError")

    OnCreate {
      OrionHub.emit = { name, body -> sendEvent(name, body) }
    }

    OnDestroy {
      OrionHub.emit = null
    }

    Function("isServiceEnabled") {
      OrionAccessibilityService.instance != null
    }

    // "stuck" is Android's stale switch: listed as on in Settings, but the system never bound the service
    // (usual after reinstalling or force-stopping the app), so only turning it off and on again connects it.
    Function("serviceState") {
      if (OrionAccessibilityService.instance != null) {
        "on"
      } else {
        val listed = Settings.Secure.getString(context.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: ""
        val own = ComponentName(context, OrionAccessibilityService::class.java)
        if (listed.split(':').any { ComponentName.unflattenFromString(it) == own }) "stuck" else "off"
      }
    }

    Function("openAppSettings") {
      val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", context.packageName, null))
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(intent)
    }

    Function("openAccessibilitySettings") {
      val intent = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(intent)
    }

    AsyncFunction("getScreen") Coroutine { withScreenshot: Boolean ->
      val current = service
      // Remembered so a wait also notices what arrived while the model was still deciding on this capture.
      if (withScreenshot) shotCount = current.changeCount
      val screen = HashMap<String, Any?>(current.readScreen())
      screen["screenshot"] = if (withScreenshot) current.screenshot(1440) else null
      screen["moved"] = if (withScreenshot) current.lastMoved else null
      screen
    }

    // Acts, then watches a moment to report whether the screen answered: a touch that changes nothing did not land.
    AsyncFunction("perform") Coroutine { action: Map<String, Any?> ->
      val current = service
      val before = current.changeCount
      val result = HashMap<String, Any?>(current.perform(action))
      if (result["ok"] == true && REACTING.contains(action["type"] as? String ?: "")) {
        val deadline = SystemClock.uptimeMillis() + 1000
        while (current.changeCount == before && SystemClock.uptimeMillis() < deadline) delay(15)
        result["changed"] = current.changeCount != before
      }
      result
    }

    Function("setWorking") { on: Boolean ->
      OrionAccessibilityService.instance?.setWorking(on)
    }

    // Puts a generated image in the gallery as its newest picture, so a chat's album picker shows it first.
    AsyncFunction("saveImage") Coroutine { base64: String ->
      val resolver = context.contentResolver
      withContext(Dispatchers.IO) {
        val bytes = Base64.decode(base64, Base64.DEFAULT)
        val now = System.currentTimeMillis()
        val values = ContentValues().apply {
          put(MediaStore.Images.Media.DISPLAY_NAME, "orion_$now.jpg")
          put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg")
          put(MediaStore.Images.Media.DATE_ADDED, now / 1000)
          put(MediaStore.Images.Media.DATE_MODIFIED, now / 1000)
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            put(MediaStore.Images.Media.DATE_TAKEN, now)
            put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Orion")
            put(MediaStore.Images.Media.IS_PENDING, 1)
          }
        }
        val uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values) ?: throw ImageSaveException()
        resolver.openOutputStream(uri)?.use { it.write(bytes) } ?: throw ImageSaveException()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
          val ready = ContentValues().apply { put(MediaStore.Images.Media.IS_PENDING, 0) }
          resolver.update(uri, ready, null, null)
        }
        uri.toString()
      }
    }

    // Timers in JS stop when the app is in the background, so waiting happens here.
    AsyncFunction("sleep") Coroutine { ms: Int ->
      delay(ms.toLong().coerceIn(0, 120000))
    }

    // Waits, without touching anything, until the screen changes or shows the given text.
    AsyncFunction("waitForChange") Coroutine { timeoutMs: Int, text: String? ->
      val current = service
      val startCount = shotCount ?: current.changeCount
      val deadline = SystemClock.uptimeMillis() + timeoutMs.toLong().coerceIn(250, 120000)
      var changed = false
      while (SystemClock.uptimeMillis() < deadline) {
        val live = OrionAccessibilityService.instance ?: break
        changed = if (text.isNullOrEmpty()) live.changeCount != startCount else live.screenContains(text)
        if (changed) break
        delay(if (text.isNullOrEmpty()) 20 else 80)
      }
      changed
    }

    // Waits until the screen has been still for quietMs, or maxMs passes.
    AsyncFunction("settle") Coroutine { quietMs: Int, maxMs: Int ->
      val deadline = SystemClock.uptimeMillis() + maxMs.toLong().coerceIn(100, 30000)
      while (SystemClock.uptimeMillis() < deadline) {
        val live = OrionAccessibilityService.instance ?: break
        if (SystemClock.uptimeMillis() - live.lastChangeAt >= quietMs) break
        delay(15)
      }
    }

    Function("startSession") { voice: Boolean ->
      val intent = Intent(context, OrionSessionService::class.java).putExtra(OrionSessionService.EXTRA_VOICE, voice)
      context.startForegroundService(intent)
    }

    Function("stopSession") {
      context.stopService(Intent(context, OrionSessionService::class.java))
    }

    Function("speak") { text: String ->
      OrionSessionService.instance?.speak(text)
    }

    Function("setListening") { on: Boolean ->
      OrionSessionService.instance?.setListening(on)
    }
  }
}

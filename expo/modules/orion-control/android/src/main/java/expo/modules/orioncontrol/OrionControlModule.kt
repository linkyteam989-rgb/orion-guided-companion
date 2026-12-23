package expo.modules.orioncontrol

import android.content.Intent
import android.os.SystemClock
import android.provider.Settings
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.delay

class ServiceOffException : CodedException("ERR_ORION_SERVICE_OFF", "El control de pantalla de Orión no está activado", null)

// The bridge between the app's agent loop and Orión's Android services.
class OrionControlModule : Module() {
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

    Function("openAccessibilitySettings") {
      val intent = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(intent)
    }

    AsyncFunction("getScreen") Coroutine { withScreenshot: Boolean ->
      val current = service
      val screen = HashMap<String, Any?>(current.readScreen())
      screen["screenshot"] = if (withScreenshot) current.screenshot(720) else null
      screen
    }

    AsyncFunction("perform") Coroutine { action: Map<String, Any?> ->
      service.perform(action)
    }

    // Timers in JS stop when the app is in the background, so waiting happens here.
    AsyncFunction("sleep") Coroutine { ms: Int ->
      delay(ms.toLong().coerceIn(0, 120000))
    }

    // Waits, without touching anything, until the screen changes or shows the given text.
    AsyncFunction("waitForChange") Coroutine { timeoutMs: Int, text: String? ->
      val current = service
      val startCount = current.changeCount
      val deadline = SystemClock.uptimeMillis() + timeoutMs.toLong().coerceIn(250, 120000)
      var changed = false
      while (SystemClock.uptimeMillis() < deadline) {
        delay(250)
        val live = OrionAccessibilityService.instance ?: break
        changed = if (text.isNullOrEmpty()) live.changeCount != startCount else live.screenContains(text)
        if (changed) break
      }
      changed
    }

    // Waits until the screen has been still for quietMs, or maxMs passes.
    AsyncFunction("settle") Coroutine { quietMs: Int, maxMs: Int ->
      val deadline = SystemClock.uptimeMillis() + maxMs.toLong().coerceIn(100, 30000)
      while (SystemClock.uptimeMillis() < deadline) {
        delay(120)
        val live = OrionAccessibilityService.instance ?: break
        if (SystemClock.uptimeMillis() - live.lastChangeAt >= quietMs) break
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

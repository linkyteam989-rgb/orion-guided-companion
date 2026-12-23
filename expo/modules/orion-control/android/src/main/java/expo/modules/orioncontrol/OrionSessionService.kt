package expo.modules.orioncontrol

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.drawable.Icon
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import java.util.Locale
import java.util.UUID

// Keeps a working session alive in the background, listens to the person and speaks Orión's replies.
// Listening and speaking run here, apart from the screen actions, so talking never pauses the task.
class OrionSessionService : Service() {
  companion object {
    const val ACTION_STOP = "expo.modules.orioncontrol.STOP"
    const val EXTRA_VOICE = "voice"
    private const val CHANNEL = "orion_session"
    private const val NOTIFICATION_ID = 7301

    @Volatile
    var instance: OrionSessionService? = null
  }

  private val handler = Handler(Looper.getMainLooper())
  private var recognizer: SpeechRecognizer? = null
  private var tts: TextToSpeech? = null
  private var ttsReady = false
  private var wantListening = false
  private var speaking = false
  private val pendingSpeech = ArrayList<String>()

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    instance = this
    tts = TextToSpeech(this) { status ->
      handler.post {
        ttsReady = status == TextToSpeech.SUCCESS
        if (ttsReady) {
          tts?.language = Locale.forLanguageTag("es")
          tts?.setOnUtteranceProgressListener(progress)
          val queued = ArrayList(pendingSpeech)
          pendingSpeech.clear()
          queued.forEach { speakNow(it) }
        }
      }
    }
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_STOP) {
      OrionHub.send("onStopRequested")
      return START_NOT_STICKY
    }
    val voice = intent?.getBooleanExtra(EXTRA_VOICE, false) ?: false
    val started = enterForeground(voice)
    if (!started) {
      OrionHub.send("onSessionError", mapOf("message" to "No se pudo mantener la sesión en segundo plano"))
      stopSelf()
      return START_NOT_STICKY
    }
    handler.post {
      wantListening = voice
      if (voice) startRecognizer()
    }
    return START_NOT_STICKY
  }

  private fun enterForeground(voice: Boolean): Boolean {
    val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    manager.createNotificationChannel(NotificationChannel(CHANNEL, "Sesión de Orión", NotificationManager.IMPORTANCE_LOW))
    val stopIntent = Intent(this, OrionSessionService::class.java).setAction(ACTION_STOP)
    val stopPending = PendingIntent.getService(
      this,
      1,
      stopIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    val icon: Icon? = null
    val notification = Notification.Builder(this, CHANNEL)
      .setContentTitle("Orión está trabajando")
      .setContentText(if (voice) "Te escucha mientras trabaja. Toca Detener para parar." else "Toca Detener para parar.")
      .setSmallIcon(android.R.drawable.ic_btn_speak_now)
      .setOngoing(true)
      .addAction(Notification.Action.Builder(icon, "Detener", stopPending).build())
      .build()
    return try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE)
      } else {
        startForeground(NOTIFICATION_ID, notification)
      }
      true
    } catch (e: Exception) {
      false
    }
  }

  override fun onDestroy() {
    instance = null
    handler.removeCallbacksAndMessages(null)
    try {
      recognizer?.destroy()
    } catch (e: Exception) {
    }
    recognizer = null
    tts?.stop()
    tts?.shutdown()
    tts = null
    super.onDestroy()
  }

  // ---- Speaking ----

  fun speak(text: String) {
    handler.post {
      if (!ttsReady) pendingSpeech.add(text) else speakNow(text)
    }
  }

  private fun speakNow(text: String) {
    speaking = true
    stopRecognizer()
    tts?.speak(text, TextToSpeech.QUEUE_ADD, null, UUID.randomUUID().toString())
  }

  private val progress = object : UtteranceProgressListener() {
    override fun onStart(utteranceId: String?) {}

    override fun onDone(utteranceId: String?) {
      resumeAfterSpeech()
    }

    @Deprecated("Deprecated in Java")
    override fun onError(utteranceId: String?) {
      resumeAfterSpeech()
    }
  }

  private fun resumeAfterSpeech() {
    handler.postDelayed({
      if (tts?.isSpeaking != true) {
        speaking = false
        if (wantListening) startRecognizer()
      }
    }, 250)
  }

  // ---- Listening ----

  fun setListening(on: Boolean) {
    handler.post {
      wantListening = on
      if (on) startRecognizer() else stopRecognizer()
    }
  }

  private fun stopRecognizer() {
    try {
      recognizer?.cancel()
    } catch (e: Exception) {
    }
  }

  private fun startRecognizer() {
    if (!wantListening || speaking) return
    if (!SpeechRecognizer.isRecognitionAvailable(this)) {
      OrionHub.send("onSessionError", mapOf("message" to "Este teléfono no tiene reconocimiento de voz disponible"))
      wantListening = false
      return
    }
    if (recognizer == null) {
      recognizer = SpeechRecognizer.createSpeechRecognizer(this)
      recognizer?.setRecognitionListener(listener)
    }
    val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
    intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
    intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "es")
    intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false)
    intent.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, packageName)
    try {
      recognizer?.startListening(intent)
    } catch (e: Exception) {
      restartLater(1500)
    }
  }

  private fun restartLater(delayMs: Long) {
    handler.postDelayed({ startRecognizer() }, delayMs)
  }

  private val listener = object : RecognitionListener {
    override fun onReadyForSpeech(params: Bundle?) {}

    override fun onBeginningOfSpeech() {}

    override fun onRmsChanged(rmsdB: Float) {}

    override fun onBufferReceived(buffer: ByteArray?) {}

    override fun onEndOfSpeech() {}

    override fun onPartialResults(partialResults: Bundle?) {}

    override fun onEvent(eventType: Int, params: Bundle?) {}

    override fun onError(error: Int) {
      if (error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) {
        wantListening = false
        OrionHub.send("onSessionError", mapOf("message" to "Falta el permiso del micrófono"))
        return
      }
      val quick = error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT
      restartLater(if (quick) 300 else 1500)
    }

    override fun onResults(results: Bundle?) {
      val heard = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.trim()
      if (!heard.isNullOrEmpty()) OrionHub.send("onSpeech", mapOf("text" to heard))
      restartLater(300)
    }
  }
}

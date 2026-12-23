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
import android.media.AudioAttributes
import android.media.AudioManager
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
import android.speech.tts.Voice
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
    private const val GOOGLE_TTS = "com.google.android.tts"
    // SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED and ERROR_LANGUAGE_UNAVAILABLE (API 31).
    private const val LANGUAGE_NOT_SUPPORTED = 12
    private const val LANGUAGE_UNAVAILABLE = 13

    @Volatile
    var instance: OrionSessionService? = null
  }

  private val handler = Handler(Looper.getMainLooper())
  private var recognizer: SpeechRecognizer? = null
  private var tts: TextToSpeech? = null
  private var ttsReady = false
  private var wantListening = false
  private var speaking = false
  private var queuedUtterances = 0
  private val pendingSpeech = ArrayList<String>()
  // The recognizer that runs on the phone itself makes no activation sound; the default one is the fallback.
  private var onDevice = false
  private var onDeviceRuledOut = false
  private val mutedStreams = ArrayList<Int>()
  private val unmute = Runnable { unmuteNow() }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    instance = this
    // Google's engine has the most natural Spanish voices; Android falls back to the phone's default when it is missing.
    tts = TextToSpeech(this, { status ->
      handler.post {
        ttsReady = status == TextToSpeech.SUCCESS
        if (ttsReady) {
          tts?.language = Locale.forLanguageTag("es")
          pickVoice()
          tts?.setSpeechRate(1.04f)
          tts?.setPitch(1.0f)
          tts?.setAudioAttributes(
            AudioAttributes.Builder()
              .setUsage(AudioAttributes.USAGE_ASSISTANT)
              .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
              .build()
          )
          tts?.setOnUtteranceProgressListener(progress)
          val queued = ArrayList(pendingSpeech)
          pendingSpeech.clear()
          queued.forEach { speakNow(it) }
        }
      }
    }, GOOGLE_TTS)
  }

  // Chooses the most natural Spanish voice installed: highest quality first, then the person's region, then a female voice.
  private fun pickVoice() {
    val engine = tts ?: return
    val device = Locale.getDefault()
    val voices = try {
      engine.voices
    } catch (e: Exception) {
      null
    } ?: return
    val best = voices
      .filter { it.locale.language == "es" && !it.features.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED) }
      .maxByOrNull { voiceScore(it, device) } ?: return
    try {
      engine.voice = best
    } catch (e: Exception) {
    }
  }

  private fun voiceScore(voice: Voice, device: Locale): Int {
    var score = voice.quality
    val country = voice.locale.country
    if (device.language == "es" && country == device.country) score += 60
    else if (country == "US" || country == "MX" || country == "419") score += 30
    val name = voice.name.lowercase(Locale.ROOT)
    if (name.contains("female") || name.contains("-sfb") || name.contains("-esc") || name.contains("-eea") || name.contains("-eec")) score += 40
    if (voice.isNetworkConnectionRequired) score -= 10
    return score
  }

  // Removes what a voice would read as symbols, and breaks the text into sentences so each gets its own intonation.
  private fun spokenParts(text: String): List<String> {
    val clean = text
      .replace(Regex("https?://\\S+"), "")
      .replace(Regex("[*_#`>|~\\[\\]{}]"), "")
      .replace(Regex("\\s+"), " ")
      .trim()
    return clean.split(Regex("(?<=[.!?…])\\s+")).map { it.trim() }.filter { it.isNotEmpty() }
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
    unmuteNow()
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
    val parts = spokenParts(text)
    if (parts.isEmpty()) return
    speaking = true
    stopRecognizer()
    unmuteNow()
    parts.forEachIndexed { index, part ->
      queuedUtterances++
      tts?.speak(part, TextToSpeech.QUEUE_ADD, null, UUID.randomUUID().toString())
      if (index < parts.size - 1) {
        queuedUtterances++
        tts?.playSilentUtterance(140L, TextToSpeech.QUEUE_ADD, UUID.randomUUID().toString())
      }
    }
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

  // Listening resumes only after everything queued has been said, so she never hears her own voice.
  private fun resumeAfterSpeech() {
    handler.post {
      queuedUtterances = (queuedUtterances - 1).coerceAtLeast(0)
      if (queuedUtterances > 0) return@post
      handler.postDelayed({
        if (queuedUtterances == 0 && tts?.isSpeaking != true) {
          speaking = false
          if (wantListening) startRecognizer()
        }
      }, 250)
    }
  }

  // ---- Activation sound ----

  // The recognizer's start and end tones are silenced for a moment around each (re)start, so only the task is heard.
  private fun muteBeep() {
    val audio = getSystemService(Context.AUDIO_SERVICE) as AudioManager
    val streams = if (onDevice) {
      listOf(AudioManager.STREAM_NOTIFICATION, AudioManager.STREAM_SYSTEM)
    } else {
      listOf(AudioManager.STREAM_NOTIFICATION, AudioManager.STREAM_SYSTEM, AudioManager.STREAM_MUSIC)
    }
    for (stream in streams) {
      if (mutedStreams.contains(stream)) continue
      try {
        if (!audio.isStreamMute(stream)) {
          audio.adjustStreamVolume(stream, AudioManager.ADJUST_MUTE, 0)
          mutedStreams.add(stream)
        }
      } catch (e: Exception) {
      }
    }
    handler.removeCallbacks(unmute)
    handler.postDelayed(unmute, 900)
  }

  private fun unmuteNow() {
    handler.removeCallbacks(unmute)
    if (mutedStreams.isEmpty()) return
    val audio = getSystemService(Context.AUDIO_SERVICE) as AudioManager
    for (stream in mutedStreams) {
      try {
        audio.adjustStreamVolume(stream, AudioManager.ADJUST_UNMUTE, 0)
      } catch (e: Exception) {
      }
    }
    mutedStreams.clear()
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
      onDevice = !onDeviceRuledOut && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && SpeechRecognizer.isOnDeviceRecognitionAvailable(this)
      recognizer = try {
        if (onDevice) SpeechRecognizer.createOnDeviceSpeechRecognizer(this) else SpeechRecognizer.createSpeechRecognizer(this)
      } catch (e: Exception) {
        onDevice = false
        SpeechRecognizer.createSpeechRecognizer(this)
      }
      recognizer?.setRecognitionListener(listener)
    }
    val device = Locale.getDefault()
    val language = if (device.language == "es" && device.country.isNotEmpty()) device.toLanguageTag() else "es-US"
    val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
    intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
    intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, language)
    // Longer pauses stay inside one turn, so the recognizer restarts less often.
    intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1800L)
    intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 1500L)
    intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false)
    intent.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, packageName)
    try {
      muteBeep()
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

    override fun onEndOfSpeech() {
      if (!speaking) muteBeep()
    }

    override fun onPartialResults(partialResults: Bundle?) {}

    override fun onEvent(eventType: Int, params: Bundle?) {}

    override fun onError(error: Int) {
      if (error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) {
        wantListening = false
        OrionHub.send("onSessionError", mapOf("message" to "Falta el permiso del micrófono"))
        return
      }
      if (onDevice && (error == LANGUAGE_NOT_SUPPORTED || error == LANGUAGE_UNAVAILABLE)) {
        // Spanish is not installed for on-device recognition: use the phone's default recognizer from now on.
        onDeviceRuledOut = true
        try {
          recognizer?.destroy()
        } catch (e: Exception) {
        }
        recognizer = null
        restartLater(300)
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

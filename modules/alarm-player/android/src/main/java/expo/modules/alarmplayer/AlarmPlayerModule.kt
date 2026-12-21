package expo.modules.alarmplayer

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val DEFAULT_SOUND_NAME = "alarme" // res/raw/alarme.mp3, copiado pelo plugin do expo-notifications

class NoAlarmSoundException : CodedException("Nenhum som de alarme pôde ser tocado")

// Toca o alarme no canal de ALARME do Android (USAGE_ALARM): segue o volume de alarme, não o
// de mídia, e é permitido pelo "Não perturbe" por padrão. Em loop até stop(), com wake lock
// parcial para continuar com a tela apagada.
class AlarmPlayerModule : Module() {
  private var player: MediaPlayer? = null
  private var focusRequest: AudioFocusRequest? = null

  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val audioManager: AudioManager
    get() = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager

  private val alarmAttributes: AudioAttributes = AudioAttributes.Builder()
    .setUsage(AudioAttributes.USAGE_ALARM)
    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
    .build()

  override fun definition() = ModuleDefinition {
    Name("AlarmPlayer")

    // Tenta o toque personalizado e, se falhar (arquivo apagado, formato inválido), o padrão.
    // Devolve qual tocou: "custom" ou "default". Rejeita se nenhum tocar.
    AsyncFunction("play") { customUri: String? ->
      play(customUri)
    }

    Function("stop") {
      stop()
    }

    Function("getAlarmVolume") {
      audioManager.getStreamVolume(AudioManager.STREAM_ALARM)
    }

    // Abre o controle de volume de alarme do sistema, sem mudar o valor.
    Function("showAlarmVolumeControl") {
      audioManager.adjustStreamVolume(AudioManager.STREAM_ALARM, AudioManager.ADJUST_SAME, AudioManager.FLAG_SHOW_UI)
    }

    OnDestroy {
      stop()
    }
  }

  @Synchronized
  private fun play(customUri: String?): String {
    stop()
    requestFocus()

    if (!customUri.isNullOrBlank() && start(Uri.parse(customUri))) return "custom"

    val defaultId = context.resources.getIdentifier(DEFAULT_SOUND_NAME, "raw", context.packageName)
    if (defaultId != 0 && start(Uri.parse("android.resource://${context.packageName}/$defaultId"))) return "default"

    abandonFocus()
    throw NoAlarmSoundException()
  }

  private fun start(uri: Uri): Boolean {
    val mediaPlayer = MediaPlayer()
    return try {
      mediaPlayer.setAudioAttributes(alarmAttributes)
      mediaPlayer.setDataSource(context, uri)
      mediaPlayer.isLooping = true
      mediaPlayer.setWakeMode(context, PowerManager.PARTIAL_WAKE_LOCK)
      mediaPlayer.prepare()
      mediaPlayer.start()
      player = mediaPlayer
      true
    } catch (e: Exception) {
      mediaPlayer.release()
      false
    }
  }

  @Synchronized
  private fun stop() {
    player?.let {
      try {
        if (it.isPlaying) it.stop()
      } catch (e: IllegalStateException) {
        // Já parado: só falta liberar.
      }
      it.release()
    }
    player = null
    try {
      abandonFocus()
    } catch (e: Exception) {
      // Contexto já destruído (OnDestroy): o sistema libera o foco junto com o processo.
    }
  }

  private fun requestFocus() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val request = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
        .setAudioAttributes(alarmAttributes)
        .build()
      audioManager.requestAudioFocus(request)
      focusRequest = request
    } else {
      @Suppress("DEPRECATION")
      audioManager.requestAudioFocus(null, AudioManager.STREAM_ALARM, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
    }
  }

  private fun abandonFocus() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      focusRequest?.let { audioManager.abandonAudioFocusRequest(it) }
      focusRequest = null
    } else {
      @Suppress("DEPRECATION")
      audioManager.abandonAudioFocus(null)
    }
  }
}

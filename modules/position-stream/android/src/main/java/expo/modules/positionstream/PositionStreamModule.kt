package expo.modules.positionstream

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.os.Looper
import android.os.PowerManager
import com.google.android.gms.location.FusedLocationProviderClient
import com.google.android.gms.location.LocationCallback
import com.google.android.gms.location.LocationRequest
import com.google.android.gms.location.LocationResult
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val PROFILE_PRECISE = "precise"
private const val PROFILE_STANDBY = "standby"
private const val EVENT_POSITIONS = "onPositions"

// O wake lock é renovado a cada posição. Se as posições pararem (serviço caiu, GPS sem sinal,
// JS travado), ele se solta sozinho depois desse tempo: nunca fica preso.
private const val WAKE_LOCK_TIMEOUT_MS = 2 * 60 * 1000L

class InvalidProfileException(profile: String) : CodedException("Perfil de localização inválido: $profile")
class LocationPermissionMissingException : CodedException("Sem permissão de localização")
class LocationRequestRejectedException(cause: Throwable) : CodedException("Pedido de localização recusado", cause)

// Entrega as posições direto pro JS, na hora, também com a tela bloqueada.
//
// Por que existe: o watchPositionAsync do expo-location é pausado quando o app sai da tela
// (onHostPause), e a task de segundo plano só entrega via JobScheduler, que o Android adia
// com a tela apagada (Doze). Aqui o callback não depende da tela.
//
// A permissão vem do foreground service de localização do expo-location, iniciado com o app
// aberto: enquanto ele roda, o app tem acesso "durante o uso" mesmo fora da tela.
class PositionStreamModule : Module() {
  private var client: FusedLocationProviderClient? = null
  private var callback: LocationCallback? = null
  private var currentProfile: String? = null
  private var wakeLock: PowerManager.WakeLock? = null

  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("PositionStream")

    Events(EVENT_POSITIONS)

    // precise: GPS a cada segundo, com o processador acordado (alarme ativo).
    // standby: rede/Wi-Fi, uma posição por minuto, sem wake lock (esperando um agendamento).
    Function("start") { profile: String ->
      start(profile)
    }

    Function("stop") {
      stop()
    }

    OnDestroy {
      stop()
    }
  }

  @Synchronized
  private fun start(profile: String) {
    if (profile != PROFILE_PRECISE && profile != PROFILE_STANDBY) throw InvalidProfileException(profile)
    if (!hasLocationPermission()) throw LocationPermissionMissingException()
    if (profile == currentProfile && callback != null) return

    removeUpdates()

    val request = if (profile == PROFILE_PRECISE) {
      LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, 1000L)
        .setMinUpdateIntervalMillis(1000L)
        .setMinUpdateDistanceMeters(2f)
        .build()
    } else {
      LocationRequest.Builder(Priority.PRIORITY_BALANCED_POWER_ACCURACY, 60_000L)
        .build()
    }

    val newCallback = object : LocationCallback() {
      override fun onLocationResult(result: LocationResult) {
        onLocations(result.locations)
      }
    }

    val locationClient = client ?: LocationServices.getFusedLocationProviderClient(context).also { client = it }
    try {
      locationClient.requestLocationUpdates(request, newCallback, Looper.getMainLooper())
    } catch (e: SecurityException) {
      releaseWakeLock()
      throw LocationRequestRejectedException(e)
    }

    callback = newCallback
    currentProfile = profile
    if (profile == PROFILE_PRECISE) renewWakeLock() else releaseWakeLock()
  }

  @Synchronized
  private fun stop() {
    removeUpdates()
    releaseWakeLock()
  }

  private fun removeUpdates() {
    val activeCallback = callback
    if (activeCallback != null) {
      try {
        client?.removeLocationUpdates(activeCallback)
      } catch (e: Exception) {
        // Processo encerrando: o sistema remove o pedido junto.
      }
    }
    callback = null
    currentProfile = null
  }

  private fun onLocations(locations: List<Location>) {
    if (locations.isEmpty()) return
    synchronized(this) {
      // Um callback atrasado depois de stop() não pode religar o wake lock.
      if (callback == null) return
      if (currentProfile == PROFILE_PRECISE) renewWakeLock()
    }
    val positions = locations.map { location ->
      mapOf(
        "latitude" to location.latitude,
        "longitude" to location.longitude,
        "accuracy" to (if (location.hasAccuracy()) location.accuracy.toDouble() else null),
        "timestamp" to location.time.toDouble(),
      )
    }
    sendEvent(EVENT_POSITIONS, mapOf("positions" to positions))
  }

  private fun hasLocationPermission(): Boolean {
    val fine = context.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)
    val coarse = context.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)
    return fine == PackageManager.PERMISSION_GRANTED || coarse == PackageManager.PERMISSION_GRANTED
  }

  // Sem contagem de referência: acquire de novo só reinicia o prazo, e um release solta tudo.
  private fun renewWakeLock() {
    val lock = wakeLock ?: (context.getSystemService(Context.POWER_SERVICE) as PowerManager)
      .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "NoPonto:PositionStream")
      .also {
        it.setReferenceCounted(false)
        wakeLock = it
      }
    lock.acquire(WAKE_LOCK_TIMEOUT_MS)
  }

  private fun releaseWakeLock() {
    wakeLock?.let {
      try {
        if (it.isHeld) it.release()
      } catch (e: RuntimeException) {
        // Já solto pelo prazo.
      }
    }
  }
}

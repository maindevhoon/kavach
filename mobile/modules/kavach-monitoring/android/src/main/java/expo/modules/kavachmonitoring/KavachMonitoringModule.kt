package expo.modules.kavachmonitoring

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import expo.modules.kotlin.exception.CodedException

class RouteInput : Record {
  @Field var latitude: Double = Double.NaN
  @Field var longitude: Double = Double.NaN
  @Field var points: List<List<Double>> = emptyList()
}

class KavachMonitoringModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw CodedException("Android context is unavailable")

  override fun definition() = ModuleDefinition {
    Name("KavachMonitoring")

    AsyncFunction("startMotion") {
      start("motion", null)
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("startRoute") { track: RouteInput ->
      require(track.latitude.isFinite() && track.latitude in -90.0..90.0)
      require(track.longitude.isFinite() && track.longitude in -180.0..180.0)
      require(track.points.size in 4..10_000)
      require(track.points.all { point ->
        point.size == 2 && point.all { it.isFinite() && kotlin.math.abs(it) < 100_000 }
      })
      start("route", track)
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("stop") {
      context.stopService(Intent(context, MonitoringService::class.java))
      true
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("acknowledge") {
      if (MonitoringService.snapshot.active && MonitoringService.snapshot.checkInAt != null) {
        context.startService(
          Intent(context, MonitoringService::class.java).setAction(MonitoringService.ACK)
        )
      }
      true
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("status") { MonitoringService.snapshot.toMap() }.runOnQueue(Queues.MAIN)
  }

  private fun start(mode: String, track: RouteInput?): Boolean {
    val activity = appContext.currentActivity ?: return false
    if (activity.isFinishing || activity.isDestroyed || MonitoringService.snapshot.active) return false
    if (!MonitoringService.notificationsAvailable(activity)) {
      throw CodedException("Enable Kavach notifications before starting background monitoring")
    }
    if (track != null &&
      activity.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED
    ) {
      throw CodedException("Enable precise location before starting background GPS monitoring")
    }
    val intent = Intent(activity, MonitoringService::class.java)
      .setAction(MonitoringService.START)
      .putExtra("mode", mode)
    if (track != null) {
      intent.putExtra("latitude", track.latitude)
      intent.putExtra("longitude", track.longitude)
      intent.putExtra("points", track.points.flatten().toDoubleArray())
    }
    if (Build.VERSION.SDK_INT >= 26) activity.startForegroundService(intent)
    else activity.startService(intent)
    return true
  }
}

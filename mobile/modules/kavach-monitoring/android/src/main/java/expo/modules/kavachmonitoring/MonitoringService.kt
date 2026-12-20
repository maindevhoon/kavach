package expo.modules.kavachmonitoring

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock

internal data class MonitoringSnapshot(
  val mode: String? = null,
  val state: String = "idle",
  val checkInAt: Long? = null,
  val distanceMeters: Double? = null,
  val accelerationG: Double? = null,
  val accuracyMeters: Double? = null,
  val active: Boolean = mode != null
) {
  fun toMap(): Map<String, Any?> = mapOf(
    "active" to active, "mode" to mode, "state" to state, "checkInAt" to checkInAt,
    "distanceMeters" to distanceMeters, "accelerationG" to accelerationG, "accuracyMeters" to accuracyMeters
  )
}

class MonitoringService : Service(), SensorEventListener, LocationListener {
  companion object {
    internal const val START = "kavach.monitor.START"
    internal const val ACK = "kavach.monitor.ACK"
    private const val STOP = "kavach.monitor.STOP"
    private const val SESSION_ID = 205
    private const val CHECKIN_ID = 206
    private const val MONITOR_CHANNEL = "kavach_monitoring"
    private const val CHECKIN_CHANNEL = "kavach_check_in"
    private const val SESSION_MS = 4 * 60 * 60 * 1000L

    @Volatile internal var snapshot = MonitoringSnapshot()
      private set

    internal fun notificationsAvailable(context: Context): Boolean {
      val manager = context.getSystemService(NotificationManager::class.java) ?: return false
      return manager.areNotificationsEnabled() &&
        (Build.VERSION.SDK_INT < 33 ||
          context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) &&
        (Build.VERSION.SDK_INT < 26 ||
          listOf(MONITOR_CHANNEL, CHECKIN_CHANNEL).none {
            manager.getNotificationChannel(it)?.importance == NotificationManager.IMPORTANCE_NONE
          })
    }
  }

  private val handler = Handler(Looper.getMainLooper())
  private val notifications by lazy { requireNotNull(getSystemService(NotificationManager::class.java)) }
  private val sensors by lazy { requireNotNull(getSystemService(SensorManager::class.java)) }
  private val locations by lazy { requireNotNull(getSystemService(LocationManager::class.java)) }
  private var wakeLock: PowerManager.WakeLock? = null
  private var route: RouteDetector? = null
  private val motion = MotionDetector()
  private var endAt = 0L
  private var signalAt = 0L
  private var checkInEnds = 0L
  private var quietUntil = 0L
  private var spin = 0.0
  private var spinAt = -1L
  private var finalState = "idle"
  private var shuttingDown = false
  private val watchdog = object : Runnable {
    override fun run() {
      val current = snapshot
      if (!current.active || shuttingDown) return
      val now = SystemClock.elapsedRealtime()
      if (now >= endAt) { finish("ended"); return }
      if (!notificationsAvailable(this@MonitoringService)) { finish("error"); return }
      if (current.mode == "route" &&
        checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED
      ) { finish("error"); return }
      if (current.state == "check-in" && now >= checkInEnds) {
        report(current.copy(state = "expired"))
        notifications.notify(CHECKIN_ID, checkInNotification(expired = true))
      }
      val signalTimeout = if (current.mode == "route") 15_000 else 4_000
      if (current.checkInAt == null && now - signalAt > signalTimeout) {
        if (current.mode == "route") {
          route?.reset()
          report(current.copy(state = "weak-gps", distanceMeters = null, accuracyMeters = null))
        } else {
          motion.reset()
          report(current.copy(state = "starting", accelerationG = null))
        }
      }
      handler.postDelayed(this, 1_000)
    }
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      START -> if (!snapshot.active) begin(intent)
      ACK -> if (snapshot.active) acknowledge() else stopSelf(startId)
      STOP -> finish("idle")
      else -> stopSelf(startId)
    }
    return START_NOT_STICKY
  }

  private fun begin(intent: Intent) {
    val mode = intent.getStringExtra("mode") ?: run { finish("error"); return }
    checkInEnds = 0
    quietUntil = 0
    motion.reset()
    spinAt = -1
    try {
      createChannels()
      val notification = sessionNotification(mode, "starting")
      if (Build.VERSION.SDK_INT >= 29) {
        val type = if (mode == "route") ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION
          else if (Build.VERSION.SDK_INT >= 34) ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
          else ServiceInfo.FOREGROUND_SERVICE_TYPE_NONE
        startForeground(SESSION_ID, notification, type)
      } else {
        startForeground(SESSION_ID, notification)
      }
      if (!notificationsAvailable(this)) { finish("error"); return }
      val start = SystemClock.elapsedRealtime()
      endAt = start + SESSION_MS
      signalAt = start
      wakeLock = requireNotNull(getSystemService(PowerManager::class.java))
        .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Kavach:Monitoring").apply {
          setReferenceCounted(false)
          acquire(SESSION_MS + 5_000)
        }
      if (mode == "route") {
        val latitude = intent.getDoubleExtra("latitude", Double.NaN)
        val longitude = intent.getDoubleExtra("longitude", Double.NaN)
        val points = requireNotNull(intent.getDoubleArrayExtra("points"))
        route = RouteDetector(latitude, longitude, points)
        locations.requestLocationUpdates(LocationManager.GPS_PROVIDER, 2_500L, 0f, this)
      } else {
        val accelerometer = requireNotNull(sensors.getDefaultSensor(Sensor.TYPE_ACCELEROMETER))
        check(sensors.registerListener(this, accelerometer, 40_000))
        sensors.getDefaultSensor(Sensor.TYPE_GYROSCOPE)?.let { sensors.registerListener(this, it, 40_000) }
      }
      snapshot = MonitoringSnapshot(mode = mode, state = "starting")
      handler.postDelayed(watchdog, 1_000)
    } catch (_: RuntimeException) {
      finish("error")
    }
  }

  private fun report(next: MonitoringSnapshot) {
    val previous = snapshot
    snapshot = next
    if (previous.state != next.state) notifications.notify(SESSION_ID, sessionNotification())
  }

  private fun prompt() {
    checkInEnds = SystemClock.elapsedRealtime() + 30_000
    report(snapshot.copy(state = "check-in", checkInAt = System.currentTimeMillis()))
    notifications.notify(CHECKIN_ID, checkInNotification())
  }

  private fun acknowledge() {
    if (snapshot.checkInAt == null) return
    quietUntil = SystemClock.elapsedRealtime() + 300_000
    signalAt = SystemClock.elapsedRealtime()
    route?.reset()
    motion.reset()
    notifications.cancel(CHECKIN_ID)
    report(snapshot.copy(state = "starting", checkInAt = null))
  }

  override fun onSensorChanged(event: SensorEvent) {
    if (shuttingDown || snapshot.mode != "motion" || snapshot.checkInAt != null) return
    val at = event.timestamp / 1_000_000
    val vector = Vector(event.values[0].toDouble(), event.values[1].toDouble(), event.values[2].toDouble())
    if (event.sensor.type == Sensor.TYPE_GYROSCOPE) {
      spin = vector.length
      spinAt = at
      return
    }
    val g = SensorManager.GRAVITY_EARTH
    val acceleration = Vector(vector.x / g, vector.y / g, vector.z / g)
    signalAt = SystemClock.elapsedRealtime()
    report(snapshot.copy(state = "monitoring", accelerationG = acceleration.length))
    if (motion.read(acceleration, spin.takeIf { kotlin.math.abs(at - spinAt) <= 250 }, at) &&
      signalAt >= quietUntil
    ) prompt()
  }

  override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit

  override fun onLocationChanged(location: Location) {
    val detector = route ?: return
    if (shuttingDown || snapshot.checkInAt != null) return
    val fix = RouteFix(location.latitude, location.longitude,
      if (location.hasAccuracy()) location.accuracy.toDouble() else Double.NaN,
      location.elapsedRealtimeNanos / 1_000_000)
    signalAt = SystemClock.elapsedRealtime()
    val result = detector.read(fix, signalAt, signalAt < quietUntil)
    report(snapshot.copy(state = result.state, distanceMeters = result.meters,
      accuracyMeters = fix.accuracy.takeIf { it.isFinite() }))
    if (result.checkIn) prompt()
  }

  override fun onProviderDisabled(provider: String) {
    route?.reset()
    if (snapshot.active && snapshot.checkInAt == null) {
      report(snapshot.copy(state = "weak-gps", distanceMeters = null, accuracyMeters = null))
    }
  }

  override fun onProviderEnabled(provider: String) = Unit

  @Suppress("DEPRECATION")
  override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) = Unit

  private fun createChannels() {
    if (Build.VERSION.SDK_INT < 26) return
    notifications.createNotificationChannel(
      NotificationChannel(MONITOR_CHANNEL, "Background monitoring", NotificationManager.IMPORTANCE_LOW)
    )
    notifications.createNotificationChannel(
      NotificationChannel(CHECKIN_CHANNEL, "Safety check-ins", NotificationManager.IMPORTANCE_HIGH).apply {
        enableVibration(true)
      }
    )
  }

  @Suppress("DEPRECATION")
  private fun builder(channel: String): Notification.Builder {
    val result = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, channel)
      else Notification.Builder(this)
    val launch = packageManager.getLaunchIntentForPackage(packageName)
    if (launch != null) {
      result.setContentIntent(PendingIntent.getActivity(this, 0, launch,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
    }
    return result.setSmallIcon(R.drawable.kavach_monitoring_icon).setShowWhen(false)
      .setVisibility(Notification.VISIBILITY_PRIVATE)
  }

  @Suppress("DEPRECATION")
  private fun sessionNotification(
    mode: String? = snapshot.mode,
    state: String = snapshot.state
  ): Notification {
    val label = if (mode == "route") "GPS" else "Motion"
    val message = when (state) {
      "starting" -> "Waiting for sensor readings"
      "weak-gps" -> "Waiting for an accurate GPS fix"
      "off-route" -> "Outside the saved route"
      "check-in", "expired" -> "Open Kavach to review your check-in"
      else -> "Readings stay on this phone"
    }
    return builder(MONITOR_CHANNEL).setContentTitle("Kavach · $label monitoring")
      .setContentText(message).setOnlyAlertOnce(true).setOngoing(true)
      .addAction(0, "Stop", action(STOP, 1)).build()
  }

  @Suppress("DEPRECATION")
  private fun checkInNotification(expired: Boolean = false): Notification {
    val reason = if (snapshot.mode == "route") "Sustained detour" else "Possible fall pattern"
    return builder(CHECKIN_CHANNEL).setContentTitle(if (expired) "Check-in expired" else "Are you okay?")
      .setContentText(if (expired) "No message was sent" else "$reason · Local check-in only")
      .setPriority(Notification.PRIORITY_HIGH).setDefaults(Notification.DEFAULT_ALL)
      .setOnlyAlertOnce(true).setOngoing(true)
      .addAction(0, "I'm safe", action(ACK, 2)).addAction(0, "Stop", action(STOP, 1)).build()
  }

  private fun action(name: String, id: Int): PendingIntent =
    PendingIntent.getService(this, id, Intent(this, MonitoringService::class.java).setAction(name),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

  private fun finish(state: String) {
    finalState = state
    shuttingDown = true
    stopSelf()
  }

  override fun onDestroy() {
    handler.removeCallbacksAndMessages(null)
    getSystemService(SensorManager::class.java)?.unregisterListener(this)
    getSystemService(LocationManager::class.java)?.removeUpdates(this)
    route = null
    wakeLock?.let { if (it.isHeld) it.release() }
    getSystemService(NotificationManager::class.java)?.cancel(CHECKIN_ID)
    stopForeground(STOP_FOREGROUND_REMOVE)
    snapshot = MonitoringSnapshot(state = finalState)
    super.onDestroy()
  }
}

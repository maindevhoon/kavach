package expo.modules.kavachmonitoring

import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.sqrt

internal data class Vector(val x: Double, val y: Double, val z: Double) {
  val length get() = sqrt(x * x + y * y + z * z)
  fun dot(other: Vector) = x * other.x + y * other.y + z * other.z
}

internal class MotionDetector {
  private var lastAt = -1L
  private var baseline: Vector? = null
  private var baselineAt = 0L
  private var impactAt = 0L
  private var stillSince = 0L

  fun reset() {
    lastAt = -1
    baseline = null
    impactAt = 0
    stillSince = 0
  }

  fun read(acceleration: Vector, spin: Double?, at: Long): Boolean {
    val magnitude = acceleration.length
    if (!magnitude.isFinite() || at <= lastAt) {
      reset()
      return false
    }
    if (lastAt >= 0 && at - lastAt > 300) reset()
    lastAt = at
    val base = baseline
    if (impactAt == 0L) {
      if (magnitude >= 2.5 && base != null && at - baselineAt < 1_200) {
        impactAt = at
      } else if (abs(magnitude - 1) < 0.12 && (spin ?: 0.0) < 0.4) {
        baseline = acceleration
        baselineAt = at
      }
      return false
    }
    if (at - impactAt < 450) return false
    val angleCosine = if (base == null || magnitude == 0.0) 1.0 else {
      acceleration.dot(base) / (magnitude * base.length)
    }
    if (abs(magnitude - 1) > 0.12 || angleCosine >= sqrt(0.5) || (spin ?: 0.0) > 0.35) {
      if (stillSince != 0L || at - impactAt >= 2_000) reset()
      return false
    }
    if (stillSince == 0L) stillSince = at
    if (at - stillSince < 10_000) return false
    reset()
    return true
  }
}

internal data class RouteFix(
  val latitude: Double,
  val longitude: Double,
  val accuracy: Double,
  val at: Long
)

internal class RouteDetector(
  private val latitude: Double,
  private val longitude: Double,
  private val points: DoubleArray
) {
  data class Result(val state: String, val meters: Double? = null, val checkIn: Boolean = false)
  private var lastAt = -1L
  private var offRouteSince: Long? = null

  fun reset() {
    lastAt = -1
    offRouteSince = null
  }

  fun read(fix: RouteFix, now: Long, suppress: Boolean): Result {
    if (fix.at <= lastAt || now - fix.at !in 0..15_000 ||
      !fix.latitude.isFinite() || !fix.longitude.isFinite() || fix.accuracy !in 0.0..50.0
    ) {
      offRouteSince = null
      return Result("weak-gps")
    }
    if (fix.at - lastAt > 15_000) offRouteSince = null
    lastAt = fix.at
    val x = (fix.longitude - longitude) * 11_132 * cos(Math.toRadians(latitude))
    val y = (latitude - fix.latitude) * 11_132
    var min = Double.POSITIVE_INFINITY
    for (index in 0 until points.size - 2 step 2) {
      val fromX = points[index]
      val fromY = points[index + 1]
      val dx = points[index + 2] - fromX
      val dy = points[index + 3] - fromY
      val lengthSquared = dx * dx + dy * dy
      val fraction = if (lengthSquared == 0.0) 0.0 else {
        ((dx * (x - fromX) + dy * (y - fromY)) / lengthSquared).coerceIn(0.0, 1.0)
      }
      min = minOf(min, hypot(x - fromX - fraction * dx, y - fromY - fraction * dy))
    }
    val meters = 10 * min
    if (meters <= 150 + fix.accuracy) {
      offRouteSince = null
      return Result("monitoring", meters)
    }
    val since = offRouteSince ?: fix.at.also { offRouteSince = it }
    return Result("off-route", meters, !suppress && fix.at - since >= 60_000)
  }
}

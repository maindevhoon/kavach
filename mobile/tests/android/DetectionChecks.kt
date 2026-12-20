package expo.modules.kavachmonitoring

// Run as a JVM program with Detection.kt, without touching phone hardware.
fun main() {
  fun events(peak: Double, tilt: Boolean, spin: Double?, gap: Boolean): Int {
    val detector = MotionDetector()
    var triggers = 0
    for (at in 40L..15_000L step 40) {
      if (gap && at in 5000..5800) continue
      val sample = when {
        at == 1000L -> Vector(0.0,0.0,peak)
        at > 1000L && tilt -> Vector(1.0,0.0,0.0)
        else -> Vector(0.0,0.0,1.0)
      }
      if (detector.read(sample, if (at > 1000) spin else 0.0, at)) {
        check(at >= 11450)
        triggers++
      }
    }
    return triggers
  }
  check(events(3.0,true,0.0,false) == 1)
  check(events(3.0,true,null,false) == 1)
  check(events(3.0,true,0.7,false) == 0)
  check(events(3.0,false,0.0,false) == 0)
  check(events(3.0,true,0.0,true) == 0)
  check(events(1.5,true,0.0,false) == 0)

  val route = RouteDetector(12.0,77.0,doubleArrayOf(0.0,0.0,0.0,-30.0))
  fun sample(at: Long,lon: Double=77.004,accuracy: Double=5.0,quiet: Boolean=false) =
    route.read(RouteFix(12.001,lon,accuracy,at),at,quiet)
  check(sample(0,77.0).state=="monitoring")
  check(sample(1000,77.0015,30.0).state=="monitoring")
  for (time in 5000L..60000L step 5000) check(!sample(time).checkIn)
  check(sample(65000).checkIn)
  check(!sample(70000,quiet=true).checkIn)
  check(!sample(90000).checkIn)
  check(sample(95000,accuracy=60.0).state=="weak-gps")
  check(!sample(100000).checkIn)
  check(sample(100000).state=="weak-gps")
  check(route.read(RouteFix(12.0,77.004,1.0,105000),125000,false).state=="weak-gps")
  println("Motion and route checks passed")
}

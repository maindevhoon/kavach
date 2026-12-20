import { distance, Point } from "./route";
import { Sample } from "./motion";

export type GPS = {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  at: number;
};
export type Track = { origin: GPS; points: Point[] };
export const magnitude = ({ x, y, z }: Omit<Sample, "at">) =>
  Math.hypot(x, y, z);
export function project(p: GPS, origin: GPS): Point {
  // Local tangent plane for short commutes, in the route engine's 10 m units.
  return [
    (p.longitude - origin.longitude) *
      11132 *
      Math.cos((origin.latitude * Math.PI) / 180),
    (origin.latitude - p.latitude) * 11132,
  ];
}
export function reliable(p: GPS, now: number) {
  return (
    Number.isFinite(p.latitude) &&
    Number.isFinite(p.longitude) &&
    Math.abs(p.latitude) <= 90 &&
    Math.abs(p.longitude) <= 180 &&
    p.accuracy != null &&
    p.accuracy >= 0 &&
    p.accuracy <= 50 &&
    p.at <= now &&
    now - p.at <= 15000
  );
}
export function append(track: Track | null, p: GPS): Track {
  if (!track) return { origin: p, points: [[0, 0]] };
  const point = project(p, track.origin);
  const [x, y] = track.points[track.points.length - 1];
  if (Math.hypot(point[0] - x, point[1] - y) < 1) return track;
  return { ...track, points: [...track.points, point] };
}
export function usable(t: Track | null) {
  return (
    !!t &&
    t.points.length >= 4 &&
    t.points.some(([x, y]) => Math.hypot(x, y) >= 10)
  );
}
export function corridor(t: Track) {
  let last = -Infinity,
    since: number | undefined;
  return (p: GPS, now: number) => {
    if (!reliable(p, now) || p.at <= last) {
      since = undefined;
      return { status: "Weak GPS", meters: null };
    }
    if (p.at - last > 15000) since = undefined;
    last = p.at;
    const meters = distance(project(p, t.origin), t.points);
    if (meters <= 150 + (p.accuracy ?? 0)) {
      since = undefined;
      return { meters, status: "On route" };
    }
    since ??= p.at;
    return { meters, status: p.at - since >= 60000 ? "Check in" : "Off route" };
  };
}

// Experimental heuristic. Require a recent gravity baseline, allow a short
// settling period, then require continuous samples in the new orientation.
export function liveMotion() {
  let last = -Infinity,
    base: Sample | undefined,
    impact: Sample | undefined,
    still: number | undefined;
  return (s: Sample, spin?: number) => {
    const g = magnitude(s);
    if (s.at <= last || s.at - last > 300 || !Number.isFinite(g)) {
      base = impact = still = undefined;
      if (s.at <= last || !Number.isFinite(g)) return "Signal interrupted";
    }
    last = s.at;
    if (!impact) {
      if (g >= 2.5 && base && s.at - base.at < 1200) impact = s;
      else if (Math.abs(g - 1) < 0.12 && (spin ?? 0) < 0.4) base = s;
      return impact ? "Impact detected" : "Monitoring motion";
    }
    if (s.at - impact.at < 450) return "Checking movement";
    const b = base!;
    const tilt = (s.x * b.x + s.y * b.y + s.z * b.z) / (g * magnitude(b));
    if (Math.abs(g - 1) > 0.12 || tilt >= Math.SQRT1_2 || (spin ?? 0) > 0.35) {
      if (!still && s.at - impact.at < 2000) return "Checking movement";
      base = impact = still = undefined;
      return "Movement resumed";
    }
    still ??= s.at;
    if (s.at - still >= 10000) {
      base = impact = still = undefined;
      return "Check in";
    }
    return "Checking stillness";
  };
}

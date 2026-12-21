// Local synthetic coordinates in 10 metre units. No device permissions required.
export const ROUTE_STEP_MS = 850;
export type Point = [number, number];
export const route: Point[] = [
  [76, 210],
  [106, 180],
  [150, 180],
  [182, 148],
  [182, 116],
  [206, 92],
  [264, 92],
  [296, 60],
];
export const alternate: Point[] = [
  route[2],
  [178, 208],
  [240, 208],
  [264, 184],
  route[6],
];
export const deviation: Point[] = [
  route[2],
  [178, 208],
  [240, 208],
  [269, 237],
  [334, 237],
];
export const scenarios = [
  "Usual",
  "Traffic",
  "Detour",
  "Unknown",
  "Weak GPS",
] as const;
export type Scenario = (typeof scenarios)[number];
export type Fix = { at: number; point: Point; accuracy: number };
export function distance([x, y]: Point, path: Point[]) {
  return (
    10 *
    Math.min(
      ...path.slice(1).map(([u, v], i) => {
        const [a, b] = path[i],
          dx = u - a,
          dy = v - b;
        const t = Math.max(
          0,
          Math.min(1, ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy)),
        );
        return Math.hypot(x - a - t * dx, y - b - t * dy);
      }),
    )
  );
}
export function replay(s: Scenario) {
  const path =
    s === "Usual"
      ? route
      : s === "Traffic"
        ? [...route.slice(0, 2), ...alternate, ...route.slice(7)]
        : [...route.slice(0, 2), ...deviation];
  const fixes: Fix[] = [];
  for (let i = 1; i < path.length; i++) {
    const [x, y] = path[i - 1],
      [u, v] = path[i];
    const n = Math.ceil(Math.hypot(u - x, v - y) / (s === "Traffic" ? 34 : 19));
    for (let j = i === 1 ? 0 : 1; j <= n; j++)
      fixes.push({
        point: [x + ((u - x) * j) / n, y + ((v - y) * j) / n],
        at: fixes.length * 10,
        accuracy: s === "Weak GPS" && i >= 3 ? 90 : 8,
      });
  }
  return fixes;
}
export function detector() {
  let last = -Infinity,
    since: number | undefined,
    quietUntil = 0;
  return {
    safe(at: number) {
      quietUntil = at + 300;
      since = undefined;
    },
    read(f: Fix, scenario: Scenario, now = f.at) {
      const gap = f.at - last;
      if (gap <= 0 || now - f.at > 15 || f.at > now) {
        since = undefined;
        return "Weak GPS";
      }
      last = f.at;
      if (gap > 15 || f.accuracy > 50) since = undefined;
      if (f.accuracy > 50) return "Weak GPS";
      if (distance(f.point, route) <= 150) {
        since = undefined;
        quietUntil = 0;
        return "On route";
      }
      if (f.at < quietUntil) return "Checked in";
      since ??= f.at;
      const traffic =
        scenario === "Traffic" && distance(f.point, alternate) < 100;
      if (f.at - since >= (traffic ? 90 : 60)) return "Check in";
      return traffic
        ? "Traffic diversion"
        : scenario === "Unknown"
          ? "Traffic unknown"
          : "Off route";
    },
  };
}

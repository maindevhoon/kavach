export const motions = [
  "Possible fall",
  "Walking",
  "Sitting down",
  "Quick recovery",
] as const;
export type Motion = (typeof motions)[number];
export type Sample = { x: number; y: number; z: number; at: number };
export function motionReplay(kind: Motion): Sample[] {
  return Array.from({ length: 141 }, (_, i) => {
    const at = i * 100;
    const impact = kind === "Possible fall" || kind === "Quick recovery";
    if (i === 20 && impact) return { at, x: 0, y: 0, z: 3.2 };
    if (i > 20 && impact)
      return {
        at,
        x: kind === "Quick recovery" ? 1 + Math.sin(i) * 0.35 : 1,
        y: 0,
        z: 0,
      };
    return {
      at,
      x: 0,
      y: 0,
      z:
        kind === "Walking"
          ? 1 + 0.22 * Math.sin(i)
          : kind === "Sitting down" && i === 20
            ? 1.55
            : 1,
    };
  });
}
export function motionDetector() {
  let before: Sample | undefined,
    impact: Sample | undefined,
    still: number | undefined;
  return (s: Sample) => {
    const g = Math.hypot(s.x, s.y, s.z);
    if (!impact) {
      if (g > 2.5 && before) impact = before;
      else if (Math.abs(g - 1) < 0.15) before = s;
      return "Monitoring motion";
    }
    const cos =
      (s.x * impact.x + s.y * impact.y + s.z * impact.z) /
      (g * Math.hypot(impact.x, impact.y, impact.z));
    if (Math.abs(g - 1) > 0.12 || cos >= Math.SQRT1_2) {
      impact = undefined;
      still = undefined;
      return "Movement resumed";
    }
    still ??= s.at;
    if (s.at - still >= 10000) {
      impact = undefined;
      still = undefined;
      return "Check in";
    }
    return "Checking stillness";
  };
}

export const MOTION_STEP_MS = 90;

// Only the graph and elapsed-time labels subscribe to individual samples.
export function createMotionClock() {
  let index = 0;
  const listeners = new Set<() => void>();
  return {
    read: () => index,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    seek(next: number) {
      if (next === index) return;
      index = next;
      listeners.forEach((notify) => notify());
    },
  };
}

export type MotionClock = ReturnType<typeof createMotionClock>;

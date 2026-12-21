import { memo, useLayoutEffect, useMemo, useRef } from "react";
import { MOTION_STEP_MS, type MotionClock } from "./motion";

export const MotionGraph = memo(function MotionGraph({
  heights,
  clock,
  running,
}: {
  heights: number[];
  clock: MotionClock;
  running: boolean;
}) {
  const cursor = useRef<SVGCircleElement>(null);
  const trace = useRef<SVGPolylineElement>(null);
  const points = useMemo(
    () => heights.map((y, i) => i * 2 + "," + y).join(" "),
    [heights],
  );

  useLayoutEffect(() => {
    const last = heights.length - 1;
    const timing = { duration: last * MOTION_STEP_MS, fill: "both" } as const;
    // Interpolate the cursor along the original samples. Reveal the already
    // drawn line instead of rebuilding an SVG polyline on every tick.
    const dot = cursor.current!.animate(
      heights.map((y, i) => ({
        transform: `translate(${i * 2}px, ${y}px)`,
      })),
      timing,
    );
    const line = trace.current!.animate(
      [{ clipPath: "inset(0 286px 0 0)" }, { clipPath: "inset(0 6px 0 0)" }],
      timing,
    );
    const sync = () => {
      const time = clock.read() * MOTION_STEP_MS;
      dot.currentTime = line.currentTime = time;
    };
    sync();
    if (!running) {
      dot.pause();
      line.pause();
    }
    const unsubscribe = clock.subscribe(() => {
      // Reconcile after a throttled tab or replay reset.
      if (
        !running ||
        Math.abs(Number(dot.currentTime) - clock.read() * MOTION_STEP_MS) >
          MOTION_STEP_MS
      )
        sync();
    });
    return () => {
      unsubscribe();
      dot.cancel();
      line.cancel();
    };
  }, [clock, heights, running]);

  return (
    <svg width="90%" height="150" viewBox="-6 0 292 72">
      <polyline points={points} fill="none" stroke="#62588e" strokeWidth={2} />
      <polyline
        ref={trace}
        points={points}
        fill="none"
        stroke="#78ebca"
        strokeWidth={3}
      />
      <circle ref={cursor} data-testid="motion-cursor" r={4} fill="white" />
    </svg>
  );
});

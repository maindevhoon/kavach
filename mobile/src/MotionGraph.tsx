import { useMemo, useSyncExternalStore } from "react";
import Svg, { Circle, Polyline } from "react-native-svg";
import type { MotionClock } from "./motion";

export function MotionGraph({
  heights,
  clock,
}: {
  heights: number[];
  clock: MotionClock;
  running: boolean;
}) {
  const index = useSyncExternalStore(clock.subscribe, clock.read);
  const points = useMemo(
    () => heights.map((y, i) => i * 2 + "," + y),
    [heights],
  );
  const waveform = useMemo(() => points.join(" "), [points]);
  return (
    <Svg width="90%" height="48%" viewBox="-6 0 292 72">
      <Polyline
        points={waveform}
        fill="none"
        stroke="#62588e"
        strokeWidth={2}
      />
      <Polyline
        points={points.slice(0, index + 1).join(" ")}
        fill="none"
        stroke="#78ebca"
        strokeWidth={3}
      />
      <Circle cx={index * 2} cy={heights[index]} r={4} fill="white" />
    </Svg>
  );
}

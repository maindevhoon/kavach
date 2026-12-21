// Both visual tracks and the sample readouts use this same monotonic clock.
// A paused offset includes the fraction between samples.
export type Playback = {
  offset: number;
  started: number | null;
  duration: number;
};

export function elapsed(track: Playback) {
  const delta = track.started === null ? 0 : performance.now() - track.started;
  return Math.min(track.duration, track.offset + delta);
}

export function animateTrack(
  element: Element,
  frames: Keyframe[],
  track: Playback,
) {
  const animation = element.animate(frames, {
    duration: track.duration,
    fill: "both",
  });
  if (track.started === null) animation.pause();
  animation.currentTime = elapsed(track);
  return () => animation.cancel();
}

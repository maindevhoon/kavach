import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { animateTrack, elapsed, type Playback } from "./playback";
import { City } from "../City";
import { motionDetector, motionReplay } from "../motion";
import {
  detector,
  distance,
  replay,
  route,
  type Point,
  type Scenario,
} from "../route";

const motionStepMs = 40;
const demos = [
  {
    title: "Route detour",
    name: "SafeRoute",
    detail:
      "Compare a regular trip, a traffic diversion and an unexpected detour. The map shows how far each sample is from the saved path.",
  },
  {
    title: "Possible fall",
    name: "Sahara",
    detail:
      "The replay starts at normal acceleration. Watch for the impact spike and the stillness that triggers a check-in.",
  },
  {
    title: "I’m safe",
    name: "Check-in",
    detail:
      "Start a 30-second check-in. Tap I’m safe to acknowledge it and cancel the pending test alert.",
  },
  {
    title: "Missed check-in",
    name: "Check-in",
    detail:
      "Let a check-in expire or skip ahead to the deadline. The replay records a test alert and shows the final state.",
  },
] as const;

type Reading = {
  status: string;
  at: number;
  point?: Point;
  magnitude?: number;
};
type Radius = 1 | 2 | 5;
type State =
  "ready" | "playing" | "paused" | "pending" | "safe" | "expired" | "complete";

export function Demos() {
  const [selected, select] = useState(0);
  return (
    <>
      <div className="demo-selector" aria-label="Choose a replay">
        {demos.map((demo, index) => (
          <button
            key={demo.title}
            type="button"
            aria-pressed={selected === index}
            onClick={() => select(index)}
          >
            <span className="meta">{demo.name}</span>
            <span>{demo.title}</span>
          </button>
        ))}
      </div>
      <Replay key={selected} selected={selected} />
    </>
  );
}

const MotionBars = memo(function MotionBars({
  readings,
  track,
}: {
  readings: Reading[];
  track: Playback;
}) {
  const reveal = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    // Keep the future samples visible beyond the check-in point.
    const end = track.duration / motionStepMs / (readings.length - 1);
    return animateTrack(
      reveal.current!,
      [
        { clipPath: "inset(0 100% 0 0)" },
        { clipPath: `inset(0 ${(1 - end) * 100}% 0 0)` },
      ],
      track,
    );
  }, [readings, track]);
  // Preserve narrow peaks (the impact falls between every third sample).
  const bars = useMemo(() => {
    const result = [];
    for (let i = 0; i < readings.length; i += 3) {
      const peak = Math.max(
        ...readings.slice(i, i + 3).map((item) => item.magnitude ?? 1),
      );
      result.push(<span key={i} style={{ height: peak * 24 + "%" }} />);
    }
    return result;
  }, [readings]);
  return (
    <div className="motion-bars" aria-hidden="true">
      <div>{bars}</div>
      <div className="recorded" ref={reveal}>
        {bars}
      </div>
    </div>
  );
});

function Replay({ selected }: { selected: number }) {
  const [scenario, setScenario] = useState<Scenario>("Detour");
  const [radius, setRadius] = useState<Radius>(2);
  const [position, setPosition] = useState(0);
  const [state, setState] = useState<State>("ready");
  const [deadline, setDeadline] = useState(0);
  const [seconds, setSeconds] = useState(30);
  const isMotion = selected === 1;
  const isRoute = selected === 0;
  const hasReadings = isRoute || isMotion;
  const readings = useMemo<Reading[]>(() => {
    if (isMotion) {
      const read = motionDetector();
      return motionReplay("Possible fall").map((sample) => ({
        status: read(sample),
        at: sample.at / 1000,
        magnitude: Math.hypot(sample.x, sample.y, sample.z),
      }));
    }
    const engine = detector();
    return replay(scenario).map((fix) => ({
      status: engine.read(fix, scenario),
      at: fix.at,
      point: fix.point,
    }));
  }, [isMotion, scenario]);

  const stepMs = isMotion ? motionStepMs : 185;
  const checkIn = readings.findIndex((item) => item.status === "Check in");
  const last = checkIn < 0 ? readings.length - 1 : checkIn;
  const path = useMemo(
    () =>
      readings
        .slice(0, last + 1)
        .flatMap((item) => (item.point ? [item.point] : [])),
    [last, readings],
  );
  const duration = last * stepMs;
  const [timing, setTiming] = useState<{
    offset: number;
    started: number | null;
  }>({ offset: 0, started: null });
  const track = useMemo(() => ({ ...timing, duration }), [timing, duration]);
  function play() {
    setTiming({ offset: track.offset, started: performance.now() });
    setState("playing");
  }
  function pause() {
    const offset = elapsed(track);
    setTiming({ offset, started: null });
    setPosition(Math.floor(offset / stepMs));
    setState("paused");
  }
  function reset() {
    setTiming({ offset: 0, started: null });
    setPosition(0);
    setSeconds(30);
    setState("ready");
  }
  function beginCheckIn() {
    setSeconds(30);
    setDeadline(Date.now() + 30_000);
    setState("pending");
  }

  useEffect(() => {
    if (state !== "playing") return;
    let timeout: ReturnType<typeof setTimeout>;
    function update() {
      const time = elapsed(track);
      const index = Math.floor(time / stepMs);
      setPosition(index);
      if (index >= last) {
        if (checkIn >= 0) beginCheckIn();
        else setState("complete");
        return;
      }
      timeout = setTimeout(update, Math.ceil((index + 1) * stepMs - time));
    }
    timeout = setTimeout(update, 0);
    return () => clearTimeout(timeout);
  }, [checkIn, last, state, stepMs, track]);

  useEffect(() => {
    if (state !== "pending") return;
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSeconds(remaining);
      if (remaining === 0) setState("expired");
    }, 150);
    return () => clearInterval(timer);
  }, [deadline, state]);

  const reading = readings[position];
  const point = reading.point ?? route[0];
  const traffic =
    scenario === "Traffic" && point[1] > route[4][1]
      ? distance(point, route.slice(3, 6)) / 1000
      : null;
  const outcome =
    state === "safe"
      ? "Check-in acknowledged. Alert cancelled."
      : state === "expired"
        ? "Response window closed. Test alert recorded."
        : state === "complete"
          ? "Replay finished without a check-in."
          : "";

  return (
    <article
      className="demo-workspace"
      aria-label={demos[selected].title + " replay"}
    >
      <div className="demo-media">
        {isRoute && (
          <div className="demo-map">
            <City
              point={path[0]}
              track={track}
              path={path}
              zoom={1}
              appearance="ghar"
              radius={radius}
              congestion={traffic !== null && traffic <= radius}
            />
            <dl className="map-readout">
              <div>
                <dt>From saved route</dt>
                <dd>{Math.round(distance(point, route))} m</dd>
              </div>
              <div>
                <dt>Trip elapsed</dt>
                <dd>{reading.at}s</dd>
              </div>
              <div>
                <dt>GPS replay</dt>
                <dd>{reading.status}</dd>
              </div>
            </dl>
          </div>
        )}
        {isMotion && (
          <div
            className="motion-field"
            role="img"
            aria-label="Acceleration chart for the possible fall replay"
          >
            <div className="motion-value">
              <strong>{reading.magnitude?.toFixed(2)}</strong>
              <span className="meta"> g</span>
            </div>
            <MotionBars readings={readings} track={track} />
            <p className="meta">
              Acceleration · {reading.at.toFixed(1)} seconds
            </p>
          </div>
        )}
        {!hasReadings && (
          <div className="demo-check-visual">
            <p className="meta">
              {state === "safe"
                ? "Time left at acknowledgement"
                : "Response window"}
            </p>
            <strong>
              0:{String(state === "expired" ? 0 : seconds).padStart(2, "0")}
            </strong>
            <div className="countdown-track" aria-hidden="true">
              <span
                style={{
                  width: (state === "expired" ? 0 : (seconds / 30) * 100) + "%",
                }}
              />
            </div>
          </div>
        )}
      </div>
      <div className="demo-controls">
        <p className="meta">{demos[selected].name} replay</p>
        <h3>{demos[selected].title}</h3>
        <p>{demos[selected].detail}</p>
        {isRoute && (
          <>
            <label className="scenario">
              Route scenario
              <select
                value={scenario}
                onChange={(event) => {
                  reset();
                  setScenario(event.target.value as Scenario);
                }}
              >
                <option value="Detour">Unexpected detour</option>
                <option value="Traffic">Traffic diversion</option>
                <option value="Usual">Usual route</option>
              </select>
            </label>
            <div className="radius">
              <span>Traffic alert radius</span>
              <div aria-label="Traffic alert radius">
                {([1, 2, 5] as const).map((km) => (
                  <button
                    key={km}
                    type="button"
                    aria-pressed={radius === km}
                    onClick={() => setRadius(km)}
                  >
                    {km} km
                  </button>
                ))}
              </div>
            </div>
            {traffic !== null && (
              <p className="demo-status">
                {traffic <= radius
                  ? `Congestion within ${radius} km`
                  : `Congestion outside the ${radius} km radius`}
              </p>
            )}
          </>
        )}
        {state === "playing" && <p className="demo-status">{reading.status}</p>}
        {state === "paused" && <p className="demo-status">Replay paused</p>}
        {state === "pending" && (
          <div className="pending-message">
            <strong>Are you okay?</strong>
            <span className="meta">{seconds} seconds left</span>
          </div>
        )}
        {outcome && (
          <p role="status" className="demo-outcome">
            {outcome}
          </p>
        )}
        <div className="demo-actions">
          {state === "ready" && (
            <button
              type="button"
              className="button primary"
              onClick={() => (hasReadings ? play() : beginCheckIn())}
            >
              {hasReadings ? "Start replay" : "Start check-in"}
            </button>
          )}
          {(state === "playing" || state === "paused") && (
            <button
              type="button"
              className="button primary"
              onClick={() => (state === "paused" ? play() : pause())}
            >
              {state === "paused" ? "Resume" : "Pause"}
            </button>
          )}
          {state === "pending" && (
            <>
              <button
                type="button"
                className="button primary"
                onClick={() => setState("safe")}
              >
                I’m safe
              </button>
              <button
                type="button"
                className="button secondary"
                onClick={() => {
                  setSeconds(0);
                  setState("expired");
                }}
              >
                Skip to deadline
              </button>
            </>
          )}
          {state !== "ready" && (
            <button type="button" className="button secondary" onClick={reset}>
              Reset
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

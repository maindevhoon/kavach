import { useEffect, useMemo, useState } from "react";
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
    <section id="demos" className="section demos">
      <div className="wrap">
        <div className="section-heading">
          <h2>Try the check-in flow</h2>
          <p>
            Explore four replays in your browser. They use example data and send
            no alerts.
          </p>
        </div>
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
      </div>
    </section>
  );
}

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

  function reset() {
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
    const timeout = setTimeout(
      () => {
        const next = Math.min(position + 1, readings.length - 1);
        setPosition(next);
        if (readings[next].status === "Check in") beginCheckIn();
        else if (next === readings.length - 1) setState("complete");
      },
      isMotion ? 40 : 185,
    );
    return () => clearTimeout(timeout);
  }, [isMotion, position, readings, state]);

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
              point={point}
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
            <div className="motion-bars" aria-hidden="true">
              {readings
                .filter((_, index) => index % 3 === 0)
                .map((item, index) => (
                  <span
                    key={item.at}
                    className={index * 3 <= position ? "recorded" : ""}
                    style={{ height: (item.magnitude ?? 1) * 24 + "%" }}
                  />
                ))}
            </div>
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
              onClick={() =>
                hasReadings ? setState("playing") : beginCheckIn()
              }
            >
              {hasReadings ? "Start replay" : "Start check-in"}
            </button>
          )}
          {(state === "playing" || state === "paused") && (
            <button
              type="button"
              className="button primary"
              onClick={() =>
                setState(state === "paused" ? "playing" : "paused")
              }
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

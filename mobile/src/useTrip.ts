import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { api, Incident, recipient, backend, cloud } from "./api";
import { detector, replay, ROUTE_STEP_MS, Scenario } from "./route";
import {
  createMotionClock,
  MOTION_STEP_MS,
  Motion,
  motionReplay,
  motionDetector,
} from "./motion";
import { Mode } from "./Views";
import { useAudioPlayer } from "expo-audio";
import * as Haptics from "expo-haptics";

let sequence = 0;
const request = () => ({ requestId: Date.now() + "-" + ++sequence });
export function useTrip() {
  const [mode, setMode] = useState<Mode>("SafeRoute");
  const motion = mode === "Sahara";
  const [sample, setSample] = useState<Motion>("Possible fall");
  const samples = useMemo(() => motionReplay(sample), [sample]);
  const sensor = useRef(motionDetector());
  const player = useAudioPlayer(require("../assets/check.wav"));
  const interrupted = useRef(false);
  const [retry, setRetry] = useState(false);

  const [scenario, choose] = useState<Scenario>("Usual");
  const [consent, allow] = useState(false);
  const [session, setSession] = useState("");
  const [contact, setContact] = useState(
    cloud
      ? "Test inbox"
      : backend === "Local API"
        ? "Local test inbox"
        : recipient,
  );
  const [paused, pause] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [clock] = useState(createMotionClock);
  const [step, setStep] = useState(0);
  function resetReplay() {
    clock.seek(0);
    setStep(0);
  }
  const [status, show] = useState("On route");
  const [incident, setIncident] = useState<Incident>();
  const [seconds, count] = useState(30);
  const [error, warn] = useState("");
  const fixes = useMemo(() => replay(scenario), [scenario]);
  const engine = useRef(detector());
  const active = !!session;
  const finished = step === (motion ? samples.length : fixes.length) - 1;
  const incidentId = incident?.incidentId;
  const pending = incident?.state === "PENDING";
  function select(m: Mode) {
    if (session || busy) return;
    allow(false);
    resetReplay();
    warn("");
    setMode(m);
  }
  useEffect(() => {
    if (!pending) return;
    void Haptics.notificationAsync(
      Haptics.NotificationFeedbackType.Warning,
    ).catch(() => {});
    void player
      .seekTo(0)
      .then(() => player.play())
      .catch(() => {});
  }, [pending, player]);
  async function perform(work: () => Promise<void>, failure?: string) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    warn("");
    try {
      await work();
    } catch {
      warn(
        failure ??
          (incident
            ? "Could not confirm the alert status. A timer may still be running."
            : "Request unconfirmed. A timer may still be running. Check the connection or sign in again."),
      );
      pause(true);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function update(record: Incident) {
    setIncident(record);
    count(
      Math.max(
        0,
        Math.ceil(
          (Date.parse(record.deadlineAt) - Date.parse(record.serverTime)) /
            1000,
        ),
      ),
    );
  }
  function start(confirmed = consent) {
    if (!confirmed) return;
    return perform(async () => {
      const s = await api.start({
        ...request(),
        mode: motion ? "MOTION" : "COMMUTE",
        consent: confirmed,
      });
      if (!s.active) throw Error();
      setSession(s.sessionId);
      setContact(s.recipientLabel);
      engine.current = detector();
      sensor.current = motionDetector();
      interrupted.current = false;
      show(motion ? "Monitoring motion" : "On route");
      pause(false);
      resetReplay();
    }, "Alert not armed. Check the connection and try starting again.");
  }
  function stop() {
    return perform(async () => {
      if (pending) {
        retryKey.current = request().requestId;
        setRetry(true);
      }
      const result = await api.stop(session, request());
      if (result.active) throw Error();
      setSession("");
      setRetry(false);
      allow(false);
      resetReplay();
      pause(false);
      if (result.state && result.state !== "CANCELLED" && pending)
        setIncident((old) => old && { ...old, state: result.state! });
      else setIncident(undefined);
    });
  }
  function help() {
    return perform(async () => {
      if (incident) {
        const reply = await api.respond(incident.incidentId, {
          ...request(),
          action: "HELP",
        });
        setIncident({ ...incident, state: reply.state });
      } else
        update(
          await api.create(session, { ...request(), kind: "MANUAL_HELP" }),
        );
    });
  }
  const retryKey = useRef("");
  function safe() {
    if (!incident) return;
    return perform(async () => {
      retryKey.current = request().requestId;
      setRetry(true);
      const reply = await api.respond(incident.incidentId, {
        requestId: retryKey.current,
        action: "SAFE",
      });
      setRetry(false);
      if (reply.state === "CANCELLED") {
        setRetry(false);
        if (!motion) engine.current.safe(fixes[step].at);
        show("Checked in");
        setIncident(undefined);
      } else setIncident({ ...incident, state: reply.state });
    });
  }
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") {
        interrupted.current = true;
        pause(true);
        show("Monitoring interrupted");
      }
    });
    return () => sub.remove();
  }, []);
  const playing = active && !finished && !busy && !incident && !paused;
  const advance = useEffectEvent(() => {
    if (!playing || lock.current) return;
    const index = (motion ? clock.read() : step) + 1;
    if (motion && index >= samples.length) return;
    if (motion) clock.seek(index);
    if (!motion || index === samples.length - 1) setStep(index);
    const next = motion
      ? sensor.current(samples[index])
      : engine.current.read(fixes[index], scenario);
    show(next);
    if (next === "Check in")
      void perform(async () =>
        update(
          await api.create(session, {
            ...request(),
            kind: motion ? "POSSIBLE_FALL" : "DETOUR",
          }),
        ),
      );
  });
  // Only playback changes should restart the clock. Opening a menu or
  // receiving an Android service status update must not postpone a fix.
  useEffect(() => {
    if (!playing) return;
    if (motion) {
      const timer = setInterval(() => advance(), MOTION_STEP_MS);
      return () => clearInterval(timer);
    }
    const timer = setTimeout(() => advance(), ROUTE_STEP_MS);
    return () => clearTimeout(timer);
  }, [playing, motion, step]);
  useEffect(() => {
    if (!incidentId || (!pending && incident?.state !== "SENDING")) return;
    let alive = true;
    let polling = false;
    const timer = setInterval(async () => {
      if (lock.current || polling) return;
      polling = true;
      try {
        if (retry)
          await api.respond(incidentId, {
            action: "SAFE",
            requestId: retryKey.current,
          });
        const record = await api.get(incidentId);
        if (alive && !lock.current) {
          if (record.state !== "PENDING") setRetry(false);
          if (record.state === "CANCELLED") {
            setIncident(undefined);
            setRetry(false);
            show("Checked in");
            engine.current.safe(fixes[Math.min(step, fixes.length - 1)].at);
          } else update(record);
          warn("");
        }
      } catch {
        if (alive) warn("Connection lost. The timer may still be running.");
      } finally {
        polling = false;
      }
    }, 1000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [incidentId, pending, incident?.state, retry, fixes, step]);
  return {
    mode,
    select,
    motion,
    sample,
    setSample,
    samples,
    clock,
    playing,
    retry,
    interrupted,
    scenario,
    choose,
    consent,
    allow,
    active,
    contact,
    start,
    stop,
    help,
    safe,
    paused,
    pause,
    busy,
    status,
    incident,
    pending,
    seconds,
    error,
    finished,
    nextPoint: playing && !motion ? fixes[step + 1]?.point : undefined,
    fix: fixes[motion ? 0 : step],
    dismiss: () => setIncident(undefined),
  };
}

import { useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { api, Incident, recipient } from "./api";
import { detector, replay, Scenario } from "./route";

let sequence = 0;
const request = () => ({ requestId: Date.now() + "-" + ++sequence });
export function useTrip() {
  const [scenario, choose] = useState<Scenario>("Usual");
  const [consent, allow] = useState(false);
  const [session, setSession] = useState("");
  const [contact, setContact] = useState(recipient);
  const [paused, pause] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [step, move] = useState(0);
  const [status, show] = useState("On route");
  const [incident, setIncident] = useState<Incident>();
  const [seconds, count] = useState(30);
  const [error, warn] = useState("");
  const fixes = useMemo(() => replay(scenario), [scenario]);
  const engine = useRef(detector());
  const active = !!session;
  const finished = step === fixes.length - 1;
  const incidentId = incident?.incidentId;
  const pending = incident?.state === "PENDING";
  async function perform(work: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    warn("");
    try {
      await work();
    } catch {
      warn(
        incident
          ? "Could not confirm the alert status. A timer may still be running."
          : "Alert not confirmed. Check your connection.",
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
  function start() {
    if (!consent) return;
    return perform(async () => {
      const s = await api.start({ ...request(), mode: "COMMUTE", consent });
      if (!s.active) throw Error();
      setSession(s.sessionId);
      setContact(s.recipientLabel);
      engine.current = detector();
      show("On route");
      pause(false);
      move(0);
    });
  }
  function stop() {
    return perform(async () => {
      const result = await api.stop(session, request());
      if (result.active) throw Error();
      setSession("");
      allow(false);
      move(0);
      pause(false);
      if (result.state === "PUBLISHED" && pending)
        setIncident((old) => old && { ...old, state: "PUBLISHED" });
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
  function safe() {
    if (!incident) return;
    return perform(async () => {
      const reply = await api.respond(incident.incidentId, {
        ...request(),
        action: "SAFE",
      });
      if (reply.state === "CANCELLED") {
        engine.current.safe(fixes[step].at);
        show("Checked in");
        setIncident(undefined);
      } else setIncident({ ...incident, state: reply.state });
    });
  }
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") pause(true);
    });
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (!active || finished || busy || incident || paused) return;
    const timer = setTimeout(() => {
      const fix = fixes[step + 1];
      move(step + 1);
      const next = engine.current.read(fix, scenario);
      show(next);
      if (next === "Check in")
        void perform(async () =>
          update(await api.create(session, { ...request(), kind: "DETOUR" })),
        );
    }, 850);
    return () => clearTimeout(timer);
  });
  useEffect(() => {
    if (!incidentId || !pending) return;
    let alive = true;
    const timer = setInterval(async () => {
      if (lock.current) return;
      try {
        const record = await api.get(incidentId);
        if (alive && !lock.current) {
          update(record);
          warn("");
        }
      } catch {
        if (alive) warn("Connection lost. The timer may still be running.");
      }
    }, 1000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [incidentId, pending]);
  return {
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
    fix: fixes[step],
    dismiss: () => setIncident(undefined),
  };
}

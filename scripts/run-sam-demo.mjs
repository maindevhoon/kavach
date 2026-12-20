import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

const baseUrl = "http://127.0.0.1:4091";

async function call(path, payload) {
  const response = await fetch(baseUrl + path, {
    ...(payload === undefined ? {} : {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ requestId: randomUUID(), ...payload }),
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const data = await response.json();
  assert.equal(response.status, 200, JSON.stringify(data));
  return data;
}

const { sessionId } = await call("/sessions", { mode: "COMMUTE", consent: true });
console.log("Started a synthetic commute through the SAM API.");
const sessionPath = "/sessions/" + sessionId;

try {
  const first = await call(sessionPath + "/incidents", { kind: "DETOUR" });
  assert.equal(first.state, "PENDING");
  const safe = await call("/incidents/" + first.incidentId + "/respond", { action: "SAFE" });
  assert.equal(safe.state, "CANCELLED");
  console.log("First detour → I'm safe → CANCELLED");

  const second = await call(sessionPath + "/incidents", { kind: "DETOUR" });
  assert.equal(second.state, "PENDING");
  console.log("Second detour → PENDING. Waiting for the 30-second check-in deadline.");
  await delay(Math.max(0, Date.parse(second.deadlineAt) - Date.now()) + 1000);
  const missed = await call("/incidents/" + second.incidentId);
  assert.equal(missed.state, "PUBLISHED");
  console.log("Missed check-in → simulated notification recorded. No email sent.");
} finally {
  await call(sessionPath + "/stop", {});
}

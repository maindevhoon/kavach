import { test } from "node:test";
import assert from "node:assert/strict";
import { service } from "./service.js";
async function setup(overrides = {}) {
  let now = 0;
  const rows = new Map(),
    emails = [],
    jobs = [];
  const api = service({
    now: () => now,
    load: async (id) => structuredClone(rows.get(id)),
    save: async (r) => {
      if ((rows.get(r.id)?.version ?? 0) !== r.version - 1) return false;
      rows.set(r.id, structuredClone(r));
      return true;
    },
    publish: async (e) => emails.push(e),
    arm: async (e) => jobs.push(e),
    ...overrides,
  });
  const post = (path, input, owner = "test") =>
    api.handle(owner, "POST", path, { requestId: "abc", ...input });
  const { sessionId: id } = await post("/sessions", {
    mode: "MOTION",
    consent: true,
  });
  const create = (kind = "POSSIBLE_FALL", requestId = "ev") =>
    post("/sessions/" + id + "/incidents", { kind, requestId });
  const stop = () => post("/sessions/" + id + "/stop");
  const reply = (i, action) => post("/incidents/" + i + "/respond", { action });
  return {
    api,
    id,
    post,
    create,
    stop,
    reply,
    emails,
    jobs,
    time: (t) => (now = t),
  };
}
test("reject anonymous, invalid consent, other owners and arbitrary recipients", async () => {
  const { api, post, id } = await setup();
  assert.equal((await api.http(null, "GET", "/sessions")).statusCode, 401);
  for (const input of [
    { consent: false },
    { consent: true, email: "unauthorized" },
  ])
    assert.equal(
      (
        await api.http(
          "test",
          "POST",
          "/sessions",
          JSON.stringify({ requestId: "a", mode: "COMMUTE", ...input }),
        )
      ).statusCode,
      400,
    );
  await assert.rejects(post("/sessions/" + id + "/stop", {}, "other"), {
    status: 404,
  });
});
test("concurrent claims and duplicate submissions publish only once", async () => {
  const { api, id, create, emails, reply, time } = await setup();
  const { incidentId: i } = await create();
  assert.equal((await create()).incidentId, i);
  await assert.rejects(create("POSSIBLE_FALL", "new"), { status: 409 });
  time(30001);
  await Promise.all([
    api.dispatch(id, i),
    api.dispatch(id, i),
    reply(i, "HELP"),
  ]);
  assert.equal(emails.length, 1);
  assert.equal((await reply(i, "SAFE")).state, "PUBLISHED");
});
for (const action of ["SAFE", "STOP"])
  test(action + " prevents timed dispatch", async () => {
    const { api, id, create, emails, reply, time, stop } = await setup();
    const { incidentId: i } = await create();
    if (action === "SAFE") await reply(i, "SAFE");
    else await stop();
    time(40000);
    await api.dispatch(id, i);
    assert.equal(emails.length, 0);
    if (action === "STOP")
      await assert.rejects(create("MANUAL_HELP", "another"), { status: 409 });
  });
test("manual help is immediate, no workflow needed", async () => {
  const { create, emails, jobs } = await setup();
  assert.equal((await create("MANUAL_HELP")).state, "PUBLISHED");
  assert.equal(emails.length, 1);
  assert.equal(jobs.length, 0);
});
test("failed arming and uncertain email never report success", async () => {
  const fail = async () => {
    throw Error();
  };
  const { create } = await setup({ arm: fail, publish: fail });
  assert.equal((await create()).state, "FAILED");
  assert.equal((await create("MANUAL_HELP", "new")).state, "UNKNOWN");
});
test("expiry blocks access without waiting for physical deletion", async () => {
  const { time, create } = await setup();
  time(86400001);
  await assert.rejects(create(), { status: 404 });
});
test("deadline dispatch without polling", async () => {
  const { api, jobs, emails, create, time } = await setup();
  await create();
  const { id, incidentId } = jobs[0];
  time(30000);
  await api.dispatch(id, incidentId);
  assert.equal(emails.length, 1);
});

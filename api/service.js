import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";

const key = z.string().regex(/^[A-Za-z0-9-]{1,64}$/);
const base = z.object({ requestId: key }).strict();
const start = base.extend({
  mode: z.enum(["COMMUTE", "MOTION"]),
  consent: z.literal(true),
});
const create = base.extend({
  kind: z.enum(["DETOUR", "POSSIBLE_FALL", "MANUAL_HELP"]),
});
const respond = base.extend({ action: z.enum(["SAFE", "HELP"]) });
function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}
const iso = (t) => new Date(t).toISOString();

// One versioned record serializes consent, cancellation and dispatch claims.
export function service({
  load,
  save,
  arm,
  publish,
  now = Date.now,
  recipient = "Test inbox",
}) {
  async function edit(id, owner, change) {
    for (let n = 0; n < 8; n++) {
      const row = await load(id);
      if (
        !row ||
        row.expires <= Math.floor(now() / 1000) ||
        (owner && row.owner !== owner)
      )
        fail(404, "Not found");
      if (!change(row)) return row;
      row.version++;
      if (await save(row)) return row;
    }
    fail(409, "Please retry");
  }
  const event = (r, id) =>
    r.events.find((e) => e.incidentId === id) ?? fail(404, "Not found");
  async function dispatch(id, incidentId, immediate = false) {
    const claim = randomUUID();
    const row = await edit(id, null, (r) => {
      const e = event(r, incidentId);
      if (
        !r.active ||
        e.state !== "PENDING" ||
        (!immediate && Date.parse(e.deadlineAt) > now())
      )
        return false;
      e.state = "SENDING";
      e.claim = claim;
      return true;
    });
    const e = event(row, incidentId);
    if (e.claim !== claim) return row;
    let state;
    try {
      await publish({ kind: e.kind, at: iso(now()), immediate });
      state = "PUBLISHED";
    } catch (err) {
      state = err.definite ? "FAILED" : "UNKNOWN";
      console.error("Notification not confirmed");
    }
    return edit(id, null, (r) => {
      event(r, incidentId).state = state;
      return true;
    });
  }
  async function handle(owner, method, path, body) {
    if (!owner) fail(401, "Sign in required");
    const post = method === "POST";
    if (post && path === "/sessions") {
      const { requestId, mode } = start.parse(body);
      const id = createHash("sha256")
        .update(owner + "|" + requestId)
        .digest("hex")
        .slice(0, 32);
      const row = {
        id,
        owner,
        mode,
        active: true,
        events: [],
        version: 1,
        expires: Math.floor(now() / 1000) + 86400,
      };
      if (!(await save(row))) {
        const old = await edit(id, owner, () => false);
        if (old.mode !== mode) fail(409, "Request conflict");
        row.active = old.active;
      }
      return { sessionId: id, active: row.active, recipientLabel: recipient };
    }
    const match = /^\/sessions\/([a-f0-9]{32})\/(incidents|stop)$/.exec(path);
    const lookup =
      /^\/incidents\/([a-f0-9]{32}\.[a-f0-9-]{36})(\/respond)?$/.exec(path);
    if (!match && !lookup) fail(404, "Not found");
    let incidentId = lookup?.[1];
    const id = match?.[1] ?? incidentId.split(".")[0];
    let row,
      immediate = false,
      register = false;
    if (post && match?.[2] === "stop") {
      base.parse(body);
      row = await edit(id, owner, (r) => {
        if (!r.active) return false;
        r.active = false;
        for (const e of r.events)
          if (e.state === "PENDING") e.state = "CANCELLED";
        return true;
      });
      return { active: false, state: row.events.at(-1)?.state };
    }
    if (post && match) {
      const { requestId, kind } = create.parse(body);
      immediate = kind === "MANUAL_HELP";
      register = !immediate;
      row = await edit(id, owner, (r) => {
        const previous = r.events.find((e) => e.requestId === requestId);
        if (previous) {
          if (previous.kind !== kind) fail(409, "Request conflict");
          incidentId = previous.incidentId;
          return false;
        }
        if (
          !r.active ||
          r.expires * 1000 - now() < 60000 ||
          r.events.length >= 100 ||
          r.events.some((e) => ["PENDING", "SENDING"].includes(e.state))
        )
          fail(409, "Session unavailable");
        if (
          !immediate &&
          kind !== (r.mode === "COMMUTE" ? "DETOUR" : "POSSIBLE_FALL")
        )
          fail(400, "Mode mismatch");
        incidentId = id + "." + randomUUID();
        r.events.push({
          requestId,
          incidentId,
          kind,
          state: "PENDING",
          deadlineAt: iso(now() + (immediate ? 0 : 30000)),
        });
        return true;
      });
    } else if (post && lookup?.[2]) {
      const { action } = respond.parse(body);
      immediate = action === "HELP";
      row = await edit(id, owner, (r) => {
        const e = event(r, incidentId);
        if (
          !immediate &&
          e.state === "PENDING" &&
          now() < Date.parse(e.deadlineAt)
        ) {
          e.state = "CANCELLED";
          return true;
        }
        return false;
      });
    } else if (method === "GET" && lookup && !lookup[2])
      row = await edit(id, owner, () => false);
    else fail(404, "Not found");
    let e = event(row, incidentId);
    if (e.state === "PENDING") {
      if (immediate || Date.parse(e.deadlineAt) <= now())
        row = await dispatch(id, incidentId, immediate);
      else if (register) {
        try {
          await arm({ id, incidentId, deadlineAt: e.deadlineAt });
        } catch {
          row = await edit(id, owner, (r) => {
            const item = event(r, incidentId);
            if (item.state !== "PENDING") return false;
            item.state = "FAILED";
            return true;
          });
        }
      }
    }
    e = event(row, incidentId);
    return {
      incidentId,
      state: e.state,
      deadlineAt: e.deadlineAt,
      serverTime: iso(now()),
    };
  }
  async function http(owner, method, path, raw) {
    try {
      const result = await handle(
        owner,
        method,
        path,
        raw ? JSON.parse(raw) : {},
      );
      return { statusCode: 200, body: JSON.stringify(result) };
    } catch (err) {
      const statusCode =
        err.status ??
        (err instanceof z.ZodError || err instanceof SyntaxError ? 400 : 503);
      return {
        statusCode,
        body: JSON.stringify({
          error: err.status ? err.message : "Request failed",
        }),
      };
    }
  }
  return { http, dispatch, handle };
}

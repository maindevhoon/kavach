import { service } from "./service.js";

const rows = new Map(),
  timers = new Set();
export const localDemo = service({
  load: async (id) => structuredClone(rows.get(id)),
  save: async (row) => {
    if ((rows.get(row.id)?.version ?? 0) !== row.version - 1) return false;
    rows.set(row.id, structuredClone(row));
    return true;
  },
  arm: async ({ id, incidentId, deadlineAt }) => {
    if (timers.has(incidentId)) return;
    timers.add(incidentId);
    setTimeout(
      () => {
        timers.delete(incidentId);
        localDemo.dispatch(id, incidentId).catch(() => console.error("Timer error"));
      },
      Date.parse(deadlineAt) - Date.now() + 30,
    );
  },
  publish: async () => console.log("Simulated notification. No email sent."),
  recipient: "Local test inbox",
});
setInterval(() => {
  for (const [id, row] of rows)
    if (row.expires * 1000 < Date.now()) rows.delete(id);
}, 60000).unref();

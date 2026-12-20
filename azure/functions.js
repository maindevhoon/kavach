import { app } from "@azure/functions";
import * as durable from "durable-functions";
import { createOwnerVerifier, createPublisher, createStore } from "./adapters.js";
import { service } from "./service.js";

const workflow = "checkInDeadline";
const activity = "dispatchExpiredCheckIn";
const json = { "Content-Type": "application/json", "Cache-Control": "no-store" };
let store;
let publish;
let verifyOwner;

function checkIns(arm) {
  store ??= createStore();
  return service({
    ...store,
    arm,
    publish: (notification) => (publish ??= createPublisher())(notification),
    recipient: "Kavach test inbox",
  });
}

async function http(request, context) {
  try {
    verifyOwner ??= createOwnerVerifier();
    const owner = await verifyOwner(request.headers.get("authorization"));
    if (!owner) return { status: 401, headers: json, jsonBody: { error: "Sign in required" } };
    const body = await request.text();
    if (Buffer.byteLength(body) > 2048) {
      return { status: 413, headers: json, jsonBody: { error: "Request too large" } };
    }
    const api = checkIns(async (input) => {
      const client = durable.getClient(context);
      const instanceId = input.incidentId.replace(".", "-");
      try {
        await client.startNew(workflow, { instanceId, input });
      } catch (error) {
        // Durable Functions 3.7 reports HTTP conflicts through its Error message.
        if (!/^The operation failed with an unexpected status code: 409\./.test(error.message)) throw error;
        if (!(await client.getStatus(instanceId))) throw error;
      }
    });
    const path = new URL(request.url).pathname.replace(/^\/api(?=\/)/, "");
    const result = await api.http(owner, request.method, path, body);
    return { status: result.statusCode, headers: json, body: result.body };
  } catch {
    context.error("Kavach API could not process the request");
    return { status: 503, headers: json, jsonBody: { error: "Request failed" } };
  }
}

for (const [name, route, methods] of [
  ["startSession", "sessions", ["POST"]],
  ["raiseIncident", "sessions/{id}/incidents", ["POST"]],
  ["stopSession", "sessions/{id}/stop", ["POST"]],
  ["getIncident", "incidents/{id}", ["GET"]],
  ["respondToIncident", "incidents/{id}/respond", ["POST"]],
]) {
  app.http(name, {
    route, methods, authLevel: "anonymous",
    extraInputs: [durable.input.durableClient()],
    handler: http,
  });
}

durable.app.orchestration(workflow, function* (context) {
  const { id, incidentId, deadlineAt } = context.df.getInput();
  yield context.df.createTimer(new Date(Date.parse(deadlineAt) + 1000));
  yield context.df.callActivity(activity, { id, incidentId });
});

durable.app.activity(activity, {
  handler: async ({ id, incidentId }) => {
    try {
      await checkIns().dispatch(id, incidentId);
    } catch (error) {
      if (error.status !== 404) throw error;
    }
  },
});

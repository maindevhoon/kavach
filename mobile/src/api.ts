export type State =
  "PENDING" | "CANCELLED" | "PUBLISHED" | "SENDING" | "UNKNOWN" | "FAILED";
export type Incident = {
  incidentId: string;
  state: State;
  deadlineAt: string;
  serverTime: string;
};
type Request = { requestId: string };
export interface Api {
  start(
    input: Request & { mode: "COMMUTE"; consent: boolean },
  ): Promise<{ sessionId: string; active: boolean; recipientLabel: string }>;
  create(
    sessionId: string,
    input: Request & { kind: "DETOUR" | "MANUAL_HELP" },
  ): Promise<Incident>;
  respond(
    id: string,
    input: Request & { action: "SAFE" | "HELP" },
  ): Promise<Pick<Incident, "incidentId" | "state">>;
  get(id: string): Promise<Incident>;
  stop(
    sessionId: string,
    input: Request,
  ): Promise<{ active: boolean; state?: State }>;
}
export const recipient = "Ananya Rao";
export function mockApi(now = Date.now): Api {
  let sessionId = "",
    active = false,
    current: Incident | undefined;
  const requests = new Map<string, Incident>();
  function read(id: string) {
    const event = requests.get(id);
    if (!event) throw Error("Unknown incident");
    if (event.state === "PENDING" && now() >= Date.parse(event.deadlineAt))
      event.state = "PUBLISHED";
    return { ...event, serverTime: new Date(now()).toISOString() };
  }
  function check(id: string) {
    if (id !== sessionId || !active) throw Error("Inactive trip");
  }
  return {
    async start({ requestId, consent }) {
      if (!consent || (active && requestId !== sessionId))
        throw Error("Consent or session conflict");
      if (requestId === sessionId)
        return { sessionId, active, recipientLabel: recipient };
      sessionId = requestId;
      active = true;
      current = undefined;
      requests.clear();
      return { sessionId, active, recipientLabel: recipient };
    },
    async create(id, { requestId, kind }) {
      check(id);
      if (requests.has(requestId)) return read(requestId);
      if (current && read(current.incidentId).state === "PENDING")
        throw Error("Check-in already open");
      current = {
        incidentId: requestId,
        state: kind === "MANUAL_HELP" ? "PUBLISHED" : "PENDING",
        deadlineAt: new Date(now() + 30000).toISOString(),
        serverTime: new Date(now()).toISOString(),
      };
      requests.set(requestId, current);
      return read(requestId);
    },
    async get(id) {
      return read(id);
    },
    async respond(id, { action }) {
      const event = read(id);
      if (event.state === "PENDING")
        requests.get(id)!.state = action === "SAFE" ? "CANCELLED" : "PUBLISHED";
      return read(id);
    },
    async stop(id) {
      check(id);
      if (current && read(current.incidentId).state === "PENDING")
        current.state = "CANCELLED";
      active = false;
      return { active, state: current?.state };
    },
  };
}
export const api: Api = mockApi();

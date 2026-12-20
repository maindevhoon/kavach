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
    input: Request & { mode: "COMMUTE" | "MOTION"; consent: boolean },
  ): Promise<{ sessionId: string; active: boolean; recipientLabel: string }>;
  create(
    sessionId: string,
    input: Request & { kind: "POSSIBLE_FALL" | "DETOUR" | "MANUAL_HELP" },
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
const url = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, "");
export const cloud =
  !!url &&
  /^https:\/\/[a-z0-9]+\.execute-api\.[a-z0-9-]+\.amazonaws\.com$/.test(url);
export const backend = cloud ? "AWS test" : url ? "Local API" : "Demo mode";
let token = "";
export async function signIn(username: string, password: string) {
  if (!cloud || !url) throw Error();
  const region = url.split(".")[2];
  const response = await fetch(
    "https://cognito-idp." + region + ".amazonaws.com/",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-amz-json-1.1",
        "X-Amz-Target": "AWSCognitoIdentityProviderService.InitiateAuth",
      },
      body: JSON.stringify({
        ClientId: process.env.EXPO_PUBLIC_CLIENT_ID,
        AuthFlow: "USER_PASSWORD_AUTH",
        AuthParameters: { USERNAME: username, PASSWORD: password },
      }),
    },
  );
  const data = await response.json();
  if (!data.AuthenticationResult?.IdToken) throw Error();
  token = data.AuthenticationResult.IdToken;
}
async function call<T>(path: string, body?: unknown): Promise<T> {
  if (
    !url ||
    (!cloud &&
      url !== "/api" &&
      !/^http:\/\/(127\.0\.0\.1|localhost):4090$/.test(url))
  )
    throw Error("Invalid endpoint");
  for (let attempt = 0; attempt < 2; attempt++) {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 5000);
    try {
      const response = await fetch(url + path, {
        signal: abort.signal,
        method: body ? "POST" : "GET",
        headers: {
          "Content-Type": "application/json",
          ...(cloud ? { Authorization: "Bearer " + token } : {}),
        },
        body: JSON.stringify(body),
      });
      if (response.ok) return await response.json();
      if (response.status < 500) break;
    } catch {
      if (attempt) break;
    } finally {
      clearTimeout(timer);
    }
  }
  throw Error("Unconfirmed");
}
export const api: Api = url
  ? {
      start: (input) => call("/sessions", input),
      create: (id, input) => call("/sessions/" + id + "/incidents", input),
      respond: (id, input) => call("/incidents/" + id + "/respond", input),
      get: (id) => call("/incidents/" + id),
      stop: (id, input) => call("/sessions/" + id + "/stop", input),
    }
  : mockApi();

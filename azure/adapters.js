import { CosmosClient } from "@azure/cosmos";
import { EmailClient } from "@azure/communication-email";
import { createRemoteJWKSet, jwtVerify } from "jose";

export function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing Azure setting ${name}`);
  return value;
}

export function createOwnerVerifier() {
  const tenant = required("ENTRA_TENANT_ID").toLowerCase();
  const audience = required("ENTRA_API_CLIENT_ID");
  const client = required("ENTRA_DEMO_CLIENT_ID");
  const allowed = new Set(required("DEMO_ALLOWED_OBJECT_IDS").toLowerCase().split(",").map(id => id.trim()));
  if (!/^[0-9a-f-]{36}$/.test(tenant)) throw new Error("Invalid Entra tenant ID");
  const authority = `https://login.microsoftonline.com/${tenant}`;
  const keys = createRemoteJWKSet(new URL(authority + "/discovery/v2.0/keys"));

  return async (authorization) => {
    const bearer = /^Bearer ([^\s]+)$/i.exec(authorization ?? "");
    if (!bearer) return null;
    try {
      const { payload } = await jwtVerify(bearer[1], keys, {
        issuer: authority + "/v2.0",
        audience,
        algorithms: ["RS256"],
        requiredClaims: ["exp", "oid", "tid"],
      });
      const oid = typeof payload.oid === "string" && payload.oid.toLowerCase();
      return payload.ver === "2.0" && payload.tid === tenant && payload.azp === client &&
        typeof payload.scp === "string" && payload.scp.split(" ").includes("Kavach.Access") &&
        oid && allowed.has(oid) ? `${tenant}:${oid}` : null;
    } catch {
      return null;
    }
  };
}

export function cosmosStore(container) {
  async function read(id) {
    try {
      const { resource } = await container.item(id, id).read();
      return resource;
    } catch (error) {
      if (error.code === 404) return undefined;
      throw error;
    }
  }

  return {
    async load(id) {
      const row = await read(id);
      if (!row) return undefined;
      const { owner, mode, active, events, version, expires } = row;
      return { id, owner, mode, active, events, version, expires };
    },
    async save(row) {
      const document = { ...row, ttl: Math.max(1, row.expires - Math.floor(Date.now() / 1000)) };
      try {
        if (row.version === 1) {
          await container.items.create(document);
        } else {
          const previous = await read(row.id);
          if (previous?.version !== row.version - 1) return false;
          if (!previous._etag) throw new Error("Missing Cosmos DB ETag");
          await container.item(row.id, row.id).replace(document, {
            accessCondition: { type: "IfMatch", condition: previous._etag },
          });
        }
        return true;
      } catch (error) {
        if ([404, 409, 412].includes(error.code)) return false;
        throw error;
      }
    },
  };
}

export function createStore() {
  const cosmos = new CosmosClient(required("COSMOS_CONNECTION_STRING"));
  return cosmosStore(cosmos.database(required("COSMOS_DATABASE")).container(required("COSMOS_CONTAINER")));
}

export function createPublisher() {
  const email = new EmailClient(required("ACS_EMAIL_CONNECTION_STRING"), {
    retryOptions: { maxRetries: 0 },
  });
  const senderAddress = required("ACS_EMAIL_SENDER");
  const address = required("DEMO_TEST_EMAIL");
  return async ({ kind, at, immediate }) => {
    const reason = immediate ? "requested a call" :
      kind === "DETOUR" ? "missed a commute check-in" : "missed a motion check-in";
    const abortSignal = AbortSignal.timeout(25_000);
    const send = await email.beginSend({
      senderAddress,
      recipients: { to: [{ address }] },
      content: {
        subject: "[KAVACH TEST] Check-in",
        plainText: `A demo participant ${reason} at ${at}. This is a test.`,
      },
    }, { abortSignal });
    const result = await send.pollUntilDone({ abortSignal });
    if (result.status !== "Succeeded") throw new Error("Email submission unconfirmed");
  };
}

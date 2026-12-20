import assert from "node:assert/strict";
import test from "node:test";
import { cosmosStore } from "./adapters.js";

test("Cosmos writes respect the session version and storage ETag", async () => {
  let row;
  let conflict = false;
  const responses = [];
  const container = {
    items: {
      create: async (document) => {
        if (row) throw Object.assign(new Error(), { code: 409 });
        row = { ...document, _etag: "first" };
      },
    },
    item: (id, partition) => {
      assert.equal(id, partition);
      return {
        read: async () => ({ resource: row }),
        replace: async (document, options) => {
          responses.push(options.accessCondition);
          if (conflict) throw Object.assign(new Error(), { code: 412 });
          row = { ...document, _etag: "next" };
        },
      };
    },
  };
  const store = cosmosStore(container);
  const session = { id: "session", version: 1, expires: Math.floor(Date.now() / 1000) + 3600 };
  assert.equal(await store.save(session), true);
  assert.equal(await store.save(session), false);
  assert.ok(row.ttl <= 3600 && row.ttl > 3500);
  assert.equal(await store.save({ ...session, version: 3 }), false);
  assert.equal(responses.length, 0);
  conflict = true;
  assert.equal(await store.save({ ...session, version: 2 }), false);
  assert.deepEqual(responses[0], { type: "IfMatch", condition: "first" });
  conflict = false;
  assert.equal(await store.save({ ...session, version: 2 }), true);
  assert.equal((await store.load(session.id)).version, 2);
});

test("Cosmos reads translate a missing session to undefined", async () => {
  const store = cosmosStore({
    item: () => ({
      read: async () => { throw Object.assign(new Error(), { code: 404 }); },
    }),
  });
  assert.equal(await store.load("missing"), undefined);
});

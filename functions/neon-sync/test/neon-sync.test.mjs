import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { generateKeyPairSync, sign } from "node:crypto";
import { createTokenVerifier, createHandler, validateEnvelope } from "../index.mjs";

const issuer = "https://auth.example.neon.tech";
const userId = "860dc360-609f-4b7d-9e70-ec93fe6414d3";
const pair = generateKeyPairSync("ed25519");
const jwk = { ...pair.publicKey.export({ format: "jwk" }), kid: "test", use: "sig", alg: "EdDSA" };
const now = 1800000000000;

test("restricted sync role cannot physically delete records", () => {
  const grants = readFileSync(new URL("../../../docs/schemas/neon-sync-v2-role-grants.sql", import.meta.url), "utf8");
  assert.ok(grants.includes("GRANT SELECT, INSERT, UPDATE ON public.nino_sync_items TO nino_sync_api;"));
  assert.ok(grants.includes("REVOKE DELETE ON public.nino_sync_items FROM nino_sync_api;"));
  assert.doesNotMatch(grants, /GRANT[^;]*DELETE/);
});
function token(claims = {}, key = pair.privateKey) {
  const head = Buffer.from(JSON.stringify({ alg: "EdDSA", kid: "test" })).toString("base64url");
  const body = Buffer.from(JSON.stringify({ iss: issuer, aud: issuer, sub: userId, exp: now / 1000 + 300, ...claims })).toString("base64url");
  const input = head + "." + body;
  return input + "." + sign(null, Buffer.from(input), key).toString("base64url");
}
function verifier() {
  return createTokenVerifier({ NEON_AUTH_BASE_URL: issuer + "/neondb/auth", NEON_AUTH_JWKS_URL: issuer + "/neondb/auth/.well-known/jwks.json" }, async () => new Response(JSON.stringify({ keys: [jwk] })), () => now);
}
test("verifies EdDSA signature, issuer, audience, expiry and UUID subject", async () => {
  const verify = verifier();
  assert.deepEqual(await verify(token()), { userId });
  await assert.rejects(verify(token({ iss: "https://bad.example" })));
  await assert.rejects(verify(token({ aud: "https://bad.example" })));
  await assert.rejects(verify(token({ exp: now / 1000 - 120 })));
  await assert.rejects(verify(token({ sub: "bad" })));
  const other = generateKeyPairSync("ed25519");
  await assert.rejects(verify(token({}, other.privateKey)));
});
test("validates ciphertext envelope bounds and identifiers", () => {
  const item = { namespace: "personal", recordType: "note", recordId: "r1", ciphertext: Buffer.from("secret").toString("base64"), nonce: Buffer.alloc(12, 1).toString("base64"), keyVersion: 1, expectedRevision: 0 };
  assert.equal(validateEnvelope(item).recordId, "r1");
  assert.equal(validateEnvelope({ ...item, nonce: Buffer.alloc(11).toString("base64") }), null);
  assert.equal(validateEnvelope({ ...item, ciphertext: "bad!" }), null);
  assert.equal(validateEnvelope({ ...item, namespace: "Personal" }), null);
  assert.equal(validateEnvelope({ ...item, recordId: "bad\u0000id" }), null);
});
test("rejects invalid bearer before opening Postgres", async () => {
  let opened = false;
  const handler = createHandler({ env: {}, verifyToken: async () => { throw new Error("bad"); }, poolFactory: async () => { opened = true; } });
  const res = await handler.fetch(new Request("https://fn.test/v1/items", { headers: { authorization: "Bearer invalid" } }));
  assert.equal(res.status, 401);
  assert.equal(opened, false);
});
test("rejects browser origins unless exactly allowlisted", async () => {
  const handler = createHandler({ env: { NINO_ALLOWED_ORIGINS: "https://nino.example" }, verifyToken: async () => ({ userId }) });
  assert.equal((await handler.fetch(new Request("https://fn.test/health", { headers: { origin: "https://evil.example" } }))).status, 403);
  const preflight = await handler.fetch(new Request("https://fn.test/v1/items", { method: "OPTIONS", headers: { origin: "https://nino.example" } }));
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("access-control-allow-origin"), "https://nino.example");
});
test("uses restricted role and verified identity in a transaction", async () => {
  const calls = [];
  const client = { query: async (sql, values) => { calls.push({ sql, values }); return { rows: [] }; }, release() {} };
  const handler = createHandler({ env: {}, verifyToken: async () => ({ userId }), poolFactory: async () => ({ connect: async () => client }) });
  const res = await handler.fetch(new Request("https://fn.test/v1/items?namespace=personal", { headers: { authorization: "Bearer " + token() } }));
  assert.equal(res.status, 200);
  assert.deepEqual(calls.slice(0, 3).map(x => x.sql), ["BEGIN", "SET LOCAL ROLE nino_sync_api", "SELECT set_config('nino.user_id', $1, true)"]);
  assert.deepEqual(calls[2].values, [userId]);
  assert.equal(calls.at(-1).sql, "COMMIT");
});
test("rolls back when restricted role setup fails", async () => {
  const calls = [];
  const client = { query: async sql => { calls.push(sql); if (sql === "SET LOCAL ROLE nino_sync_api") throw new Error("role missing"); return { rows: [] }; }, release() {} };
  const handler = createHandler({ env: {}, verifyToken: async () => ({ userId }), poolFactory: async () => ({ connect: async () => client }) });
  const res = await handler.fetch(new Request("https://fn.test/v1/items?namespace=personal", { headers: { authorization: "Bearer " + token() } }));
  assert.equal(res.status, 503);
  assert.deepEqual(calls, ["BEGIN", "SET LOCAL ROLE nino_sync_api", "ROLLBACK"]);
});
test("uses parameterized owner and expected revision on writes", async () => {
  const calls = [];
  const client = { query: async (sql, values) => { calls.push({ sql, values }); return { rows: sql.includes("INSERT INTO") ? [{ revision: 1 }] : [] }; }, release() {} };
  const handler = createHandler({ env: {}, verifyToken: async () => ({ userId }), poolFactory: async () => ({ connect: async () => client }) });
  const body = { namespace: "personal", recordType: "note", recordId: "r1", ciphertext: Buffer.from("encrypted").toString("base64"), nonce: Buffer.alloc(12, 2).toString("base64"), keyVersion: 1, expectedRevision: 0 };
  const res = await handler.fetch(new Request("https://fn.test/v1/items", { method: "POST", headers: { authorization: "Bearer " + token(), "content-type": "application/json" }, body: JSON.stringify(body) }));
  assert.equal(res.status, 200);
  const write = calls.find(x => x.sql.includes("INSERT INTO"));
  assert.equal(write.values[0], userId);
  assert.equal(write.values[7], 0);
  assert.match(write.sql, /WHERE \$8::bigint=0/);
});

test("retries pool creation after a transient initialization failure", async () => {
  let attempts = 0;
  const client = { query: async () => ({ rows: [] }), release() {} };
  const handler = createHandler({
    env: {},
    verifyToken: async () => ({ userId }),
    poolFactory: async () => {
      attempts += 1;
      if (attempts === 1) throw new Error("temporary connection setup failure");
      return { connect: async () => client };
    }
  });
  const request = () => new Request("https://fn.test/v1/items?namespace=personal", { headers: { authorization: "Bearer " + token() } });
  assert.equal((await handler.fetch(request())).status, 503);
  assert.equal((await handler.fetch(request())).status, 200);
  assert.equal(attempts, 2);
});

test("bounds streamed request bodies before parsing or opening Postgres", async () => {
  let cancelled = false;
  let opened = false;
  const handler = createHandler({
    env: {},
    verifyToken: async () => ({ userId }),
    poolFactory: async () => { opened = true; return { connect: async () => ({ query: async () => ({ rows: [] }), release() {} }) }; }
  });
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(200000));
      controller.enqueue(new Uint8Array(200000));
    },
    cancel() { cancelled = true; }
  });
  const request = new Request("https://fn.test/v1/items", {
    method: "POST",
    headers: { authorization: "Bearer " + token(), "content-type": "application/json; charset=utf-8" },
    body: stream,
    duplex: "half"
  });
  const response = await handler.fetch(request);
  assert.equal(response.status, 413);
  assert.equal(cancelled, true);
  assert.equal(opened, false);
});

test("requires JSON content type before reading a write body", async () => {
  let opened = false;
  const handler = createHandler({
    env: {},
    verifyToken: async () => ({ userId }),
    poolFactory: async () => { opened = true; }
  });
  const response = await handler.fetch(new Request("https://fn.test/v1/items", {
    method: "POST",
    headers: { authorization: "Bearer " + token() },
    body: "{}"
  }));
  assert.equal(response.status, 415);
  assert.equal(opened, false);
});

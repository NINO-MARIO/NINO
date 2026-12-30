import { createPublicKey, verify as verifySignature } from "node:crypto";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const NAME = /^[a-z][a-z0-9_-]{0,31}$/;
const MAX_BODY = 360000;
const MAX_CIPHER = 262144;

function authOrigin(value) {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) throw new Error("Invalid auth URL");
  return url.origin;
}
function jsonPart(value) {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error("Malformed JWT");
  return JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
}
export function createTokenVerifier(env, fetcher = fetch, clock = () => Date.now()) {
  const issuer = authOrigin(env.NEON_AUTH_BASE_URL);
  const jwksUrl = new URL(env.NEON_AUTH_JWKS_URL);
  if (jwksUrl.protocol !== "https:") throw new Error("JWKS must use HTTPS");
  let keys;
  let loadedAt = 0;
  async function getKeys(refresh = false) {
    if (!refresh && keys && clock() - loadedAt < 300000) return keys;
    const res = await fetcher(jwksUrl, { redirect: "error", signal: AbortSignal.timeout(5000), headers: { accept: "application/json" } });
    if (!res.ok) throw new Error("JWKS unavailable");
    const body = await res.json();
    if (!Array.isArray(body.keys) || body.keys.length > 32) throw new Error("Invalid JWKS");
    keys = body.keys.filter(k => k && k.kty === "OKP" && k.crv === "Ed25519" && typeof k.kid === "string" && typeof k.x === "string" && (!k.use || k.use === "sig") && (!k.alg || k.alg === "EdDSA"));
    loadedAt = clock();
    return keys;
  }
  return async token => {
    if (typeof token !== "string" || token.length > 8192) throw new Error("Invalid token");
    const parts = token.split(".");
    if (parts.length !== 3) throw new Error("Invalid token");
    const header = jsonPart(parts[0]);
    const payload = jsonPart(parts[1]);
    if (header.alg !== "EdDSA" || typeof header.kid !== "string") throw new Error("Unsupported JWT");
    let jwk = (await getKeys()).find(k => k.kid === header.kid);
    if (!jwk) jwk = (await getKeys(true)).find(k => k.kid === header.kid);
    if (!jwk) throw new Error("Unknown signing key");
    const key = createPublicKey({ key: jwk, format: "jwk" });
    const signed = Buffer.from(parts[0] + "." + parts[1], "ascii");
    if (!verifySignature(null, signed, key, Buffer.from(parts[2], "base64url"))) throw new Error("Bad signature");
    const now = Math.floor(clock() / 1000);
    const aud = payload.aud;
    if (payload.iss !== issuer || !(aud === issuer || (Array.isArray(aud) && aud.includes(issuer)))) throw new Error("Bad issuer/audience");
    if (!Number.isFinite(payload.exp) || payload.exp <= now - 60) throw new Error("Expired token");
    if (payload.nbf !== undefined && (!Number.isFinite(payload.nbf) || payload.nbf > now + 60)) throw new Error("Token not active");
    if (typeof payload.sub !== "string" || !UUID.test(payload.sub)) throw new Error("Bad subject");
    return { userId: payload.sub };
  };
}
function decode64(value, max, exact) {
  if (typeof value !== "string" || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) return null;
  const bytes = Buffer.from(value, "base64");
  if (bytes.toString("base64") !== value || bytes.length < 1 || bytes.length > max || (exact !== undefined && bytes.length !== exact)) return null;
  return bytes;
}
export function validateEnvelope(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  if (typeof body.namespace !== "string" || !NAME.test(body.namespace) || typeof body.recordType !== "string" || !NAME.test(body.recordType)) return null;
  if (typeof body.recordId !== "string" || body.recordId.length < 1 || body.recordId.length > 200 || /[\u0000-\u001f\u007f]/.test(body.recordId)) return null;
  const ciphertext = decode64(body.ciphertext, MAX_CIPHER);
  const nonce = decode64(body.nonce, 12, 12);
  if (!ciphertext || !nonce || !Number.isInteger(body.keyVersion) || body.keyVersion < 1 || body.keyVersion > 32767 || !Number.isSafeInteger(body.expectedRevision) || body.expectedRevision < 0) return null;
  return { namespace: body.namespace, recordType: body.recordType, recordId: body.recordId, ciphertext, nonce, keyVersion: body.keyVersion, expectedRevision: body.expectedRevision };
}
function reply(status, data, headers = {}) {
  return Response.json(data, { status, headers: { "cache-control": "no-store", "x-content-type-options": "nosniff", ...headers } });
}
function cors(origin) {
  return { "access-control-allow-origin": origin, "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "authorization, content-type", "access-control-max-age": "600", vary: "Origin" };
}
async function readBoundedBody(request, limit) {
  if (!request.body || typeof request.body.getReader !== "function") return new Uint8Array();
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      if (!(part.value instanceof Uint8Array)) throw new Error("Invalid request body chunk");
      size += part.value.byteLength;
      if (size > limit) {
        try { await reader.cancel(); } catch {}
        throw new RangeError("Request body too large");
      }
      chunks.push(part.value);
    }
  } finally { reader.releaseLock(); }
  const result = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.byteLength; }
  return result;
}
async function getPool(env) {
  if (!env.DATABASE_URL) throw new Error("Database unavailable");
  const [{ Pool }, neon] = await Promise.all([import("pg"), import("@neon/functions")]);
  const pool = new Pool({ connectionString: env.DATABASE_URL, max: 3, idleTimeoutMillis: 10000, connectionTimeoutMillis: 5000, ssl: { rejectUnauthorized: true } });
  if (typeof neon.attachDatabasePool === "function") neon.attachDatabasePool(pool);
  return pool;
}
export function createHandler({ env = process.env, verifyToken, poolFactory = () => getPool(env) } = {}) {
  const origins = new Set(String(env.NINO_ALLOWED_ORIGINS || "").split(",").map(x => x.trim()).filter(Boolean));
  const verify = verifyToken || createTokenVerifier(env);
  let poolPromise;
  async function scoped(userId, work) {
    if (!poolPromise) poolPromise = Promise.resolve().then(poolFactory).catch(error => { poolPromise = undefined; throw error; });
    const client = await (await poolPromise).connect();
    try {
      await client.query("BEGIN");
      await client.query("SET LOCAL ROLE nino_sync_api");
      await client.query("SELECT set_config('nino.user_id', $1, true)", [userId]);
      const value = await work(client);
      await client.query("COMMIT");
      return value;
    } catch (error) {
      try { await client.query("ROLLBACK"); } catch {}
      throw error;
    } finally { client.release(); }
  }
  return {
    async fetch(request) {
      const url = new URL(request.url);
      const origin = request.headers.get("origin");
      if (origin && !origins.has(origin)) return reply(403, { error: "origin_not_allowed" });
      const headers = origin ? cors(origin) : {};
      if (request.method === "OPTIONS") return origin ? new Response(null, { status: 204, headers }) : reply(403, { error: "origin_not_allowed" });
      if (url.pathname === "/health" && request.method === "GET") return reply(200, { ok: true, service: "nino-sync-preview" }, headers);
      if (url.pathname !== "/v1/items" && url.pathname !== "/v1/items/tombstone") return reply(404, { error: "not_found" }, headers);
      if (!["GET", "POST"].includes(request.method)) return reply(405, { error: "method_not_allowed" }, { ...headers, allow: "GET, POST, OPTIONS" });
      const match = /^Bearer ([A-Za-z0-9._~-]+)$/i.exec(request.headers.get("authorization") || "");
      if (!match) return reply(401, { error: "unauthorized" }, headers);
      let identity;
      try { identity = await verify(match[1]); } catch { return reply(401, { error: "unauthorized" }, headers); }
      const userId = identity && identity.userId;
      if (typeof userId !== "string" || !UUID.test(userId)) return reply(401, { error: "unauthorized" }, headers);
      try {
        if (request.method === "GET" && url.pathname === "/v1/items") {
          const namespace = url.searchParams.get("namespace");
          const after = url.searchParams.get("afterUpdatedAt");
          const afterId = url.searchParams.get("afterRecordId");
          const limit = Number(url.searchParams.get("limit") || 50);
          if (!namespace || !NAME.test(namespace) || !Number.isInteger(limit) || limit < 1 || limit > 100 || ((after === null) !== (afterId === null)) || (after !== null && (!Number.isFinite(Date.parse(after)) || afterId.length > 200))) return reply(400, { error: "invalid_query" }, headers);
          const rows = await scoped(userId, async client => (await client.query(
            "SELECT namespace, record_type AS \"recordType\", record_id AS \"recordId\", encode(ciphertext,'base64') AS ciphertext, encode(nonce,'base64') AS nonce, key_version AS \"keyVersion\", revision, updated_at AS \"updatedAt\", deleted_at AS \"deletedAt\" FROM public.nino_sync_items WHERE namespace=$1 AND ($2::timestamptz IS NULL OR (updated_at,record_id)>($2::timestamptz,$3::text)) ORDER BY updated_at,record_id LIMIT $4",
            [namespace, after, afterId, limit + 1]
          )).rows);
          const items = rows.slice(0, limit);
          const last = items.at(-1);
          return reply(200, { items, nextCursor: rows.length > limit && last ? { updatedAt: last.updatedAt, recordId: last.recordId } : null }, headers);
        }
        if (request.method !== "POST") return reply(405, { error: "method_not_allowed" }, headers);
        const contentType = request.headers.get("content-type") || "";
        if (!/^application\\/json(?:\\s*;|$)/i.test(contentType)) return reply(415, { error: "content_type_required" }, headers);
        const declared = request.headers.get("content-length");
        if (declared !== null && (!/^\\d+$/.test(declared) || Number(declared) > MAX_BODY)) return reply(413, { error: "body_too_large" }, headers);
        let raw;
        try { raw = await readBoundedBody(request, MAX_BODY); }
        catch (error) { if (error instanceof RangeError) return reply(413, { error: "body_too_large" }, headers); throw error; }
        let body;
        try { body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw)); } catch { return reply(400, { error: "invalid_json" }, headers); }
        if (url.pathname === "/v1/items") {
          const item = validateEnvelope(body);
          if (!item) return reply(400, { error: "invalid_envelope" }, headers);
          const row = await scoped(userId, async client => (await client.query(
            "INSERT INTO public.nino_sync_items(owner_id,namespace,record_type,record_id,ciphertext,nonce,key_version,revision) SELECT $1,$2,$3,$4,$5,$6,$7,1 WHERE $8::bigint=0 ON CONFLICT(owner_id,namespace,record_id) DO UPDATE SET record_type=EXCLUDED.record_type,ciphertext=EXCLUDED.ciphertext,nonce=EXCLUDED.nonce,key_version=EXCLUDED.key_version,revision=public.nino_sync_items.revision+1,updated_at=now(),deleted_at=NULL WHERE public.nino_sync_items.revision=$8 RETURNING namespace,record_type AS \"recordType\",record_id AS \"recordId\",revision,updated_at AS \"updatedAt\"",
            [userId, item.namespace, item.recordType, item.recordId, item.ciphertext, item.nonce, item.keyVersion, item.expectedRevision]
          )).rows[0] || null);
          return row ? reply(200, { item: row }, headers) : reply(409, { error: "revision_conflict" }, headers);
        }
        if (!body || typeof body !== "object" || Array.isArray(body) || typeof body.namespace !== "string" || !NAME.test(body.namespace) || typeof body.recordId !== "string" || body.recordId.length < 1 || body.recordId.length > 200 || /[\u0000-\u001f\u007f]/.test(body.recordId) || !Number.isSafeInteger(body.expectedRevision) || body.expectedRevision < 1) return reply(400, { error: "invalid_tombstone" }, headers);
        const row = await scoped(userId, async client => (await client.query(
          "UPDATE public.nino_sync_items SET deleted_at=COALESCE(deleted_at,now()),revision=revision+1,updated_at=now() WHERE namespace=$1 AND record_id=$2 AND revision=$3 RETURNING namespace,record_id AS \"recordId\",revision,updated_at AS \"updatedAt\",deleted_at AS \"deletedAt\"",
          [body.namespace, body.recordId, body.expectedRevision]
        )).rows[0] || null);
        return row ? reply(200, { item: row }, headers) : reply(409, { error: "revision_conflict_or_missing" }, headers);
      } catch {
        return reply(503, { error: "sync_unavailable" }, headers);
      }
    }
  };
}
let instance;
export default { fetch(request) { try { instance ||= createHandler(); return instance.fetch(request); } catch { return reply(503, { error: "sync_unavailable" }); } } };

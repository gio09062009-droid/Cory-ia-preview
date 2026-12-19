import test, { beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../cory-tts-worker-security-candidate.js";

const allowedOrigin = "https://security-cory-shield-2026121.cory-ai-preview.pages.dev";
const apiKey = "unit-test-secret-never-sent-to-network";
const baseEnv = () => ({
  ALLOWED_ORIGINS: allowedOrigin + ",https://gio09062009-droid.github.io",
  ELEVENLABS_API_KEY: apiKey,
  TTS_RATE_LIMITER: { limit: async () => ({ success: true }) }
});

let originalFetch;
let upstreamCalls;

beforeEach(() => {
  originalFetch = globalThis.fetch;
  upstreamCalls = [];
  globalThis.fetch = async (url, options = {}) => {
    upstreamCalls.push({ url: String(url), options });
    return new Response(new Uint8Array([1, 2, 3]), {
      status: 200,
      headers: { "Content-Type": "audio/mpeg" }
    });
  };
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function request(path, { method = "GET", origin = allowedOrigin, body, headers = {} } = {}) {
  const requestHeaders = { ...headers };
  if (origin !== null) requestHeaders.Origin = origin;
  if (body !== undefined && !("Content-Type" in requestHeaders)) {
    requestHeaders["Content-Type"] = "application/json";
  }
  requestHeaders["CF-Connecting-IP"] = "203.0.113.15";
  return new Request("https://unit.test" + path, {
    method,
    headers: requestHeaders,
    body: method === "GET" || method === "HEAD" ? undefined : body
  });
}

test("fails closed when origin allowlist is missing", async () => {
  const env = baseEnv();
  delete env.ALLOWED_ORIGINS;
  const response = await worker.fetch(request("/health"), env);
  assert.equal(response.status, 503);
});

test("rejects untrusted and missing browser origins", async () => {
  for (const origin of ["https://untrusted.invalid", null]) {
    const response = await worker.fetch(request("/health", { origin }), baseEnv());
    assert.equal(response.status, 403);
  }
});

test("allows only the configured CORS preflight origin", async () => {
  const response = await worker.fetch(request("/tts", {
    method: "OPTIONS",
    headers: { "Access-Control-Request-Method": "POST" }
  }), baseEnv());
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), allowedOrigin);
});

test("health endpoint does not reveal provider configuration", async () => {
  const response = await worker.fetch(request("/health"), baseEnv());
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(body, { ok: true, service: "Cory voice", status: "online" });
  assert.equal(Object.hasOwn(body, "configured"), false);
});

test("rejects unsupported methods and missing limiter", async () => {
  const methodResponse = await worker.fetch(request("/tts"), baseEnv());
  assert.equal(methodResponse.status, 405);

  const env = baseEnv();
  delete env.TTS_RATE_LIMITER;
  const limiterResponse = await worker.fetch(request("/tts", {
    method: "POST",
    body: JSON.stringify({ text: "Hola" })
  }), env);
  assert.equal(limiterResponse.status, 503);
});

test("returns 429 when the TTS limiter denies a request", async () => {
  const env = baseEnv();
  env.TTS_RATE_LIMITER = { limit: async () => ({ success: false }) };
  const response = await worker.fetch(request("/tts", {
    method: "POST",
    body: JSON.stringify({ text: "Hola" })
  }), env);
  assert.equal(response.status, 429);
  assert.equal(upstreamCalls.length, 0);
});

test("rejects oversized bodies before provider calls", async () => {
  const body = JSON.stringify({ text: "x".repeat(9000) });
  const response = await worker.fetch(request("/tts", {
    method: "POST",
    body,
    headers: { "Content-Length": String(new TextEncoder().encode(body).byteLength) }
  }), baseEnv());
  assert.equal(response.status, 413);
  assert.equal(upstreamCalls.length, 0);
});

test("rejects malformed JSON and invalid text", async () => {
  const malformed = await worker.fetch(request("/tts", {
    method: "POST",
    body: "{not-json"
  }), baseEnv());
  assert.equal(malformed.status, 400);

  const invalidText = await worker.fetch(request("/tts", {
    method: "POST",
    body: JSON.stringify({ text: "x".repeat(901) })
  }), baseEnv());
  assert.equal(invalidText.status, 400);
  assert.equal(upstreamCalls.length, 0);
});

test("streams audio from mocked provider without exposing its key", async () => {
  const response = await worker.fetch(request("/cory-tts", {
    method: "POST",
    body: JSON.stringify({ text: "Hola Cory", mode: "tsundere" })
  }), baseEnv());

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Content-Type"), "audio/mpeg");
  assert.equal(upstreamCalls.length, 1);
  assert.equal(upstreamCalls[0].options.headers["xi-api-key"], apiKey);
  assert.match(upstreamCalls[0].url, /zPznOcTQ0QoeXXV0vLnb/);
  assert.equal(await response.arrayBuffer().then(buffer => buffer.byteLength), 3);
});

test("does not reflect provider error details", async () => {
  globalThis.fetch = async () => new Response(
    JSON.stringify({ detail: { message: "private provider account detail" } }),
    { status: 401, headers: { "Content-Type": "application/json" } }
  );
  const response = await worker.fetch(request("/tts", {
    method: "POST",
    body: JSON.stringify({ text: "Hola" })
  }), baseEnv());
  const body = await response.json();
  assert.equal(response.status, 502);
  assert.equal(body.error, "El proveedor no pudo generar el audio.");
  assert.equal(JSON.stringify(body).includes("private provider"), false);
});

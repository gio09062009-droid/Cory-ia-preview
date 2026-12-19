// Cory Shield — TTS Worker security candidate
// NOT DEPLOYED. Requires ALLOWED_ORIGINS and TTS_RATE_LIMITER bindings.
// Keep ELEVENLABS_API_KEY as a Cloudflare secret; never place it in source control.

const VOICE_ID = "EKjjzhXSkv0HeCCRc4RG";
const CORY_VOICE_ID = "zPznOcTQ0QoeXXV0vLnb";
const MAX_BODY_BYTES = 8 * 1024;
const MAX_TEXT_CHARS = 900;

function allowedOrigins(env) {
  return new Set(
    String(env.ALLOWED_ORIGINS || "")
      .split(",")
      .map(value => value.trim())
      .filter(Boolean)
  );
}

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS, GET",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "600",
    "Vary": "Origin",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer"
  };
}

function json(data, status, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...headers,
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });
}

async function readBodyLimited(request) {
  const declaredLength = Number(request.headers.get("Content-Length") || 0);
  if (declaredLength > MAX_BODY_BYTES) {
    throw new RangeError("BODY_TOO_LARGE");
  }
  if (!request.body) throw new SyntaxError("EMPTY_BODY");

  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BODY_BYTES) {
        await reader.cancel().catch(() => {});
        throw new RangeError("BODY_TOO_LARGE");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder("utf-8", { fatal: true }).decode(merged);
}

function voiceSettings(mode) {
  const settings = {
    deredere: { stability: 0.42, similarity_boost: 0.78, style: 0.34, use_speaker_boost: true },
    tsundere: { stability: 0.56, similarity_boost: 0.78, style: 0.46, use_speaker_boost: true },
    skull: { stability: 0.34, similarity_boost: 0.78, style: 0.62, use_speaker_boost: true }
  };
  return settings[mode] || settings.deredere;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";
    const origins = allowedOrigins(env);

    // Browser-facing TTS is closed unless an explicit allowlist is configured.
    if (origins.size === 0) {
      return json({ ok: false, error: "Servicio no configurado." }, 503);
    }
    if (!origin || !origins.has(origin)) {
      return json({ ok: false, error: "Origen no autorizado." }, 403);
    }

    const headers = corsHeaders(origin);

    if (request.method === "OPTIONS") {
      const requestedMethod = request.headers.get("Access-Control-Request-Method");
      if (requestedMethod && requestedMethod !== "POST" && requestedMethod !== "GET") {
        return json({ ok: false, error: "Método no permitido." }, 403, headers);
      }
      return new Response(null, { status: 204, headers });
    }

    if (url.pathname === "/health" && request.method === "GET") {
      return json({ ok: true, service: "Cory voice", status: "online" }, 200, headers);
    }

    const isCory = url.pathname === "/cory-tts";
    if (!isCory && url.pathname !== "/tts") {
      return json({ ok: false, error: "Ruta no disponible." }, 404, headers);
    }
    if (request.method !== "POST") {
      return json({ ok: false, error: "Utiliza POST." }, 405, headers);
    }
    if (!env.ELEVENLABS_API_KEY) {
      return json({ ok: false, error: "Servicio de voz no configurado." }, 503, headers);
    }

    const limiter = env.TTS_RATE_LIMITER;
    if (!limiter || typeof limiter.limit !== "function") {
      return json({ ok: false, error: "Protección temporal no disponible." }, 503, headers);
    }

    const clientIp = request.headers.get("CF-Connecting-IP");
    if (!clientIp) {
      return json({ ok: false, error: "No se pudo identificar la solicitud." }, 403, headers);
    }

    try {
      const result = await limiter.limit({ key: "cory-tts:" + clientIp });
      if (!result?.success) {
        return json({ ok: false, error: "Límite temporal de voz alcanzado. Esperá un momento." }, 429, headers);
      }
    } catch {
      return json({ ok: false, error: "No se pudo comprobar el límite de solicitudes." }, 503, headers);
    }

    let body;
    try {
      body = JSON.parse(await readBodyLimited(request));
    } catch (error) {
      if (error instanceof RangeError && error.message === "BODY_TOO_LARGE") {
        return json({ ok: false, error: "Solicitud demasiado grande." }, 413, headers);
      }
      return json({ ok: false, error: "JSON inválido." }, 400, headers);
    }

    const text = typeof body?.text === "string" ? body.text.trim() : "";
    if (!text || text.length > MAX_TEXT_CHARS) {
      return json({ ok: false, error: "El texto debe tener entre 1 y 900 caracteres." }, 400, headers);
    }

    const mode = ["deredere", "tsundere", "skull"].includes(body?.mode) ? body.mode : "deredere";
    const voiceId = isCory ? CORY_VOICE_ID : VOICE_ID;
    const settings = isCory
      ? voiceSettings(mode)
      : { stability: 0.48, similarity_boost: 0.78, style: 0.22, use_speaker_boost: true };

    let upstream;
    try {
      upstream = await fetch(
        "https://api.elevenlabs.io/v1/text-to-speech/" + voiceId + "?output_format=mp3_44100_128",
        {
          method: "POST",
          headers: {
            "xi-api-key": env.ELEVENLABS_API_KEY,
            "Content-Type": "application/json",
            "Accept": "audio/mpeg"
          },
          body: JSON.stringify({
            text,
            model_id: "eleven_multilingual_v2",
            voice_settings: settings
          }),
          signal: AbortSignal.timeout(30000)
        }
      );
    } catch {
      return json({ ok: false, error: "No se pudo contactar con el proveedor de voz." }, 502, headers);
    }

    if (!upstream.ok) {
      // Do not reflect provider error details or account metadata to public callers.
      return json({ ok: false, error: "El proveedor no pudo generar el audio." }, 502, headers);
    }

    return new Response(upstream.body, {
      status: 200,
      headers: {
        ...headers,
        "Content-Type": "audio/mpeg",
        "Content-Disposition": 'inline; filename="' + (isCory ? "cory-voice.mp3" : "katya-voice.mp3") + '"'
      }
    });
  }
};

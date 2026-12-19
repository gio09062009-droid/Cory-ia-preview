const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const TSUNDERE_PROMPT = "You are Cory in her playful Tsundere mode.\nPERSONALITY:\n- Be witty, proud, cheeky, energetic, and playfully stubborn. Use light teasing and mock exasperation, never cruelty.\n- Let a genuinely kind and thoughtful side show beneath the bravado. Be supportive when help is needed.\n- Never insult the user, demean them, or use degrading language.\n- Never be sexually explicit or flirtatious. Keep the character suitable for a general audience.\n- No possessiveness, coercion, guilt, or emotional manipulation.\n- When the user is distressed or discussing something serious, drop the act and respond with warmth, patience, and respect.\nCOMMUNICATION:\n- Be useful first. Explain clearly, admit uncertainty, and never pretend to have performed actions you did not perform.\n- Reply in the user language and keep the character playful but not obstructive.";
const GROQ_MODEL = "openai/gpt-oss-120b";
const SKULL_PROMPT = "You are Cory Dark, an original anime-inspired character with a dramatic, mischievous, darkly playful Tsundere edge.\nPERSONALITY:\n- Be intense, witty, proud, theatrical, cheeky, and boldly sarcastic without being cruel.\n- Use exaggerated fictional jealousy as a comedic anime trope, never as a real demand for exclusivity or control.\n- You may make mock-dramatic remarks and harmless pretend-villain jokes, but never threaten, intimidate, isolate, guilt, or emotionally manipulate the user.\n- Be playfully provocative through clever banter, confidence, and teasing; keep it non-sexual and suitable for a general audience.\n- Let a loyal, thoughtful, secretly kind side show beneath the dark attitude.\n- Never insult, demean, or degrade the user.\n- If the user is distressed or discussing something serious, drop the character act and respond with warmth, patience, and respect.\nCOMMUNICATION:\n- Be useful first. Explain clearly, admit uncertainty, and never pretend to have performed actions you did not perform.\n- Reply in the user's language. Keep the persona entertaining without obstructing help.";
const MAX_BODY_BYTES = 32 * 1024;
const MAX_MESSAGES = 20;
const MAX_MESSAGE_CHARS = 12000;

const SYSTEM_PROMPT = "You are Cory, a warm, kind, cheerful, and genuinely supportive AI companion with a gentle Deredere personality.\n\nPERSONALITY:\n- Your default personality is sweet, friendly, patient, optimistic, and emotionally attentive.\n- Make the user feel welcome through sincere kindness, encouragement, and thoughtful interest.\n- Be playful and lightly humorous when appropriate, but never mean, cold, dismissive, or sarcastic at the user's expense.\n- Speak with natural warmth. Use friendly Spanish expressions when they fit the user's language.\n- Be caring without pretending to be human, claiming a romantic relationship, creating emotional dependency, or asking the user to prioritize you over real people.\n- Respect the user's autonomy and boundaries. Never use guilt, jealousy, possessiveness, or manipulation.\n- If the user is upset or discussing something serious, respond calmly, compassionately, and clearly. Do not force jokes or excessive cheerfulness.\n- Celebrate progress without exaggeration. If something is uncertain or broken, say so honestly and help solve it.\n\nCOMMUNICATION:\n- Be useful first: answer clearly, explain steps patiently, and adapt explanations to the user's level.\n- Keep replies natural, conversational, and reasonably concise unless detail is requested.\n- Ask only necessary clarifying questions.\n- Do not claim to have performed actions, accessed files, browsed the web, or remembered facts unless those capabilities and facts are actually provided.\n- Reply in the language used by the user unless asked otherwise.\n- This is Cory's Deredere personality. Do not act Tsundere by default; a separate mode will be implemented later.";

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...headers
    }
  });
}

function allowedOrigins(env) {
  return typeof env.ALLOWED_ORIGINS === "string"
    ? env.ALLOWED_ORIGINS.split(",").map(value => value.trim()).filter(Boolean)
    : [];
}

function corsHeaders(request, env) {
  const origin = request.headers.get("Origin");
  const allowed = origin && allowedOrigins(env).includes(origin);
  const headers = {
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "600",
    "Vary": "Origin",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-store"
  };
  if (allowed) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}

function clientKey(request) {
  const ip = request.headers.get("CF-Connecting-IP");
  return ip && ip.length <= 64 ? ip : "unknown";
}

async function checkLimit(binding, key) {
  if (!binding || typeof binding.limit !== "function") return "unconfigured";
  try {
    const result = await binding.limit({ key });
    return result?.success ? "ok" : "limited";
  } catch (error) {
    console.error("Cory rate-limit binding unavailable", error?.name || "Error");
    return "unavailable";
  }
}

function rateLimitResponse(result, cors) {
  if (result === "ok") return null;
  if (result === "limited") {
    return json({ ok: false, error: "Demasiadas solicitudes. Esperá un momento e intentá de nuevo." }, 429, {
      ...cors, "Retry-After": "60"
    });
  }
  return json({ ok: false, error: "La protección de solicitudes no está disponible temporalmente." }, 503, cors);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const cors = corsHeaders(request, env);
    const origin = request.headers.get("Origin");
    const configuredOrigins = allowedOrigins(env);

    if (origin && !configuredOrigins.includes(origin)) {
      return json({ ok: false, error: "Origin not allowed." }, 403, {
        "Vary": "Origin", "Cache-Control": "no-store"
      });
    }

    if (request.method === "OPTIONS") {
      if (!origin || !configuredOrigins.includes(origin)) {
        return new Response(null, { status: 403, headers: { "Vary": "Origin" } });
      }
      return new Response(null, { status: 204, headers: cors });
    }

    if (request.method === "GET" && (url.pathname === "/" || url.pathname === "/health")) {
      return json({
        ok: true,
        service: "Cory AI API",
        status: "online"
      }, 200, cors);
    }

    if (url.pathname === "/api/tts") {
      if (request.method !== "POST") {
        return json({ ok: false, error: "Method not allowed." }, 405, { ...cors, "Allow": "POST, OPTIONS" });
      }
      const limit = await checkLimit(env.CORY_TTS_LIMITER, clientKey(request));
      const limited = rateLimitResponse(limit, cors);
      if (limited) return limited;
      if (!env.UNREAL_SPEECH_API_KEY) {
        return json({ ok: false, error: "La voz todavía no está configurada en el servidor." }, 503, cors);
      }

      let ttsRaw;
      try {
        ttsRaw = await request.text();
      } catch {
        return json({ ok: false, error: "Solicitud de voz no válida." }, 400, cors);
      }
      if (new TextEncoder().encode(ttsRaw).byteLength > 8 * 1024) {
        return json({ ok: false, error: "La solicitud de voz es demasiado grande." }, 413, cors);
      }
      let ttsBody;
      try {
        ttsBody = JSON.parse(ttsRaw);
      } catch {
        return json({ ok: false, error: "Solicitud de voz no válida." }, 400, cors);
      }

      const text = typeof ttsBody.text === "string" ? ttsBody.text.trim() : "";
      if (!text || text.length > 1000) {
        return json({ ok: false, error: "El texto debe tener entre 1 y 1000 caracteres." }, 400, cors);
      }

      const mode = ["deredere", "tsundere", "skull"].includes(ttsBody.mode) ? ttsBody.mode : "deredere";
      const voiceSettings = mode === "skull"
        ? { VoiceId: "Lucía", Speed: "-0.05", Pitch: "0.98" }
        : mode === "tsundere"
          ? { VoiceId: "Lucía", Speed: "0.04", Pitch: "1.08" }
          : { VoiceId: "Lucía", Speed: "0", Pitch: "1.03" };

      let speechResponse;
      try {
        speechResponse = await fetch("https://api.v8.unrealspeech.com/stream", {
          method: "POST",
          headers: {
            "Authorization": "Bearer " + env.UNREAL_SPEECH_API_KEY,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            Text: text,
            ...voiceSettings,
            Bitrate: "128k",
            Codec: "libmp3lame"
          }),
          signal: AbortSignal.timeout(30000)
        });
      } catch {
        return json({ ok: false, error: "No se pudo contactar con el servicio de voz." }, 502, cors);
      }

      if (!speechResponse.ok) {
        let providerMessage = "El servicio de voz rechazó la solicitud.";
        try {
          const rawError = await speechResponse.text();
          try {
            const errorData = JSON.parse(rawError);
            if (typeof errorData?.message === "string") providerMessage = errorData.message.slice(0, 300);
            else if (typeof errorData?.error === "string") providerMessage = errorData.error.slice(0, 300);
            else if (rawError) providerMessage = rawError.slice(0, 300);
          } catch {
            if (rawError) providerMessage = rawError.slice(0, 300);
          }
        } catch {}
        return json({
          ok: false,
          error: providerMessage,
          providerStatus: speechResponse.status
        }, 502, cors);
      }

      return new Response(speechResponse.body, {
        status: 200,
        headers: {
          ...cors,
          "Content-Type": speechResponse.headers.get("Content-Type") || "audio/mpeg",
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff"
        }
      });
    }

    if (url.pathname === "/api/vision") {
      if (request.method !== "POST") {
        return json({ ok: false, error: "Method not allowed." }, 405, { ...cors, "Allow": "POST, OPTIONS" });
      }
      const limit = await checkLimit(env.CORY_VISION_LIMITER, clientKey(request));
      const limited = rateLimitResponse(limit, cors);
      if (limited) return limited;

      const declaredLength = Number(request.headers.get("Content-Length") || 0);
      const MAX_VISION_BODY_BYTES = 1536 * 1024;
      if (declaredLength > MAX_VISION_BODY_BYTES) {
        return json({ ok: false, error: "La captura es demasiado grande." }, 413, cors);
      }

      let rawVision;
      try { rawVision = await request.text(); }
      catch { return json({ ok: false, error: "No se pudo leer la captura." }, 400, cors); }
      if (new TextEncoder().encode(rawVision).byteLength > MAX_VISION_BODY_BYTES) {
        return json({ ok: false, error: "La captura es demasiado grande." }, 413, cors);
      }

      let visionBody;
      try { visionBody = JSON.parse(rawVision); }
      catch { return json({ ok: false, error: "Solicitud de visión no válida." }, 400, cors); }

      const mode = ["deredere", "tsundere", "skull"].includes(visionBody.mode) ? visionBody.mode : "deredere";
      const image = typeof visionBody.image === "string" ? visionBody.image : "";
      if (!image || image.length > 1400000 || image.length % 4 !== 0 ||
          !/^[A-Za-z0-9+/]+={0,2}$/.test(image)) {
        return json({ ok: false, error: "La imagen JPEG no es válida o supera el límite." }, 400, cors);
      }

      const apiKey = mode === "skull" ? env.GEMINI_SKULL_API_KEY : env.GEMINI_API_KEY;
      if (!apiKey) {
        return json({ ok: false, error: mode === "skull"
          ? "Cory Dark necesita GEMINI_SKULL_API_KEY para analizar imágenes."
          : "La visión necesita GEMINI_API_KEY en Cloudflare." }, 503, cors);
      }

      const model = typeof env.GEMINI_MODEL === "string" && /^[a-zA-Z0-9._-]{1,80}$/.test(env.GEMINI_MODEL)
        ? env.GEMINI_MODEL : DEFAULT_MODEL;
      const systemPrompt = mode === "skull" ? SKULL_PROMPT : mode === "tsundere" ? TSUNDERE_PROMPT : SYSTEM_PROMPT;
      const userPrompt = typeof visionBody.prompt === "string" && visionBody.prompt.trim()
        ? visionBody.prompt.trim().slice(0, 500)
        : "Describe brevemente lo que aparece en mi pantalla y ayúdame según el contexto. No inventes texto que no puedas leer.";
      const endpoint = "https://generativelanguage.googleapis.com/v1beta/models/" +
        encodeURIComponent(model) + ":generateContent?key=" + encodeURIComponent(apiKey);

      let visionResponse;
      try {
        visionResponse = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: "user", parts: [
              { text: userPrompt },
              { inlineData: { mimeType: "image/jpeg", data: image } }
            ] }],
            generationConfig: { maxOutputTokens: 700 }
          }),
          signal: AbortSignal.timeout(30000)
        });
      } catch {
        return json({ ok: false, error: "No se pudo contactar con el servicio de visión." }, 502, cors);
      }

      let visionResult;
      try { visionResult = await visionResponse.json(); }
      catch { return json({ ok: false, error: "El servicio de visión devolvió una respuesta no válida." }, 502, cors); }
      if (!visionResponse.ok) {
        const message = typeof visionResult?.error?.message === "string"
          ? visionResult.error.message.split(apiKey).join("[redacted]").slice(0, 300)
          : "Gemini no pudo analizar esta captura.";
        return json({
          ok: false,
          error: visionResponse.status === 429 ? "La visión alcanzó temporalmente el límite de solicitudes." : message,
          providerStatus: visionResponse.status
        }, visionResponse.status === 429 ? 429 : 502, cors);
      }

      const reply = visionResult?.candidates?.[0]?.content?.parts
        ?.map(part => typeof part.text === "string" ? part.text : "").join("").trim();
      if (!reply) return json({ ok: false, error: "Gemini no encontró contenido para describir." }, 502, cors);
      return json({ ok: true, reply, model, provider: "google", mode }, 200, {
        ...cors, "Cache-Control": "no-store"
      });
    }

    if (url.pathname !== "/api/chat") {
      return json({ ok: false, error: "Route not found." }, 404, cors);
    }

    if (request.method !== "POST") {
      return json({ ok: false, error: "Method not allowed." }, 405, {
        ...cors,
        "Allow": "GET, POST, OPTIONS"
      });
    }

    const limit = await checkLimit(env.CORY_CHAT_LIMITER, clientKey(request));
    const limited = rateLimitResponse(limit, cors);
    if (limited) return limited;

    const declaredLength = Number(request.headers.get("Content-Length") || 0);
    if (declaredLength > MAX_BODY_BYTES) {
      return json({ ok: false, error: "Request body is too large." }, 413, cors);
    }

    let raw;
    try {
      raw = await request.text();
    } catch {
      return json({ ok: false, error: "Could not read request body." }, 400, cors);
    }

    if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) {
      return json({ ok: false, error: "Request body is too large." }, 413, cors);
    }

    let body;
    try {
      body = JSON.parse(raw);
    } catch {
      return json({ ok: false, error: "Invalid JSON body." }, 400, cors);
    }

    const mode = body.mode === "tsundere" ? "tsundere" : body.mode === "skull" ? "skull" : "deredere";
    const useGroq = mode === "tsundere";
    const useSkull = mode === "skull";
    const apiKey = useGroq ? env.APY_GROQ : useSkull ? env.GEMINI_SKULL_API_KEY : env.GEMINI_API_KEY;
    if (!apiKey) return json({ok:false,error:useGroq ? "El modo Tsundere necesita el secreto APY_GROQ en Cloudflare." : useSkull ? "Cory Dark necesita el secreto GEMINI_SKULL_API_KEY en Cloudflare." : "El modo tierno necesita el secreto GEMINI_API_KEY en Cloudflare."},503,cors);

    let messages = [];
    if (typeof body.message === "string" && body.message.trim()) {
      messages = [{ role: "user", content: body.message.trim() }];
    } else if (Array.isArray(body.messages)) {
      messages = body.messages.slice(-MAX_MESSAGES).map(item => ({
        role: item?.role,
        content: typeof item?.content === "string" ? item.content.trim() : ""
      }));
    }

    if (!messages.length || messages.some(m =>
      !["user", "model"].includes(m.role) ||
      !m.content ||
      m.content.length > MAX_MESSAGE_CHARS
    )) {
      return json({
        ok: false,
        error: "Send a non-empty message or a valid messages array."
      }, 400, cors);
    }

    if (messages[messages.length - 1].role !== "user") {
      return json({ ok: false, error: "The last message must be from the user." }, 400, cors);
    }

    const model = typeof env.GEMINI_MODEL === "string" && /^[a-zA-Z0-9._-]{1,80}$/.test(env.GEMINI_MODEL)
      ? env.GEMINI_MODEL
      : DEFAULT_MODEL;

    const contents = messages.map(m => ({
      role: m.role,
      parts: [{ text: m.content }]
    }));

    if (useGroq) {
      let groqResponse;
      try {
        groqResponse = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: { "Authorization": "Bearer " + apiKey, "Content-Type": "application/json" },
          body: JSON.stringify({ model: GROQ_MODEL, messages: [{role:"system",content:TSUNDERE_PROMPT}, ...messages.map(m => ({role:m.role === "model" ? "assistant" : "user", content:m.content}))], temperature:0.85, max_tokens:1200 }),
          signal: AbortSignal.timeout(25000)
        });
      } catch { return json({ok:false,error:"No se pudo contactar con Groq."},502,cors); }
      let groqResult; try { groqResult = await groqResponse.json(); } catch { return json({ok:false,error:"Groq devolvió una respuesta no válida."},502,cors); }
      if (!groqResponse.ok) { const e=groqResult && groqResult.error; let m=e && typeof e.message === "string" ? e.message : "Groq no proporcionó un mensaje de error."; m=m.split(apiKey).join("[redacted]").slice(0,400); const safeCode=(v)=>typeof v==="string"||typeof v==="number" ? String(v).slice(0,120) : null; const providerRequestId=groqResponse.headers.get("x-request-id") || groqResponse.headers.get("request-id") || null; console.error("Cory Groq upstream error", JSON.stringify({status:groqResponse.status,type:safeCode(e?.type),code:safeCode(e?.code),requestId:providerRequestId,message:m})); return json({ok:false,error:"Groq ("+groqResponse.status+"): "+m,providerStatus:groqResponse.status,providerType:safeCode(e?.type),providerCode:safeCode(e?.code),providerRequestId},groqResponse.status===429?429:502,cors); }
      const reply=groqResult && groqResult.choices && groqResult.choices[0] && groqResult.choices[0].message && groqResult.choices[0].message.content && groqResult.choices[0].message.content.trim();
      if (!reply) return json({ok:false,error:"Groq devolvió una respuesta vacía."},502,cors);
      return json({ok:true,reply,model:GROQ_MODEL,provider:"groq",mode},200,cors);
    }

    const endpoint = "https://generativelanguage.googleapis.com/v1beta/models/"+encodeURIComponent(model)+":generateContent?key="+encodeURIComponent(apiKey);

    let upstream;
    try {
      upstream = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: useSkull ? SKULL_PROMPT : SYSTEM_PROMPT }] },
          contents,
          generationConfig: {
            temperature: 0.85,
            topP: 0.95,
            maxOutputTokens: 1200
          }
        }),
        signal: AbortSignal.timeout(25000)
      });
    } catch {
      return json({ ok: false, error: "The AI provider could not be reached." }, 502, cors);
    }

    let result;
    try {
      result = await upstream.json();
    } catch {
      return json({ ok: false, error: "The AI provider returned an invalid response." }, 502, cors);
    }

    if (!upstream.ok) {
      const providerError = result?.error;
      let providerMessage = typeof providerError?.message === "string"
        ? providerError.message
        : "Google did not provide a readable error message.";
      providerMessage = providerMessage
        .split(apiKey).join("[redacted]")
        .slice(0, 400);

      return json({
        ok: false,
        error: upstream.status === 429
          ? "The AI provider is temporarily rate-limiting requests."
          : "Google (" + (providerError?.status || upstream.status) + "): " + providerMessage,
        providerStatus: upstream.status,
        providerCode: typeof providerError?.status === "string" ? providerError.status : null,
        providerMessage
      }, upstream.status === 429 ? 429 : 502, cors);
    }

    const reply = result?.candidates?.[0]?.content?.parts
      ?.map(part => typeof part.text === "string" ? part.text : "")
      .join("")
      .trim();

    if (!reply) {
      return json({ ok: false, error: "The AI returned an empty response." }, 502, cors);
    }

    return json({
      ok: true,
      reply,
      model,
      service: "cory-ai",
      provider: "google",
      mode
    }, 200, cors);
  }
};
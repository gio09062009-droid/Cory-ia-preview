# Cory Shield — configuración pendiente antes de desplegar el Worker

Esta rama ahora parte del código del Worker que estaba desplegado en Cloudflare al 19-12-2026, no del archivo antiguo del Preview. La copia anterior también se conserva en `backups/security-prep-2026-12-19-worker.js`; el snapshot del Worker desplegado se conserva en `backups/security-prep-2026-12-19-deployed-cory-ai-api.js`.

**No desplegar el Worker hasta completar las variables, bindings y pruebas.**

## 1. CORS: variable obligatoria

En Cloudflare > Workers & Pages > cory-ai-api > Settings > Variables and Secrets, crear una variable de texto llamada `ALLOWED_ORIGINS` con los orígenes exactos separados por comas (sin rutas ni barras finales):

- `https://gio09062009-droid.github.io`
- `https://security-cory-shield-2026121.cory-ai-preview.pages.dev`

No usar `*`. El origen de producción y el alias estable de esta rama de pruebas deben estar autorizados explícitamente. No agregar URLs hash de despliegues anteriores: cambian con cada publicación. Las solicitudes navegador con un origen no incluido reciben 403. Las solicitudes servidor-a-servidor sin cabecera Origin siguen permitidas. Si el valor no está configurado, el código rechaza los orígenes de navegador (modo seguro).

## 2. Rate Limiting bindings obligatorios

Crear tres Rate Limiting bindings en el Worker con estos nombres exactos:

| Binding | Límite sugerido | Ventana |
|---|---:|---:|
| CORY_CHAT_LIMITER | 10 | 60 segundos |
| CORY_VISION_LIMITER | 5 | 60 segundos |
| CORY_TTS_LIMITER | 20 | 60 segundos |

El código usa la IP de conexión como clave. Si falta un binding o Cloudflare no puede consultarlo, la ruta protegida responde 503 en lugar de procesar solicitudes sin límite.

**Nota importante:** el Rate Limiting de Workers es aproximado y local a cada ubicación de Cloudflare; no es una barrera global exacta ni sustituye protección DDoS/WAF. Los umbrales deben ajustarse tras observar el uso legítimo.

## 3. CSP y cabeceras del sitio

El archivo `_headers` añade CSP, anti-iframe, MIME sniffing, política de referencia, permisos y HSTS para los archivos estáticos del sitio. Cloudflare documenta que `_headers` no modifica respuestas generadas por Pages Functions/Workers; por eso las respuestas API también reciben `Cache-Control: no-store` y `X-Content-Type-Options: nosniff` desde el código del Worker.

## 4. Aislamiento del Preview

El `index.html` de esta rama apunta a `https://cory-ai-api-security-test.gio09062009.workers.dev` tanto para chat como para voz (`/api/tts`). Ese Worker es un sandbox: prueba controles y límites, pero responde `501` en rutas de proveedor y no llama a Gemini ni a servicios TTS. No cambiar esas URLs a los Workers de producción durante las pruebas de seguridad. La voz y el chat reales se validarán por separado después de preparar una versión candidata con bindings y secretos preservados.

## 5. Pruebas obligatorias antes de producción

- El sitio carga avatar LivLiv, chat y voz.
- La URL exacta del Preview funciona y su origen está permitido.
- Origen no permitido recibe 403; preflight permitido recibe 204.
- Cada ruta limitada responde 429 al superar su umbral.
- Sin binding, las rutas protegidas responden 503.
- /health no revela nombres de modelos, secretos ni indicadores internos.
- Los mensajes del historial se renderizan como texto, no como HTML.
- Revisar en navegador la consola y la pestaña Network.
- Confirmar que el rate limit no afecta a usuarios normales con varias solicitudes simultáneas.

No guardar secretos en GitHub ni en este archivo. Los secretos existentes permanecen configurados directamente en Cloudflare.

## 6. Pruebas automáticas en GitHub Actions

El workflow `.github/workflows/cory-shield-security.yml` se ejecuta al actualizar esta rama o manualmente desde GitHub Actions. Sólo apunta al Worker sandbox `cory-ai-api-security-test`; no usa claves de proveedores y no llama a Gemini ni a servicios TTS.

Comprueba:

- `/health`: respuesta saludable y sin campos de modelo/proveedor/configuración interna.
- CORS: preflight permitido (`204`) y orígenes no autorizados (`403`).
- Tamaño de cuerpo: solicitudes de chat superiores a 8 KiB (`413`).
- Rate limiting: ráfagas independientes en chat, visión y TTS. Registra `429` cuando aparece; si un binding no produce `429` en una ejecución, lo marca como inconcluso porque los contadores son aproximados y locales a cada ubicación. La suite exige observar al menos un `429` entre los tres bindings.

Una ejecución exitosa de GitHub Actions ([run 50505129417](https://github.com/gio09062009-droid/Cory-ia-preview/actions/runs/50505129417)) observó respuestas `429` en los tres limitadores. Una ejecución posterior no observó `429` en TTS, pese a pasar el resto de comprobaciones; por eso el workflow distingue ahora entre fallo real e inconclusión del rate limit aproximado.

Importante: los límites de Workers son aproximados y locales a cada ubicación de Cloudflare. Las pruebas CI verifican que se produzca throttling en el sandbox, pero no demuestran un límite global estricto ni sustituyen una prueba de carga controlada o una revisión de WAF/DDoS.



## 7. TTS Worker hardening candidate (not deployed)

The file `cory-tts-worker-security-candidate.js` is a review candidate only. It has **not** been uploaded to `katia-elevenlabs-tts` and does not change the live voice service. Its mocked runtime tests live in `tests/tts-worker-security.test.mjs`; these replace outbound `fetch` with a local stub and never contact ElevenLabs or spend credits.

Changes proposed for a controlled rollout:

- Exact origin allowlist from `ALLOWED_ORIGINS`; no wildcard or broad Pages-subdomain regex.
- Minimal `/health` response without revealing whether the provider key exists.
- Required `TTS_RATE_LIMITER` binding and fail-closed behavior if it is absent or errors.
- Request body bounded while streaming (8 KiB), rather than reading an unbounded body before checking its size.
- Per-client key from Cloudflare's `CF-Connecting-IP`; missing client IP is rejected.
- Provider error details are not reflected to public callers.
- Provider key remains a Cloudflare secret binding, never a source-code value.

Before deployment, create the `TTS_RATE_LIMITER` binding and set `ALLOWED_ORIGINS` to the exact browser origins, including the stable security Preview origin and the production GitHub Pages origin. Keep the existing `CHAT_RATE_LIMITER` binding until a verified cutover; do not remove it prematurely.

### Edge/WAF limitation

Both current Workers are exposed on `workers.dev`. Cloudflare documents `workers.dev` as a Free-website-style hostname intended for personal or hobby projects and recommends a Worker Route or Custom Domain for production workloads. Zone WAF custom rules and zone rate-limiting rules require traffic to pass through a hostname in a Cloudflare zone; they cannot simply be attached to a `workers.dev` URL. A future WAF layer therefore requires a domain/zone controlled by the project owner and a planned custom-domain or route migration. Do not change DNS or routing as part of this security branch.

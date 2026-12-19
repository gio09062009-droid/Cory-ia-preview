# Cory Shield — configuración pendiente antes de desplegar el Worker

Esta rama prepara cambios defensivos. No desplegar el Worker hasta completar los bindings y los orígenes permitidos.

## 1. CORS: variable obligatoria

En Cloudflare > Workers & Pages > cory-ai-api > Settings > Variables and Secrets, crear/actualizar la variable de texto `ALLOWED_ORIGINS` con los orígenes exactos, separados por comas y sin rutas. Incluir el dominio canónico de Cory y el dominio exacto del Preview que se vaya a probar. No usar `*`.

La API rechaza solicitudes de navegador si el origen no está en la lista. Las solicitudes servidor-a-servidor sin cabecera Origin siguen permitidas.

## 2. Rate Limiting bindings obligatorios

Crear tres Rate Limiting bindings en el Worker con estos nombres exactos:

| Binding | Límite sugerido | Ventana |
|---|---:|---:|
| CORY_CHAT_LIMITER | 10 | 60 segundos |
| CORY_VISION_LIMITER | 5 | 60 segundos |
| CORY_TTS_LIMITER | 20 | 60 segundos |

El código usa la IP de conexión como clave. Si falta un binding o Cloudflare no puede consultarlo, la ruta protegida responde 503 de forma segura en lugar de procesar solicitudes sin límite. Ajustar los límites tras observar el uso real.

## 3. CSP y cabeceras del sitio

El archivo `_headers` añade CSP, anti-iframe, MIME sniffing, política de referencia, permisos y HSTS. La CSP conserva los orígenes que el sitio usa actualmente para LivLiv, la API y la voz. Si se añade otro proveedor legítimo, revisar y ampliar la política de forma específica.

## 4. Pruebas obligatorias antes de producción

- El sitio carga avatar LivLiv, chat y voz.
- La URL exacta del Preview funciona y su origen está permitido.
- Origen no permitido recibe 403; preflight permitido recibe 204.
- Cada ruta limitada responde 429 al superar su umbral.
- Sin binding, las rutas protegidas responden 503.
- /health no revela nombres de modelos, secretos ni indicadores internos.
- Los mensajes del historial se renderizan como texto, no como HTML.
- Revisar en navegador la consola y la pestaña Network.

No guardar secretos en GitHub ni en este archivo. Configurar los secretos existentes directamente en Cloudflare.

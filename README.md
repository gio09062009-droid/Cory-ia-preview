# Cory AI

Primera versión web de Cory AI, construida con HTML, CSS y JavaScript sin dependencias ni proceso de compilación.

## Incluye
- Chat conectado al Worker de Cory AI.
- Historial guardado localmente en este dispositivo.
- Personalidad Deredere (Gemini), modo Tsundere (Groq) y modo Cory Dark (Gemini con `GEMINI_SKULL_API_KEY`), con prompts independientes.
- Tema oscuro y claro.
- Lectura de respuestas con la voz disponible en el navegador.
- Notificaciones del navegador durante una sesión de 15 minutos. La página debe seguir abierta; no son notificaciones push en segundo plano.
- Diseño adaptable a teléfonos y computadoras.
- Caché básica de la interfaz y de la imagen de fondo para uso sin conexión.

## Imagen de fondo
La imagen actual está guardada en:
`assets/file_0000000063e88212bc6dd4e89c310c31.png`

El CSS y el service worker usan esa misma ruta. Si se reemplaza la imagen, hay que actualizar ambas referencias.

## API
La interfaz usa el Worker:
`https://cory-ai-api.gio09062009.workers.dev`

Las claves `GEMINI_API_KEY`, `APY_GROQ` y `GEMINI_SKULL_API_KEY` permanecen como secretos en Cloudflare y no deben incluirse en los archivos públicos. El código fuente mantenido del Worker está en `worker.js`. Antes de esta implementación se guardó el original en `backups/worker-cory-ai-api-original-2026-12-15.js`; también se conserva una copia de la versión Cory Dark.

## Publicar con GitHub Pages
La rama principal es `main`. En GitHub:
1. Abrí Settings → Pages.
2. En Build and deployment, elegí Deploy from a branch.
3. Elegí `main` y la carpeta `/ (root)`.
4. Guardá y esperá a que GitHub publique la página.

## Límites conocidos
- El modo flotante está reservado para una futura versión.
- Las notificaciones solo funcionan mientras el navegador mantiene la página activa; el sistema puede suspenderlas.
- La voz depende de las voces que ofrezca el dispositivo.

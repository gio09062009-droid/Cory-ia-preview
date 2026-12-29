const CACHE_NAME = "nakano-ai-yotsuba-v1";
const APP_FILES = ["./", "./index.html", "./manifest.webmanifest", "./assets/file_0000000063e88212bc6dd4e89c310c31.png", "./assets/IMG-20261229-WA0056.jpg", "./assets/livliv/1215-1074c5.livliv", "./assets/livliv/Yotsuba-Nakano.livliv"];
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || event.request.method !== "GET") return;
  event.respondWith(fetch(event.request).then(response => {
    const copy = response.clone();
    caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy));
    return response;
  }).catch(() => caches.match(event.request).then(cached => cached || caches.match("./index.html"))));
});
// Service worker mínimo de VitalSync.
// Único objetivo: habilitar la instalación como PWA (Chrome/Android exige un SW
// con manejador de 'fetch'). NO cachea NADA.
//
// Antes cacheábamos /_next/static/* con estrategia cache-first asumiendo que los
// chunks con hash son inmutables y seguros de cachear. En la práctica eso dejaba
// caches obsoletos/corruptos por origen (cada subdominio de tenant es su propio
// origen) y provocaba `net::ERR_FAILED` → ChunkLoadError al cargar chunks tras un
// deploy. La red directa elimina por completo esa clase de fallo.

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // Borra TODOS los caches de versiones anteriores del SW (incluido el viejo
      // "vitalsync-static-v1" que causaba ChunkLoadError). Auto-sana a los
      // clientes que aún tengan el SW antiguo en cuanto actualicen.
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

// Manejador 'fetch' requerido para que el navegador considere la app instalable.
// No interceptamos: al no llamar a respondWith, todo va a la red normal.
self.addEventListener("fetch", () => {});

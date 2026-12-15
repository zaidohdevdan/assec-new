const CACHE_NAME = "assec-pwa-cache-v6";
const OFFLINE_URL = "/offline.html";

// Assets to pre-cache during install
const PRECACHE_ASSETS = [
  OFFLINE_URL,
  "/pwa-icon-192.png",
  "/logo-transparent.webp",
];

// Pre-cache offline assets during install
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(PRECACHE_ASSETS);
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cache) => {
          if (cache !== CACHE_NAME) {
            console.log("Service Worker: Clearing Old Cache", cache);
            return caches.delete(cache);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

/**
 * Stale-while-revalidate helper:
 * Returns cached version immediately, then updates the cache in background.
 */
async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE_NAME);
  const cachedResponse = await cache.match(request);

  // Always fetch in background to update cache
  const fetchPromise = fetch(request)
    .then((networkResponse) => {
      if (networkResponse.ok) {
        cache.put(request, networkResponse.clone());
      }
      return networkResponse;
    })
    .catch(() => cachedResponse || Response.error());

  // Return cached version immediately if available, otherwise wait for network
  return cachedResponse || fetchPromise;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Only handle same-origin GET requests; never intercept localhost, /api/, or external domains (e.g., VLibras)
  if (
    request.method !== "GET" ||
    url.hostname === "localhost" ||
    url.hostname === "127.0.0.1" ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith("/api/")
  ) {
    return;
  }

  // 1. Navigation requests — network-first, fallback to offline page
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => (await caches.match(OFFLINE_URL)) || Response.error())
    );
    return;
  }

  // 2. Static assets (JS/CSS bundles) — cache-first (immutable, hashed filenames)
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response.ok) {
            const responseClone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, responseClone));
          }
          return response;
        });
      })
    );
    return;
  }

  // 3. Images — stale-while-revalidate (show cached, refresh in background)
  if (request.destination === "image") {
    event.respondWith(staleWhileRevalidate(request));
    return;
  }

  // 4. Fonts — cache-first (rarely change)
  if (request.destination === "font") {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response.ok) {
            const responseClone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, responseClone));
          }
          return response;
        });
      })
    );
    return;
  }

  // 5. Everything else (same-origin GET) — network-first, fallback to cache
  event.respondWith(
    fetch(request).catch(async () => (await caches.match(request)) || Response.error())
  );
});

self.addEventListener("push", (event) => {
  if (!event.data) return;

  let data = { title: "ASSEC Ceará", body: "Você tem uma nova atualização no portal.", url: "/portal" };
  try {
    const parsed = event.data.json();
    data = {
      title: typeof parsed?.title === "string" ? parsed.title : data.title,
      body: typeof parsed?.body === "string" ? parsed.body : data.body,
      url: typeof parsed?.url === "string" && /^\/(?!\/)/.test(parsed.url) ? parsed.url : "/portal",
    };
  } catch {
    const text = event.data.text();
    if (text) data.body = text;
  }

  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: "/pwa-icon-192.png",
      badge: "/pwa-icon-192.png",
      data: { url: data.url },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const rawUrl = event.notification?.data?.url;
  const targetUrl = typeof rawUrl === "string" && /^\/(?!\/)/.test(rawUrl) ? rawUrl : "/portal";

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ("focus" in client) {
          client.navigate?.(targetUrl);
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});

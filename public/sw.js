const CACHE = "sh1tp0st3r-shell-v20";
const SHELL = [
  "/",
  "/index.html",
  "/css/app.css",
  "/js/app.js",
  "/js/storage.js",
  "/js/drive.js",
  "/js/chat-fx.js",
  "/js/voice-match.js",
  "/js/voice-map.js",
  "/js/twitter-card.js",
  "/js/secret-message.js",
  "/js/super-upvote.js",
  "/js/tabs.js",
  "/js/disqus-auth.js",
  "/js/disqus-accounts.js",
  "/js/hosts.js",
  "/js/blocked-nav.js",
  "/js/composer-tools.js",
  "/js/suno-player.js",
  "/js/audio-unlock.js",
  "/js/browse-nav.js",
  "/js/nav-url.js",
  "/js/ad-removal.js",
  "/js/disqus-autologin.js",
  "/js/disqus-frame.js",
  "/manifest.json",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/inject/sh1tp0st3r-inject.js",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.startsWith("/proxy") || url.pathname.startsWith("/api/")) return;
  if (event.request.headers.get("range")) {
    event.respondWith(fetch(event.request));
    return;
  }
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});

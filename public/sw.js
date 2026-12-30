const SHELL = "opi-shell-v1"
const DECK = "opi-deck-v1"
const SHELL_URLS = ["/", "/favicon.png", "/favicon.ico", "/sketch-flicker.jpg", "/__grok/icon-180.png", "/__grok/icon-192.png", "/__grok/icon-512.png"]

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL).then((cache) => cache.addAll(SHELL_URLS)).then(() => self.skipWaiting()),
  )
})

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== SHELL && key !== DECK).map((key) => caches.delete(key))),
    ).then(() => self.clients.claim()),
  )
})

async function cacheUrls(urls) {
  const cache = await caches.open(DECK)
  await Promise.all(
    urls.map(async (url) => {
      try {
        const response = await fetch(url, { mode: "cors", credentials: "omit" })
        if (response.ok) await cache.put(url, response)
      } catch {
        /* a single recording can fail without dropping the rest of the deck */
      }
    }),
  )
}

self.addEventListener("message", (event) => {
  if (event.data?.type === "CACHE_DECK" && Array.isArray(event.data.urls)) {
    event.waitUntil(cacheUrls(event.data.urls))
  }
})

self.addEventListener("fetch", (event) => {
  const request = event.request
  if (request.method !== "GET" || request.headers.has("range")) return
  const url = new URL(request.url)
  const media = url.hostname === "upload.wikimedia.org" || url.hostname === "thumb.wikimedia.org"
  const shell = url.origin === self.location.origin

  if (!media && !shell) return

  event.respondWith(
    caches.open(media ? DECK : SHELL).then(async (cache) => {
      const cached = await cache.match(request)
      if (cached && media) return cached
      try {
        const response = await fetch(request)
        if (response.ok && (media || SHELL_URLS.includes(url.pathname))) {
          cache.put(request, response.clone())
        }
        return response
      } catch (error) {
        if (cached) return cached
        if (request.mode === "navigate") {
          const fallback = await caches.match("/")
          if (fallback) return fallback
        }
        throw error
      }
    }),
  )
})

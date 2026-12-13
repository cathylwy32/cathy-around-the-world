/* Conservative service worker: instant repeat opens on phones without
   ever serving stale app code or cached sync data.
   - /api/* : network only, never cached (sharing/weather/FX stay live)
   - navigations: network first, cached home only as offline fallback
   - hashed static assets + sticker/icon images: cache first (immutable
     or versioned by the cache name below; bump it to purge) */
const CACHE = 'cathy-world-v2'
const PRECACHE = ['/', '/icons/icon-192-v2.png', '/icons/icon-512-v2.png', '/icons/apple-touch-icon-v2.png']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/')) return // network only

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone()
          caches.open(CACHE).then((cache) => cache.put('/', copy))
          return response
        })
        .catch(() => caches.match('/')),
    )
    return
  }

  const cacheable =
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/stickers/') ||
    url.pathname.startsWith('/icons/')
  if (!cacheable) return
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached
      return fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone()
          caches.open(CACHE).then((cache) => cache.put(request, copy))
        }
        return response
      })
    }),
  )
})

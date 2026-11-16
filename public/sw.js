// Service worker: app-shell uit cache, API altijd live.
const CACHE = 'll27-v38'
const SHELL = ['/', '/index.html', '/app.js', '/styles.css', '/manifest.webmanifest', '/logo.svg', '/icon-192.png', '/icon-180.png', '/artist-info.json', '/plattegrond-2026.jpg']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/auth/')) return

  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone()
            caches.open(CACHE).then((cache) => cache.put(request, copy))
          }
          return response
        })
        .catch(() => cached)
      return cached || network
    }),
  )
})

// Tik op een tip- of startmelding: breng de app naar voren en open de act.
// Staat de app nog niet open, dan opent hij gewoon op het dashboard.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const actId = (event.notification.data && event.notification.data.actId) || null
  event.waitUntil(
    (async () => {
      const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const client of open) {
        if ('focus' in client) {
          if (actId) client.postMessage({ type: 'open-act', actId })
          return client.focus()
        }
      }
      return self.clients.openWindow('/')
    })(),
  )
})

// Service worker: app-shell uit cache, API altijd live.
const CACHE = 'll27-v150'
const SHELL = ['/', '/index.html', '/app.js', '/queue.js', '/leave.js', '/home-plan.js', '/trains.js', '/program-news.js', '/wishes.js', '/calibration.js', '/act-status.js', '/packing.js', '/packing-view.js', '/walkclock.js', '/gpx.js', '/geofix.js', '/spots.js', '/tickets.js', '/ics.js', '/places.js', '/dayplan.js', '/day-timeline-view.js', '/weather.js', '/weather-card.js', '/weather-outfit.js', '/weather-chart.js', '/styles.css', '/manifest.webmanifest', '/logo.svg', '/icon-192.png', '/icon-180.png', '/artist-info.json', '/plattegrond-2026.jpg']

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

// De app zelf (html, js, css) halen we eerst van het netwerk. Serveerden we die
// uit de cache, dan bleef een oude versie op je telefoon staan tot de volgende
// start: je zag dan bijvoorbeeld een terugknop of telling nog niet. Lukt het
// netwerk niet binnen twee seconden, dan valt hij terug op de cache, zodat de
// app op het terrein zonder bereik gewoon opent. Beelden en data mogen meteen
// uit de cache komen.
const SHELL_PATHS = ['/', '/index.html', '/app.js', '/queue.js', '/leave.js', '/home-plan.js', '/trains.js', '/program-news.js', '/wishes.js', '/calibration.js', '/act-status.js', '/packing-view.js', '/walkclock.js', '/gpx.js', '/geofix.js', '/spots.js', '/tickets.js', '/ics.js', '/places.js', '/dayplan.js', '/day-timeline-view.js', '/weather.js', '/weather-card.js', '/weather-outfit.js', '/weather-chart.js', '/styles.css']

function keepInCache(request, response) {
  if (response && response.ok) {
    const copy = response.clone()
    caches.open(CACHE).then((cache) => cache.put(request, copy))
  }
  return response
}

function fromCacheOrNetwork(request) {
  return caches.match(request).then((cached) => {
    const network = fetch(request)
      .then((response) => keepInCache(request, response))
      .catch(() => cached)
    return cached || network
  })
}

function networkFirst(request) {
  return new Promise((resolve) => {
    let settled = false
    const done = (response) => {
      if (settled) return
      settled = true
      resolve(response)
    }
    const timer = setTimeout(() => {
      fromCacheOrNetwork(request)
        .then(done)
        .catch(() => done(new Response('', { status: 504 })))
    }, 2000)
    fetch(request)
      .then((response) => {
        clearTimeout(timer)
        done(keepInCache(request, response))
      })
      .catch(() => {
        clearTimeout(timer)
        fromCacheOrNetwork(request)
          .then(done)
          .catch(() => done(new Response('', { status: 504 })))
      })
  })
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/auth/')) return

  event.respondWith(SHELL_PATHS.includes(url.pathname) ? networkFirst(request) : fromCacheOrNetwork(request))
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

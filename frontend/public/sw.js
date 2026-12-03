const CACHE = 'csdt-shell-v2'
const SHELL = ['/offline.html', '/icon-192.png']

self.addEventListener('install', (event) => {
    event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)))
    self.skipWaiting()
})

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
            .then(() => self.clients.claim())
    )
})

// Always request the latest application document; use the offline page only when disconnected.
self.addEventListener('fetch', (event) => {
    if (event.request.mode !== 'navigate') return
    event.respondWith(
        fetch(new Request(event.request, { cache: 'no-store' }))
            .catch(() => caches.match('/offline.html'))
    )
})
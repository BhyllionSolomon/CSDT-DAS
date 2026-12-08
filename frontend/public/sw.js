const CACHE = 'csdt-shell-v3'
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

// Background Web Push: this runs even when the CSDT-DAS page is not open.
self.addEventListener('push', (event) => {
    let data = {}
    try {
        data = event.data ? event.data.json() : {}
    } catch {
        data = { body: event.data ? event.data.text() : 'Open CSDT-DAS to check your messages.' }
    }
    const title = data.title || 'New CSDT-DAS message'
    const options = {
        body: data.body || 'You have a new message. Open CSDT-DAS to read it.',
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        tag: data.tag || 'csdtdas-message',
        renotify: true,
        silent: false,
        vibrate: [180, 90, 180],
        data: { url: data.url || '/messages' },
    }
    event.waitUntil(self.registration.showNotification(title, options))
})

self.addEventListener('notificationclick', (event) => {
    event.notification.close()
    const target = new URL(event.notification.data?.url || '/messages', self.location.origin).href
    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
            for (const client of windows) {
                if (client.url.startsWith(self.location.origin)) {
                    client.navigate(target)
                    return client.focus()
                }
            }
            return self.clients.openWindow(target)
        })
    )
})

const CACHE = 'csdt-shell-v7'
const SHELL = ['/offline.html', '/icon.svg', '/notification-badge.svg']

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

// Keep the Android launcher badge and visible push notifications in sync with
// the unread count reported by the signed-in application.
self.addEventListener('message', (event) => {
    const data = event.data || {}
    if (data.type !== 'CSDT_SYNC_UNREAD_COUNT') return

    const unreadCount = Number(data.unreadCount)
    if (!Number.isFinite(unreadCount) || unreadCount < 0) return

    if (unreadCount > 0) {
        event.waitUntil(Promise.resolve(self.navigator?.setAppBadge?.(unreadCount)).catch(() => {}))
        return
    }

    event.waitUntil(Promise.all([
        Promise.resolve(self.navigator?.clearAppBadge?.()).catch(() => {}),
        self.registration.getNotifications()
            .then((notifications) => notifications.forEach((notification) => notification.close()))
            .catch(() => {}),
    ]))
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

    const unreadCount = Number(data.unreadCount)
    const updateBadge = Number.isFinite(unreadCount) && unreadCount >= 0
        ? (unreadCount > 0 && self.navigator?.setAppBadge
            ? self.navigator.setAppBadge(unreadCount)
            : self.navigator?.clearAppBadge?.())
        : Promise.resolve()

    // Unique message tags keep separate incoming messages visible to Android launchers.
    const messageKey = data.messageId ?? data.message_id ?? data.id
    const notificationTag = data.tag && data.tag !== 'csdtdas-message'
        ? data.tag
        : 'csdtdas-message-' + (messageKey ?? Date.now())

    const options = {
        body: data.body || 'You have a new message. Open CSDT-DAS to read it.',
        icon: '/icon.svg',
        badge: '/notification-badge.svg',
        tag: notificationTag,
        renotify: true,
        silent: false,
        vibrate: [180, 90, 180],
        data: { url: data.url || '/messages', messageId: messageKey ?? null },
    }

    event.waitUntil(Promise.all([
        Promise.resolve(updateBadge).catch(() => {}),
        self.registration.showNotification(data.title || 'New CSDT-DAS message', options),
    ]))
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

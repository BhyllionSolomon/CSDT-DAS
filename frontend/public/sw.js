const CACHE = 'csdt-shell-v8'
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

// Navigation is network-first, but mobile networks can briefly drop a request
// even while the device still has internet. Retry transient failures before
// showing the offline recovery page.
async function fetchNavigationWithRetry(request) {
    const retryDelays = [0, 900, 1800, 3200]
    let lastError

    for (const delay of retryDelays) {
        if (delay) await new Promise((resolve) => setTimeout(resolve, delay))
        try {
            const response = await fetch(new Request(request, { cache: 'no-store' }))
            // Retry temporary host/server errors; preserve normal redirects and 4xx responses.
            if (response.status >= 500 && response.status <= 599) {
                lastError = new Error('Temporary website server error: ' + response.status)
                continue
            }
            return response
        } catch (error) {
            lastError = error
        }
    }

    const offlinePage = await caches.match('/offline.html')
    if (offlinePage) return offlinePage
    throw lastError || new Error('CSDT-DAS could not be reached')
}

self.addEventListener('fetch', (event) => {
    if (event.request.mode !== 'navigate') return
    event.respondWith(fetchNavigationWithRetry(event.request))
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

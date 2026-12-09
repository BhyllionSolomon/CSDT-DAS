import { useEffect, useState } from 'react'
import { BellRing, BellOff } from 'lucide-react'
import api from '../services/api'

function decodeVapidKey(value) {
    const padding = '='.repeat((4 - value.length % 4) % 4)
    const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/')
    const raw = window.atob(base64)
    return Uint8Array.from([...raw].map(character => character.charCodeAt(0)))
}

function PushNotificationSettings() {
    const [supported, setSupported] = useState(false)
    const [enabled, setEnabled] = useState(false)
    const [permission, setPermission] = useState('default')
    const [serverReady, setServerReady] = useState(false)
    const [busy, setBusy] = useState(false)
    const [message, setMessage] = useState('')
    const [error, setError] = useState('')
    const [testResult, setTestResult] = useState('')

    useEffect(() => {
        let active = true
        const check = async () => {
            const canPush = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
            if (!active) return
            setSupported(canPush)
            if (!canPush) return
            setPermission(Notification.permission)
            try {
                const config = await api.get('/push/public-key')
                if (active) setServerReady(Boolean(config.data?.enabled && config.data?.publicKey))
                const registration = await navigator.serviceWorker.ready
                const subscription = await registration.pushManager.getSubscription()
                if (active) setEnabled(Boolean(subscription))
            } catch {
                if (active) setError('This browser could not check its notification registration.')
            }
        }
        check()
        return () => { active = false }
    }, [])

    async function enableNotifications() {
        setBusy(true); setError(''); setMessage('')
        try {
            if (!supported) throw new Error('This browser does not support background push notifications.')
            // Request permission immediately from this button click, before any network await.
            const currentPermission = Notification.permission === 'granted'
                ? 'granted'
                : await Notification.requestPermission()
            setPermission(currentPermission)
            if (currentPermission !== 'granted') throw new Error('Notification permission was not granted. Check your browser or device settings.')
            const configResponse = await api.get('/push/public-key')
            const { enabled: serverEnabled, publicKey } = configResponse.data || {}
            if (!serverEnabled || !publicKey) throw new Error('Background notifications are not configured on the CSDT-DAS server yet. Please contact the administrator.')
            const registration = await navigator.serviceWorker.ready
            let subscription = await registration.pushManager.getSubscription()
            if (!subscription) {
                subscription = await registration.pushManager.subscribe({
                    userVisibleOnly: true,
                    applicationServerKey: decodeVapidKey(publicKey),
                })
            }
            await api.post('/push/subscriptions', subscription.toJSON())
            setEnabled(true)
            setServerReady(true)
            setMessage('This device is registered. New private messages can now alert you when CSDT-DAS is not open.')
        } catch (err) {
            setError(err.response?.data?.message || err.message || 'Could not enable notifications.')
        } finally {
            setBusy(false)
        }
    }

    async function sendTestNotification() {
        setBusy(true); setError(''); setMessage(''); setTestResult('')
        try {
            const registration = await navigator.serviceWorker.ready
            const subscription = await registration.pushManager.getSubscription()
            if (!subscription) throw new Error('This browser no longer has a local push subscription. Enable notifications again on this device.')
            const response = await api.post('/push/test', { endpoint: subscription.endpoint })
            setTestResult(response.data?.message || 'The push provider accepted the test notification. Check your notification shade.')
        } catch (err) {
            setError(err.response?.data?.message || err.message || 'The test notification could not be sent.')
        } finally { setBusy(false) }
    }

    async function disableNotifications() {
        setBusy(true); setError(''); setMessage('')
        try {
            const registration = await navigator.serviceWorker.ready
            const subscription = await registration.pushManager.getSubscription()
            if (subscription) {
                await api.delete('/push/subscriptions', { data: { endpoint: subscription.endpoint } })
                await subscription.unsubscribe()
            }
            setEnabled(false)
            setMessage('Background notifications are disabled on this device.')
        } catch (err) {
            setError(err.response?.data?.message || err.message || 'Could not disable notifications.')
        } finally {
            setBusy(false)
        }
    }

    return (
        <section className="card p-4 mt-6">
            <div className="flex items-start gap-3">
                <div className="rounded-lg p-2" style={{ background: 'var(--surface-soft)', color: 'var(--accent)' }}>
                    {enabled ? <BellRing size={20} /> : <BellOff size={20} />}
                </div>
                <div className="min-w-0 flex-1">
                    <h3 className="font-semibold">Background message notifications</h3>
                    <p className="text-sm theme-text-muted mt-1">
                        Receive a device notification when a new private message arrives, even when you are not using CSDT-DAS.
                        Your browser or device controls whether the notification makes a sound.
                    </p>
                    {!supported && <p className="text-sm text-amber-700 mt-2">This browser does not support Web Push notifications.</p>}
                    {permission === 'denied' && <p className="text-sm text-amber-700 mt-2">Notifications are blocked in browser settings. Allow them in Android app/site settings before enabling.</p>}
                    {permission === 'granted' && !enabled && <p className="text-sm mt-2" style={{color:'var(--text-muted)'}}>Permission is already granted. Complete device registration below; you will not be asked for permission again.</p>}
                    {!serverReady && supported && <p className="text-sm text-amber-700 mt-2">The server has not confirmed that push delivery is ready. You can check again after the administrator configures it.</p>}
                    {message && <p className="text-sm text-green-700 mt-2">{message}</p>}
                    {error && <p className="text-sm text-red-700 mt-2">{error}</p>}
                    {testResult && <p className="text-sm mt-2" style={{color:'var(--text-muted)'}}>{testResult}</p>}
                    <div className="mt-3">
                        {enabled ? (
                            <button type="button" onClick={disableNotifications} disabled={busy}
                                className="rounded-lg border px-4 py-2 text-sm font-medium disabled:opacity-50"
                                style={{ borderColor: 'var(--border)' }}>
                                {busy ? 'Please wait…' : 'Disable on this device'}
                            </button>
                        ) : (
                            <button type="button" onClick={enableNotifications} disabled={busy || !supported}
                                className="accent-gradient text-white rounded-lg px-4 py-2 text-sm font-medium btn-press disabled:opacity-50">
                                {busy ? 'Please wait…' : permission === 'granted' ? 'Finish enabling on this device' : 'Enable notifications on this device'}
                            </button>
                        )}
                    </div>
                    {enabled && <button type="button" onClick={sendTestNotification} disabled={busy}
                        className="mt-3 rounded-lg border px-4 py-2 text-sm font-medium disabled:opacity-50"
                        style={{ borderColor: 'var(--border)' }}>
                        {busy ? 'Please wait…' : 'Send test notification'}
                    </button>}
                    <p className="text-xs theme-text-muted mt-2">
                        Enable this once on each phone or computer. On iPhone/iPad, install CSDT-DAS to the Home Screen first, then open it from that icon.
                    </p>
                </div>
            </div>
        </section>
    )
}

export default PushNotificationSettings

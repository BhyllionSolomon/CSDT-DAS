import { useEffect, useState } from 'react'
import { Download, X } from 'lucide-react'

export default function InstallAppPrompt() {
    const [installEvent, setInstallEvent] = useState(null)
    const [showIosHelp, setShowIosHelp] = useState(false)
    const [installed, setInstalled] = useState(false)

    useEffect(() => {
        const onBeforeInstall = (event) => {
            event.preventDefault()
            setInstallEvent(event)
        }
        const onInstalled = () => {
            setInstalled(true)
            setInstallEvent(null)
            setShowIosHelp(false)
        }
        const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent)
        const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true
        if (isIos && !standalone) setShowIosHelp(true)
        window.addEventListener('beforeinstallprompt', onBeforeInstall)
        window.addEventListener('appinstalled', onInstalled)
        return () => {
            window.removeEventListener('beforeinstallprompt', onBeforeInstall)
            window.removeEventListener('appinstalled', onInstalled)
        }
    }, [])

    const install = async () => {
        if (!installEvent) return
        installEvent.prompt()
        await installEvent.userChoice
        setInstallEvent(null)
    }

    if (installed || (!installEvent && !showIosHelp)) return null

    return (
        <div className="no-print mb-4 rounded-xl border px-4 py-3 flex items-start gap-3"
             style={{ borderColor: 'var(--border)', background: 'var(--surface)', color: 'var(--text)' }}>
            <Download size={20} className="mt-0.5 shrink-0" style={{ color: 'var(--accent)' }} />
            <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">Install CSDT-DAS</p>
                {installEvent
                    ? <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>Add CSDT-DAS to your device for an app-like window and quick access.</p>
                    : <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>In Safari, tap Share, then choose “Add to Home Screen”.</p>}
                {installEvent && <button type="button" onClick={install} className="mt-2 rounded-lg px-3 py-1.5 text-xs font-semibold text-white" style={{ background: 'var(--accent)' }}>Install app</button>}
            </div>
            <button type="button" aria-label="Dismiss install suggestion" onClick={() => setShowIosHelp(false)} className="p-1 opacity-60 hover:opacity-100"><X size={16} /></button>
        </div>
    )
}

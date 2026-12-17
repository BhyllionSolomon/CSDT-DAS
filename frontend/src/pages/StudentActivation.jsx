import { useEffect, useState } from 'react'
import api from '../services/api'

const messageOf = (error) => error.response?.data?.message || error.message || 'Activation failed.'

export default function StudentActivation() {
    const [project, setProject] = useState(null)
    const [fullCode, setFullCode] = useState('')
    const [fypCode, setFypCode] = useState('')
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const [notice, setNotice] = useState('')

    async function load() {
        const [{ data: projectData }] = await Promise.all([
            api.get('/final-year-project/access/mine'),
            api.get('/clearance/mine'),
        ])
        setProject(projectData)
    }

    useEffect(() => {
        load().catch((e) => setError(messageOf(e)))
    }, [])

    async function activateFull(e) {
        e.preventDefault()
        setBusy(true); setError(''); setNotice('')
        try {
            await api.post('/clearance/activate', { registrationCode: fullCode.trim() })
            setFullCode('')
            await load()
            window.dispatchEvent(new Event('student-access-updated'))
            setNotice('Application activated.')
        } catch (e) { setError(messageOf(e)) }
        finally { setBusy(false) }
    }

    async function activateFyp(e) {
        e.preventDefault()
        setBusy(true); setError(''); setNotice('')
        try {
            await api.post('/final-year-project/access/activate', { code: fypCode.trim() })
            setFypCode('')
            await load()
            window.dispatchEvent(new Event('final-year-project-access-updated'))
            setNotice('You’re connected to Mr. Solomon’s project group.')
        } catch (e) { setError(messageOf(e)) }
        finally { setBusy(false) }
    }

    if (!project) return <p className="theme-text-muted">Loading…</p>

    const fullActive = project.fullApplicationActivated === true
    const fypActive = project.fypModuleActivated === true

    return (
        <div className="max-w-xl space-y-4">
            {error && <div role="alert" className="rounded-lg bg-red-50 text-red-700 p-3 text-sm">{error}</div>}
            {notice && <div role="status" className="rounded-lg bg-green-50 text-green-700 p-3 text-sm">{notice}</div>}

            {!fullActive && (
                <section className="card p-4 space-y-3">
                    <h1 className="text-lg font-semibold">Activation code</h1>
                    <form onSubmit={activateFull} className="space-y-3">
                        <input id="full-activation-code" value={fullCode} onChange={(e) => setFullCode(e.target.value)} required autoComplete="off"
                            placeholder="Enter activation code" aria-label="Activation code"
                            className="w-full border theme-border rounded-lg px-3 py-2 text-sm" />
                        <button disabled={busy} className="accent-gradient text-white rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50">
                            {busy ? 'Activating…' : 'Activate'}
                        </button>
                    </form>
                </section>
            )}

            {fullActive && !fypActive && (
                <section className="card p-4 space-y-3">
                    <h2 className="text-lg font-semibold">Project supervisor code</h2>
                    <form onSubmit={activateFyp} className="space-y-3">
                        <input id="fyp-activation-code" value={fypCode} onChange={(e) => setFypCode(e.target.value)} required autoComplete="off"
                            placeholder="Enter supervisor code" aria-label="Project supervisor code"
                            className="w-full border theme-border rounded-lg px-3 py-2 text-sm" />
                        <button disabled={busy} className="accent-gradient text-white rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50">
                            {busy ? 'Activating…' : 'Enter group'}
                        </button>
                    </form>
                </section>
            )}

            {fullActive && fypActive && (
                <section className="card p-4">
                    <h1 className="text-lg font-semibold">You’re connected to Mr. Solomon’s project group.</h1>
                </section>
            )}
        </div>
    )
}

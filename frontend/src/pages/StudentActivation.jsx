import { useEffect, useState } from 'react'
import api from '../services/api'

const messageOf = (error) => error.response?.data?.message || error.message || 'Something went wrong.'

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
            setNotice('Full CSDT-DAS access is now activated.')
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
            setNotice('Final Year Project access is now activated.')
        } catch (e) { setError(messageOf(e)) }
        finally { setBusy(false) }
    }

    if (!project) return <p className="theme-text-muted">Loading your activation status…</p>

    const fullActive = project.fullApplicationActivated === true
    const fypActive = project.fypModuleActivated === true

    return (
        <div className="max-w-3xl space-y-5">
            <header>
                <p className="text-sm theme-text-muted">CSDT-DAS / Student access</p>
                <h1 className="text-2xl font-bold mt-1">Application Activation</h1>
                <p className="text-sm theme-text-muted mt-2">Full CSDT-DAS access and Final Year Project access use separate activation codes.</p>
            </header>

            {error && <div role="alert" className="rounded-lg bg-red-50 text-red-700 p-3 text-sm">{error}</div>}
            {notice && <div role="status" className="rounded-lg bg-green-50 text-green-700 p-3 text-sm">{notice}</div>}

            <section className="card p-5 space-y-3">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                    <h2 className="font-semibold text-lg">1. Full CSDT-DAS Application</h2>
                    <span className={fullActive ? 'text-xs rounded-full bg-green-100 text-green-800 px-3 py-1 font-semibold' : 'text-xs rounded-full bg-amber-100 text-amber-800 px-3 py-1 font-semibold'}>
                        {fullActive ? 'Activated' : 'Not activated'}
                    </span>
                </div>
                <p className="text-sm theme-text-muted">Your Level Adviser or an authorised lecturer teaching your programme and level issues this code after checking your school-fees payment slip. It unlocks the general department application. It does not unlock FYP.</p>
                {fullActive ? (
                    <p className="text-sm text-green-700">Your full application access is active.</p>
                ) : (
                    <form onSubmit={activateFull} className="space-y-3">
                        <label className="block text-sm font-medium" htmlFor="full-activation-code">Full-application activation code</label>
                        <input id="full-activation-code" value={fullCode} onChange={(e) => setFullCode(e.target.value)} required autoComplete="off"
                            placeholder="Enter the code issued by your Level Adviser or lecturer" className="w-full border theme-border rounded-lg px-3 py-2 text-sm" />
                        <button disabled={busy} className="accent-gradient text-white rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50">
                            {busy ? 'Checking…' : 'Activate Full Application'}
                        </button>
                    </form>
                )}
            </section>

            <section className="card p-5 space-y-3">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                    <h2 className="font-semibold text-lg">2. FYP (Final Year Project) Access</h2>
                    <span className={fypActive ? 'text-xs rounded-full bg-green-100 text-green-800 px-3 py-1 font-semibold' : 'text-xs rounded-full bg-amber-100 text-amber-800 px-3 py-1 font-semibold'}>
                        {fypActive ? 'Activated' : 'Locked'}
                    </span>
                </div>
                <p className="text-sm theme-text-muted">This separate code must come from your currently allocated project supervisor. It unlocks the Final Year Project workspace only.</p>
                {!fullActive ? (
                    <p className="text-sm text-amber-700">Activate the full application first. Your FYP code cannot replace the Level Adviser code.</p>
                ) : fypActive ? (
                    <p className="text-sm text-green-700">Your FYP workspace is unlocked.</p>
                ) : (
                    <>
                        <p className="text-sm theme-text-muted">{project.fypModuleCodeIssued ? 'Your supervisor has issued an FYP code. Enter it below.' : 'No FYP code has been issued yet. See your allocated project supervisor.'}</p>
                        <form onSubmit={activateFyp} className="space-y-3">
                            <label className="block text-sm font-medium" htmlFor="fyp-activation-code">FYP (Final Year Project) Activation Code</label>
                            <input id="fyp-activation-code" value={fypCode} onChange={(e) => setFypCode(e.target.value)} required autoComplete="off"
                                placeholder="Enter the code from your project supervisor" className="w-full border theme-border rounded-lg px-3 py-2 text-sm" />
                            <button disabled={busy} className="accent-gradient text-white rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50">
                                {busy ? 'Checking…' : 'Activate FYP'}
                            </button>
                        </form>
                    </>
                )}
            </section>
        </div>
    )
}

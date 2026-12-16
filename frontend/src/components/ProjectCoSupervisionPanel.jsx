import { useEffect, useState } from 'react'
import { Mic, Video } from 'lucide-react'
import ProjectMeeting from './ProjectMeeting'
import CoSupervisionGroupChat from './CoSupervisionGroupChat'
import { getMyCoSupervisors, redeemProjectCoSupervisionInvitation, errorOf } from '../services/projectSuiteService'

export default function ProjectCoSupervisionPanel() {
    const [supervisors, setSupervisors] = useState([])
    const [code, setCode] = useState('')
    const [busy, setBusy] = useState(false)
    const [message, setMessage] = useState('')
    const [error, setError] = useState('')
    const [meeting, setMeeting] = useState(null)
    const [groupId, setGroupId] = useState(null)

    async function refresh() {
        try { setSupervisors(await getMyCoSupervisors()) }
        catch (e) { setError(errorOf(e)) }
    }
    useEffect(() => { refresh() }, [])

    async function redeem(e) {
        e.preventDefault()
        setBusy(true); setError(''); setMessage('')
        try {
            const result = await redeemProjectCoSupervisionInvitation(code.trim())
            setMessage(result.message || 'Co-supervision activated.')
            setCode('')
            await refresh()
        } catch (e) { setError(errorOf(e)) }
        finally { setBusy(false) }
    }

    return <section className="card p-4 mb-6">
        <h3 className="font-semibold mb-1">Co-supervision</h3>
        <p className="text-sm theme-text-muted mb-3">Enter a private invitation code from your co-supervisor. Use your existing student account. Your primary supervisor and project access remain unchanged.</p>
        <form onSubmit={redeem} className="flex flex-wrap gap-2 mb-3">
            <input value={code} onChange={e => setCode(e.target.value.toUpperCase())} maxLength={10} autoComplete="one-time-code" placeholder="10-character invitation code" className="border theme-border rounded-lg px-3 py-2 text-sm flex-1 min-w-[190px]"/>
            <button disabled={busy || code.trim().length !== 10} className="accent-gradient text-white rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50">{busy ? 'Activating…' : 'Redeem code'}</button>
        </form>
        {message && <p className="text-sm text-green-700 mb-2">{message}</p>}
        {error && <p className="text-sm text-red-700 mb-2">{error}</p>}
        <div className="border-t theme-border pt-3">
            <p className="text-sm font-semibold mb-2">My Co-supervisors</p>
            {supervisors.length === 0 ? <p className="text-sm theme-text-muted">No co-supervision invitations have been activated.</p> :
                <ul className="space-y-2">{supervisors.map((s, i) => <li key={s.supervisorId + '-' + s.sessionId + '-' + i} className="flex flex-wrap items-center justify-between gap-2 rounded-lg p-3" style={{background:'var(--surface-soft)'}}>
                    <div><p className="text-sm font-medium">{s.fullName}</p><p className="text-xs theme-text-muted">{s.sessionName}</p></div>
                    <div className="flex gap-2 flex-wrap">
                        <button onClick={() => setGroupId(s.relationshipId)} className="border theme-border rounded-lg px-3 py-2 text-xs">Group discussion</button>
                        <button onClick={() => setMeeting({sessionId:s.sessionId, supervisorId:s.supervisorId, mode:'AUDIO'})} className="border theme-border rounded-lg px-3 py-2 text-xs inline-flex items-center gap-1"><Mic size={14}/> Audio</button>
                        <button onClick={() => setMeeting({sessionId:s.sessionId, supervisorId:s.supervisorId, mode:'VIDEO'})} className="accent-gradient text-white rounded-lg px-3 py-2 text-xs inline-flex items-center gap-1"><Video size={14}/> Video</button>
                    </div>
                </li>)}</ul>}
        </div>
        {groupId && <CoSupervisionGroupChat relationshipId={groupId} onClose={() => setGroupId(null)} />}
        {meeting && <ProjectMeeting sessionId={meeting.sessionId} supervisorId={meeting.supervisorId} mode={meeting.mode} onClose={() => setMeeting(null)}/>}
    </section>
}

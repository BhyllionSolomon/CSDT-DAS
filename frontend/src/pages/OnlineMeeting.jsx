import { useEffect, useState } from 'react'
import { Video, Mic, AlertCircle } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { getAllSessions } from '../services/sessionService'
import { currentSessionOf } from '../utils/registrationHelpers'
import { getProjectMeetingStatus, errorOf } from '../services/projectSuiteService'
import ProjectMeeting from '../components/ProjectMeeting'

const field = 'block w-full border theme-border rounded-lg px-3 py-2 text-sm mt-1'

export default function OnlineMeeting() {
    const { user } = useAuth()
    const [sessions, setSessions] = useState([])
    const [sessionId, setSessionId] = useState('')
    const [available, setAvailable] = useState(null)
    const [error, setError] = useState('')
    const [mode, setMode] = useState(null)

    useEffect(() => {
        let active = true
        Promise.all([getAllSessions(), getProjectMeetingStatus()])
            .then(([rows, status]) => {
                if (!active) return
                const list = rows || []
                setSessions(list)
                const current = currentSessionOf(list)
                if (current) setSessionId(String(current.id))
                else if (list.length) setSessionId(String(list[0].id))
                setAvailable(status?.available === true)
            })
            .catch(e => { if (active) setError(errorOf(e)) })
        return () => { active = false }
    }, [])

    if (mode) {
        return <ProjectMeeting
            sessionId={Number(sessionId)}
            supervisorId={Number(user?.id)}
            mode={mode}
            onClose={() => setMode(null)}
        />
    }

    return <div className="max-w-4xl space-y-5">
        <div>
            <h2 className="text-2xl font-bold mb-1">Online Meeting</h2>
            <p className="theme-text-muted text-sm">Start a video or audio meeting from the administrator account. This uses the same LiveKit conferencing system as FYP supervision.</p>
        </div>
        {error && <div className="rounded-lg bg-red-50 text-red-700 p-3 text-sm">{error}</div>}
        <section className="card p-5 sm:p-6 space-y-4">
            <div className="flex items-start gap-3">
                <div className="rounded-xl p-3" style={{ background: 'var(--surface-soft)', color: 'var(--accent)' }}><Video size={24}/></div>
                <div><h3 className="font-semibold">Start a test meeting</h3><p className="text-sm theme-text-muted mt-1">Choose the academic session, then start the meeting. You can test your camera, microphone, screen sharing and uploaded PDF/PowerPoint slides.</p></div>
            </div>
            <label className="block text-sm font-medium">Academic session
                <select value={sessionId} onChange={e => setSessionId(e.target.value)} className={field}>
                    <option value="">Select an academic session</option>
                    {sessions.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
            </label>
            {available === false && <p className="text-sm text-amber-700 flex gap-2 items-start"><AlertCircle size={17}/> Online meetings are not enabled on the active server. Check the LiveKit configuration.</p>}
            <div className="flex flex-wrap gap-3">
                <button type="button" disabled={!sessionId || available !== true} onClick={() => setMode('VIDEO')} className="inline-flex items-center gap-2 rounded-lg accent-gradient text-white px-4 py-3 text-sm font-semibold disabled:opacity-50"><Video size={17}/> Start video conference</button>
                <button type="button" disabled={!sessionId || available !== true} onClick={() => setMode('AUDIO')} className="inline-flex items-center gap-2 rounded-lg border theme-border px-4 py-3 text-sm font-semibold disabled:opacity-50"><Mic size={17}/> Start audio meeting</button>
            </div>
            <p className="text-xs theme-text-muted">This administrator test room is separate from supervisors' individual student meeting rooms. It does not change student allocations or supervision records.</p>
        </section>
    </div>
}

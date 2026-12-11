import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Video, Mic, AlertCircle, Link2, Copy, Users, LogIn } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { getAllSessions } from '../services/sessionService'
import { currentSessionOf } from '../utils/registrationHelpers'
import { createMeetingInvitation, getProjectMeetingStatus, errorOf } from '../services/projectSuiteService'
import ProjectMeeting from '../components/ProjectMeeting'

const field = 'block w-full border theme-border rounded-lg px-3 py-2 text-sm mt-1'
const roleList = (user) => Array.isArray(user?.roles) ? user.roles : (user?.role ? [user.role] : [])
const hostRoles = ['ADMIN', 'HOD', 'LECTURER', 'ADJUNCT', 'LEVEL_ADVISER']

export default function OnlineMeeting() {
    const { user } = useAuth()
    const [searchParams] = useSearchParams()
    const invitationFromUrl = searchParams.get('invite') || ''
    const roles = useMemo(() => roleList(user), [user])
    const canHost = roles.some(role => hostRoles.includes(role))
    const [sessions, setSessions] = useState([])
    const [sessionId, setSessionId] = useState('')
    const [available, setAvailable] = useState(null)
    const [error, setError] = useState('')
    const [mode, setMode] = useState(null)
    const [invitationCode, setInvitationCode] = useState(invitationFromUrl)
    const [manualCode, setManualCode] = useState('')
    const [creating, setCreating] = useState(false)
    const [copied, setCopied] = useState(false)

    useEffect(() => {
        setInvitationCode(invitationFromUrl)
    }, [invitationFromUrl])

    useEffect(() => {
        let active = true
        getProjectMeetingStatus()
            .then(status => { if (active) setAvailable(status?.available === true) })
            .catch(e => { if (active) setError(errorOf(e)) })
        if (canHost) {
            getAllSessions().then(rows => {
                if (!active) return
                const list = rows || []
                setSessions(list)
                const current = currentSessionOf(list)
                if (current) setSessionId(String(current.id))
                else if (list.length) setSessionId(String(list[0].id))
            }).catch(e => { if (active) setError(errorOf(e)) })
        }
        return () => { active = false }
    }, [canHost])

    async function startMeeting(nextMode) {
        if (!sessionId) { setError('Select the academic session before starting a meeting.'); return }
        setCreating(true)
        setError('')
        try {
            const invitation = await createMeetingInvitation(Number(sessionId))
            setInvitationCode(invitation.invitationCode)
            setMode(nextMode)
        } catch (e) { setError(errorOf(e)) }
        finally { setCreating(false) }
    }

    function joinMeeting(nextMode = 'VIDEO') {
        const code = manualCode.trim() || invitationCode.trim()
        if (!code) { setError('Paste a meeting invitation link or code first.'); return }
        const match = code.match(/[?&]invite=([^&]+)/)
        if (match) {
            try { setInvitationCode(decodeURIComponent(match[1])) }
            catch { setError('The meeting invitation link is malformed. Ask the host to resend it.'); return }
        } else setInvitationCode(code)
        setError('')
        setMode(nextMode)
    }

    async function copyInvitation() {
        const link = invitationCode.startsWith('http') ? invitationCode
            : `${window.location.origin}/online-meeting?invite=${encodeURIComponent(invitationCode)}`
        try { await navigator.clipboard.writeText(link); setCopied(true); window.setTimeout(() => setCopied(false), 2200) }
        catch { setError('Unable to copy the invitation link. You can copy the invitation code manually.') }
    }

    if (mode) {
        return <ProjectMeeting
            sessionId={Number(sessionId) || 0}
            supervisorId={Number(user?.id)}
            mode={mode}
            invitationCode={invitationCode}
            onClose={() => setMode(null)}
        />
    }

    return <div className="max-w-4xl space-y-5">
        <div>
            <h2 className="text-2xl font-bold mb-1">Online Meeting</h2>
            <p className="theme-text-muted text-sm">A shared CSDT-DAS conference room for meetings between administrators, lecturers, students and project supervisees. Share an invitation so everyone joins the same live room.</p>
        </div>
        {error && <div className="rounded-lg bg-red-50 text-red-700 p-3 text-sm">{error}</div>}
        {available === false && <div className="rounded-lg border border-amber-300 bg-amber-50 text-amber-800 p-3 text-sm flex gap-2"><AlertCircle size={18}/> Online meetings are not enabled on the active server. Check the LiveKit configuration.</div>}

        {canHost && <section className="card p-5 sm:p-6 space-y-4">
            <div className="flex items-start gap-3">
                <div className="rounded-xl p-3" style={{ background: 'var(--surface-soft)', color: 'var(--accent)' }}><Video size={24}/></div>
                <div><h3 className="font-semibold">Start a conference</h3><p className="text-sm theme-text-muted mt-1">Start a room and invite any CSDT-DAS user, including your project supervisees. Joining does not depend on project allocation.</p></div>
            </div>
            <label className="block text-sm font-medium">Academic session
                <select value={sessionId} onChange={e => setSessionId(e.target.value)} className={field}>
                    <option value="">Select an academic session</option>
                    {sessions.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
            </label>
            <div className="flex flex-wrap gap-3">
                <button type="button" disabled={!sessionId || available !== true || creating} onClick={() => startMeeting('VIDEO')} className="inline-flex items-center gap-2 rounded-lg accent-gradient text-white px-4 py-3 text-sm font-semibold disabled:opacity-50"><Video size={17}/>{creating ? 'Preparing…' : 'Start video conference'}</button>
                <button type="button" disabled={!sessionId || available !== true || creating} onClick={() => startMeeting('AUDIO')} className="inline-flex items-center gap-2 rounded-lg border theme-border px-4 py-3 text-sm font-semibold disabled:opacity-50"><Mic size={17}/> Start audio meeting</button>
            </div>
        </section>}

        <section className="card p-5 sm:p-6 space-y-4">
            <div className="flex items-start gap-3">
                <div className="rounded-xl p-3" style={{ background: 'var(--surface-soft)', color: 'var(--accent)' }}><LogIn size={24}/></div>
                <div><h3 className="font-semibold">Join a conference</h3><p className="text-sm theme-text-muted mt-1">Open the invitation link you received, or paste the meeting link/code below. Students and supervisees use this area to join a lecturer's or administrator's meeting.</p></div>
            </div>
            <label className="block text-sm font-medium">Meeting invitation link or code
                <input value={manualCode} onChange={e => setManualCode(e.target.value)} placeholder="Paste meeting link or invitation code" className={field}/>
            </label>
            <div className="flex flex-wrap gap-3">
                <button type="button" disabled={available !== true} onClick={() => joinMeeting('VIDEO')} className="inline-flex items-center gap-2 rounded-lg accent-gradient text-white px-4 py-3 text-sm font-semibold disabled:opacity-50"><Video size={17}/> Join video conference</button>
                <button type="button" disabled={available !== true} onClick={() => joinMeeting('AUDIO')} className="inline-flex items-center gap-2 rounded-lg border theme-border px-4 py-3 text-sm font-semibold disabled:opacity-50"><Mic size={17}/> Join audio meeting</button>
            </div>
            {invitationCode && <div className="rounded-lg border theme-border p-3 space-y-2">
                <div className="flex items-center gap-2 text-sm font-medium"><Link2 size={16}/> Invitation detected</div>
                <p className="text-xs theme-text-muted break-all">{invitationCode}</p>
                <button type="button" onClick={copyInvitation} className="inline-flex items-center gap-2 rounded-lg border theme-border px-3 py-2 text-sm"><Copy size={15}/>{copied ? 'Copied' : 'Copy invitation link'}</button>
                {!canHost && <p className="text-xs theme-text-muted">You can join this meeting as a participant. You do not need to be assigned to the host's project group.</p>}
            </div>}
        </section>
        <p className="text-xs theme-text-muted flex items-start gap-2"><Users size={15}/> Every attendee must sign in to CSDT-DAS and use a valid invitation. The link expires after 8 hours; the host can create a fresh invitation when needed.</p>
    </div>
}

import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Video, Mic, AlertCircle, Link2, Copy, Users, LogIn, Search, Send, Check, X } from 'lucide-react'
import api from '../services/api'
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
    const invitationMode = searchParams.get('mode') === 'AUDIO' ? 'AUDIO' : 'VIDEO'
    const roles = useMemo(() => roleList(user), [user])
    const canHost = roles.some(role => hostRoles.includes(role))
    const [sessions, setSessions] = useState([])
    const [sessionId, setSessionId] = useState('')
    const [available, setAvailable] = useState(null)
    const [error, setError] = useState('')
    const [mode, setMode] = useState(null)
    const [invitationCode, setInvitationCode] = useState(invitationFromUrl)
    const [inviteMode, setInviteMode] = useState(invitationMode)
    const [manualCode, setManualCode] = useState('')
    const [creating, setCreating] = useState(false)
    const [copied, setCopied] = useState(false)
    const [peopleQuery, setPeopleQuery] = useState('')
    const [people, setPeople] = useState([])
    const [selectedPeople, setSelectedPeople] = useState([])
    const [sendingInvites, setSendingInvites] = useState(false)
    const [inviteNotice, setInviteNotice] = useState('')

    useEffect(() => {
        setInvitationCode(invitationFromUrl)
        if (invitationFromUrl) { setMode(invitationMode); setInviteMode(invitationMode) }
    }, [invitationFromUrl, invitationMode])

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
            const invitation = await createMeetingInvitation(Number(sessionId), nextMode)
            const code = invitation?.invitationCode || invitation?.code || ''
            if (!code) throw new Error('The meeting started, but CSDT-DAS did not return an invitation link. Please try again.')
            setInvitationCode(code)
            setInviteMode(nextMode)
            setMode(nextMode)
        } catch (e) { setError(errorOf(e)) }
        finally { setCreating(false) }
    }

    async function generateInvitation() {
        if (!sessionId) { setError('Select the academic session before generating an invitation.'); return }
        setCreating(true)
        setError('')
        setInviteNotice('')
        try {
            const invitation = await createMeetingInvitation(Number(sessionId), inviteMode)
            const code = invitation?.invitationCode || invitation?.code || ''
            if (!code) throw new Error('CSDT-DAS did not return an invitation link. Please try again.')
            setInvitationCode(code)
            setInviteNotice('Invitation link generated. Copy it or send it to a CSDT-DAS user.')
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

    useEffect(() => {
        let live = true
        const query = peopleQuery.trim()
        if (query.length < 2) { setPeople([]); return () => { live = false } }
        const timer = window.setTimeout(() => {
            api.get('/messages/direct/search', { params: { q: query } })
                .then(r => { if (live) setPeople(r.data || []) })
                .catch(() => { if (live) setError('Unable to search the CSDT-DAS user directory.') })
        }, 250)
        return () => { live = false; window.clearTimeout(timer) }
    }, [peopleQuery])

    function toggleRecipient(person) {
        setSelectedPeople(current => current.some(p => p.id === person.id)
            ? current.filter(p => p.id !== person.id)
            : [...current, person])
    }

    async function sendInvitations() {
        if (!invitationCode || !selectedPeople.length) return
        setSendingInvites(true)
        setError('')
        setInviteNotice('')
        const link = `${window.location.origin}/online-meeting?invite=${encodeURIComponent(invitationCode)}&mode=${inviteMode}`
        const content = `You are invited to join my CSDT-DAS online meeting.\\n\\nJoin Meeting: ${link}\\n\\nIf you are already signed in to CSDT-DAS, simply select Join Meeting. The meeting opens automatically. This invitation expires after 8 hours.`
        const results = await Promise.allSettled(selectedPeople.map(person =>
            api.post('/messages/direct', { recipientId: person.id, content })
        ))
        const sent = results.filter(r => r.status === 'fulfilled').length
        const failed = results.length - sent
        setInviteNotice(`${sent} invitation${sent === 1 ? '' : 's'} sent${failed ? `; ${failed} failed` : ''}. Recipients can open the message in CSDT-DAS Messages and select the meeting link.`)
        if (sent) setSelectedPeople(current => current.filter(person =>
            results.some((result, i) => result.status === 'rejected' && selectedPeople[i]?.id === person.id)
        ))
        setSendingInvites(false)
    }

    async function copyInvitation() {
        const link = invitationCode.startsWith('http') ? invitationCode
            : `${window.location.origin}/online-meeting?invite=${encodeURIComponent(invitationCode)}&mode=${inviteMode}`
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
            {invitationCode && <div className="rounded-lg border border-emerald-500/40 p-3 space-y-2">
                <p className="text-sm font-semibold">Meeting invitation link</p>
                <div className="flex flex-col sm:flex-row gap-2">
                    <input readOnly aria-label="Meeting invitation link" value={invitationCode.startsWith('http') ? invitationCode : `${window.location.origin}/online-meeting?invite=${encodeURIComponent(invitationCode)}&mode=${inviteMode}`} onFocus={e => e.currentTarget.select()} className={field + ' min-w-0 flex-1 mt-0'}/>
                    <button type="button" onClick={copyInvitation} className="inline-flex items-center justify-center gap-2 rounded-lg accent-gradient text-white px-4 py-2.5 text-sm font-semibold"><Copy size={15}/>{copied ? 'Copied' : 'Copy link'}</button>
                </div>
            </div>}
            {canHost && <div className="rounded-lg border theme-border p-4 space-y-3">
                <div><h3 className="font-semibold">Generate and send an invitation</h3><p className="text-sm theme-text-muted mt-1">Generate a reusable meeting link without starting the call. Search for the recipient and send the invitation through CSDT-DAS Messages whenever you need to.</p></div>
                <div className="flex flex-wrap items-end gap-3">
                    <label className="text-sm font-medium">Invitation type
                        <select value={inviteMode} onChange={e => setInviteMode(e.target.value)} className={field}>
                            <option value="VIDEO">Video meeting</option>
                            <option value="AUDIO">Audio meeting</option>
                        </select>
                    </label>
                    <button type="button" disabled={!sessionId || available !== true || creating} onClick={generateInvitation} className="inline-flex items-center gap-2 rounded-lg border theme-border px-4 py-2.5 text-sm font-semibold disabled:opacity-50"><Link2 size={16}/>{creating ? 'Generating…' : 'Generate invitation link'}</button>
                    {invitationCode && <button type="button" onClick={copyInvitation} className="inline-flex items-center gap-2 rounded-lg border theme-border px-4 py-2.5 text-sm"><Copy size={15}/>{copied ? 'Copied' : 'Copy link'}</button>}
                </div>
                {invitationCode && <p className="text-xs theme-text-muted break-all">Current invitation code: {invitationCode}</p>}
                <div className="relative"><Search className="absolute left-3 top-3" size={17}/><input value={peopleQuery} onChange={e => setPeopleQuery(e.target.value)} placeholder="Search recipient by name, username or matric number" className={field + ' pl-10'}/></div>
                {peopleQuery.trim().length >= 2 && <div className="max-h-48 overflow-y-auto rounded-lg border theme-border divide-y">
                    {people.map(person => <button type="button" key={person.id} onClick={() => toggleRecipient(person)} className="w-full flex items-center justify-between gap-3 p-3 text-left hover:bg-black/5">
                        <span className="min-w-0"><span className="block text-sm font-medium truncate">{person.fullName}</span><span className="block text-xs theme-text-muted">{person.role}{person.matricNumber ? ' · ' + person.matricNumber : ''}</span></span>
                        {selectedPeople.some(p => p.id === person.id) ? <Check size={18} className="text-emerald-600"/> : <span className="text-xs theme-text-muted">Select</span>}
                    </button>)}
                    {!people.length && <p className="p-3 text-sm theme-text-muted">No matching users found.</p>}
                </div>}
                {selectedPeople.length > 0 && <div className="flex flex-wrap gap-2">{selectedPeople.map(person => <span key={person.id} className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs" style={{background:'var(--surface-soft)'}}>{person.fullName}<button type="button" onClick={() => toggleRecipient(person)} aria-label={'Remove '+person.fullName}><X size={13}/></button></span>)}</div>}
                <button type="button" disabled={!invitationCode || !selectedPeople.length || sendingInvites} onClick={sendInvitations} className="inline-flex items-center gap-2 rounded-lg accent-gradient text-white px-4 py-2.5 text-sm font-semibold disabled:opacity-50"><Send size={16}/>{sendingInvites ? 'Sending invitations…' : `Send invitation${selectedPeople.length > 1 ? 's' : ''} (${selectedPeople.length})`}</button>
                {!invitationCode && <p className="text-xs theme-text-muted">Generate a link first. The recipient search is available here at all times.</p>}
                {inviteNotice && <p className="text-sm text-emerald-700">{inviteNotice}</p>}
            </div>}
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
        <p className="text-xs theme-text-muted flex items-start gap-2"><Users size={15}/> Recipients who are already signed in will join directly from the message link. If your CSDT-DAS session has expired, sign in once and reopen the invitation. Links expire after 8 hours.</p>
    </div>
}

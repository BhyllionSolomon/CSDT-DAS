import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { getMyStudents } from '../services/projectService'
import api from '../services/api'
import ProjectStudentChat from '../components/ProjectStudentChat'
import ProjectGroupChat from '../components/ProjectGroupChat'
import CoSupervisionGroupChat from '../components/CoSupervisionGroupChat'
import ProjectMeeting from '../components/ProjectMeeting'
import { getProjectMeetingStatus } from '../services/projectSuiteService'
import { Video, Mic } from 'lucide-react'
import { getMyCoSupervisedStudents, issueProjectCoSupervisionInvitation } from '../services/projectSuiteService'

const msg = (err) => err.response?.data?.message || err.message

function MyProjectStudents() {
    const [searchParams] = useSearchParams()
    const [chatTarget, setChatTarget] = useState(null)
    const [showGroup, setShowGroup] = useState(false)
    const [rows, setRows] = useState([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState(null)
    const [fypCodes, setFypCodes] = useState([])
    const [fypCodeSummary, setFypCodeSummary] = useState(null)
    const [issuingCodes, setIssuingCodes] = useState(false)
    const [showFypCodeConfirm, setShowFypCodeConfirm] = useState(false)
    const [coRows, setCoRows] = useState([])
    const [coMatric, setCoMatric] = useState('')
    const [coInvite, setCoInvite] = useState(null)
    const [coCodeCopied, setCoCodeCopied] = useState(false)
    const [coBusy, setCoBusy] = useState(false)
    const [coStatusMessage, setCoStatusMessage] = useState('')
    const [pendingCoMatric, setPendingCoMatric] = useState('')
    const [coRefreshing, setCoRefreshing] = useState(false)
    const [coRefreshing, setCoRefreshing] = useState(false)
    const [coLastChecked, setCoLastChecked] = useState(null)
    const [coMeeting, setCoMeeting] = useState(null)
    const [coGroup, setCoGroup] = useState(null)
    const [meetingAvailable, setMeetingAvailable] = useState(false)
    const [meetingStatusChecked, setMeetingStatusChecked] = useState(false)
    const [primaryMeetingMode, setPrimaryMeetingMode] = useState(null)
    const [currentSessionId, setCurrentSessionId] = useState(null)
    const sessionId = Number(searchParams.get('sessionId')) || rows[0]?.sessionId || currentSessionId

    useEffect(() => {
        const studentUserId = Number(searchParams.get('openMessagesFor'))
        const sessionId = Number(searchParams.get('sessionId'))
        if (studentUserId && sessionId) setChatTarget({ studentUserId, sessionId })
    }, [searchParams])

    useEffect(() => {
        getProjectMeetingStatus().then(v => setMeetingAvailable(v?.available === true)).catch(() => setMeetingAvailable(false)).finally(() => setMeetingStatusChecked(true))
    }, [])

    useEffect(() => {
        getMyStudents().then(setRows).catch((e) => setError(msg(e))).finally(() => setLoading(false))
    }, [])

    useEffect(() => {
        if (!sessionId) {
            api.get('/academic-sessions').then(({ data }) => {
                const current = Array.isArray(data) ? data.find(s => s.current && s.active) || data.find(s => s.active) : null
                if (current?.id) setCurrentSessionId(current.id)
            }).catch(() => {})
            return
        }
        refreshCoMembers(true)
        const refreshTimer = setInterval(() => refreshCoMembers(false), 10000)
        return () => clearInterval(refreshTimer)
    }, [sessionId])

    async function refreshCoMembers(showError = false) {
        if (!sessionId) return
        if (showError) setCoRefreshing(true)
        try {
            const members = await getMyCoSupervisedStudents(sessionId)
            setCoRows(Array.isArray(members) ? members : [])
            setCoLastChecked(new Date())
        } catch (e) {
            if (showError) setError(msg(e))
        } finally {
            if (showError) setCoRefreshing(false)
        }
    }

    async function refreshCoMembers(showFeedback = false) {
        if (!sessionId) return
        setCoRefreshing(true)
        try {
            const latest = await getMyCoSupervisedStudents(sessionId)
            setCoRows(latest)
            if (pendingCoMatric && latest.some(s => s.matricNumber?.toUpperCase() === pendingCoMatric)) {
                const joined = latest.find(s => s.matricNumber?.toUpperCase() === pendingCoMatric)
                setCoStatusMessage(`${joined.fullName} (${joined.matricNumber}) has activated co-supervision and joined your group.`)
                setPendingCoMatric('')
            } else if (showFeedback) {
                setCoStatusMessage(pendingCoMatric
                    ? `No activation found yet for ${pendingCoMatric}. The student has not completed code redemption. Check again after they redeem it.`
                    : 'Membership list refreshed. Every student shown below has activated and joined your co-supervision group.')
            }
        } catch (e) {
            if (showFeedback) setCoStatusMessage(`Could not check membership status: ${msg(e)}`)
        } finally { setCoRefreshing(false) }
    }

    useEffect(() => {
        if (!sessionId) return
        const timer = window.setInterval(() => refreshCoMembers(false), 10000)
        return () => window.clearInterval(timer)
    }, [sessionId, pendingCoMatric])

    async function issueCoInvitation(e) {
        e.preventDefault()
        if (!sessionId || !coMatric.trim()) return
        const existingMember = coRows.find(s => s.matricNumber?.toUpperCase() === coMatric.trim().toUpperCase())
        if (existingMember) {
            setError(`${existingMember.fullName} (${existingMember.matricNumber}) is already an activated member of your co-supervision group for this session. No new code is needed.`)
            return
        }
        setCoBusy(true); setError(null); setCoInvite(null)
        try {
            const invitation = await issueProjectCoSupervisionInvitation(coMatric.trim(), sessionId)
            if (!invitation?.code) throw new Error('The server did not return an activation code. Please try again.')
            setCoInvite(invitation)
            setCoCodeCopied(false)
            setPendingCoMatric(coMatric.trim().toUpperCase())
            setCoStatusMessage(`Code issued for ${invitation.studentName}. Waiting for the student to redeem it. This page will check automatically and confirm when they join.`)
            setCoMatric('')
            try { await refreshCoMembers(false) } catch { /* Keep the issued code visible even if the list refresh fails. */ }
        } catch (e) { setError(msg(e)) }
        finally { setCoBusy(false) }
    }

    async function issueFypCodes() {
        setIssuingCodes(true); setError(null); setFypCodes([]); setFypCodeSummary(null)
        try {
            const { data } = await api.post('/activation-codes/mine/fyp-issue')
            setFypCodes(Array.isArray(data.codes) ? data.codes : [])
            setFypCodeSummary(data)
        } catch (e) { setError(msg(e)) }
        finally { setIssuingCodes(false) }
    }

    if (loading) return <p className="theme-text-muted">Loading…</p>

    return (
        <div className="max-w-none">
            <h2 className="text-2xl font-bold mb-2">My Project Students</h2>
            <p className="theme-text-muted text-sm mb-4">The final-year students assigned to you for project supervision this session.</p>
            {rows.length > 0 && <div className="flex flex-wrap gap-2 mb-5">
                <button onClick={() => setShowFypCodeConfirm(true)} disabled={issuingCodes} className="border theme-border rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50">
                    {issuingCodes ? 'Generating…' : 'Issue FYP codes to existing accounts'}
                </button>
            </div>}
            {showFypCodeConfirm && <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/70 p-4" role="dialog" aria-modal="true" aria-labelledby="fyp-code-confirm-title">
                <div className="w-full max-w-md rounded-2xl border theme-border bg-[var(--surface)] p-6 shadow-2xl">
                    <h3 id="fyp-code-confirm-title" className="text-lg font-bold">Generate FYP activation codes?</h3>
                    <p className="mt-2 text-sm theme-text-muted">Generate separate FYP activation codes for your allocated students who already have CSDT-DAS accounts? Existing active FYP access will not be replaced.</p>
                    <div className="mt-6 flex justify-end gap-3">
                        <button type="button" onClick={() => setShowFypCodeConfirm(false)} className="rounded-lg border theme-border px-4 py-2 text-sm font-semibold">Cancel</button>
                        <button type="button" disabled={issuingCodes} onClick={() => { setShowFypCodeConfirm(false); issueFypCodes() }} className="rounded-lg accent-gradient px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{issuingCodes ? 'Generating…' : 'Generate codes'}</button>
                    </div>
                </div>
            </div>}
            {fypCodeSummary && fypCodes.length === 0 && <p className="card p-3 mb-5 text-sm theme-text-muted">No new FYP codes were needed. Existing FYP activations or pending codes were left unchanged; students without accounts still need the separate account-creation process.</p>}
            {fypCodes.length > 0 && <section className="card p-4 mb-5 space-y-2">
                <h3 className="font-semibold">FYP activation codes — share privately</h3>
                <p className="text-xs theme-text-muted">These codes unlock only the FYP module. They do not create accounts or activate the full application. This list is shown once.</p>
                <div className="overflow-x-auto"><table className="w-full text-sm text-left">
                    <thead><tr><th className="py-2 pr-4">Student</th><th className="py-2 pr-4">Matric number</th><th className="py-2">FYP code</th></tr></thead>
                    <tbody className="divide-y theme-border">{fypCodes.map(row => <tr key={row.matricNumber}><td className="py-2 pr-4">{row.fullName}</td><td className="py-2 pr-4">{row.matricNumber}</td><td className="py-2 font-mono font-bold">{row.code}</td></tr>)}</tbody>
                </table></div>
            </section>}

            {error && <div className="mb-4 px-4 py-3 rounded-lg bg-red-50 text-red-700 text-sm">{error}</div>}

            <div className="my-project-students-layout">
                <main className="min-w-0">
                    {rows.length === 0 ? (
                                    <div className="card p-6 text-sm theme-text-muted">No student has been assigned to you yet. The H.O.D assigns supervisors once, at the start of the project year.</div>
                                ) : (
                                    <div className="card overflow-hidden">
                                        <div className="theme-sidebar text-white px-4 py-2 text-sm font-semibold">Your supervision list · {rows[0].sessionName} · {rows.length} student(s)</div>
                                        <table className="w-full text-sm text-left">
                                            <thead style={{ backgroundColor: 'var(--surface-soft)' }} className="theme-text-muted uppercase text-xs">
                                            <tr>
                                                <th className="px-4 py-2">Student name</th>
                                                <th className="px-4 py-2">Matric number</th>
                                                <th className="px-4 py-2">Programme</th>
                                            </tr>
                                            </thead>
                                            <tbody className="divide-y theme-border">
                                            {rows.map((r) => (
                                                <tr key={r.studentId}>
                                                    <td className="px-4 py-2 font-medium">{r.fullName}</td>
                                                    <td className="px-4 py-2">{r.matricNumber}</td>
                                                    <td className="px-4 py-2">{r.programme}</td>
                                                </tr>
                                            ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                </main>
                <aside className="min-w-0 space-y-4">
                    <section className="card p-4">
                        <h3 className="font-semibold mb-1">Supervisor group discussion</h3>
                        <p className="text-sm theme-text-muted mb-3">A shared discussion for you and only the students assigned to you in this academic session.</p>
                        <button onClick={() => setShowGroup(true)} disabled={!rows.length} className="accent-gradient text-white rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50">Open Group Discussion · {rows.length} students</button>
                    </section>
                    {rows.length > 0 && <section className="card p-4 mb-5">
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <div>
                                            <h3 className="font-semibold">Online Project Meeting</h3>
                                            <p className="text-sm theme-text-muted">Start an audio or video conference with your assigned project students. Students can join from their own CSDT-DAS accounts.</p>
                                        </div>
                                        {meetingAvailable ? <div className="flex flex-wrap gap-2">
                                            <button onClick={() => setPrimaryMeetingMode('AUDIO')} className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold border theme-border"><Mic size={16}/> Start audio meeting</button>
                                            <button onClick={() => setPrimaryMeetingMode('VIDEO')} className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold accent-gradient text-white"><Video size={16}/> Start video conference</button>
                                        </div> : <span className="text-xs theme-text-muted">{meetingStatusChecked ? 'Online meetings are not enabled on the active server yet.' : 'Checking online meeting availability…'}</span>}
                                    </div>
                                </section>}
                    {sessionId && <section className="card p-4 mb-5">
                                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                                        <h3 className="font-semibold">Co-supervised Students</h3>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="rounded-full border theme-border px-3 py-1 text-xs font-semibold">{coRows.length} activated member{coRows.length === 1 ? '' : 's'}</span>
                                            <button type="button" onClick={() => refreshCoMembers(true)} disabled={coRefreshing} className="rounded-lg border theme-border px-3 py-1.5 text-xs font-semibold disabled:opacity-50">{coRefreshing ? 'Checking…' : 'Check membership'}</button>
                                        </div>
                                    </div>
                                    <p className="text-sm theme-text-muted mb-1">A student becomes a member only after redeeming the private code. Activated students appear below; their primary supervisor remains unchanged.</p>
                                    <p className="text-xs theme-text-muted mb-3">Membership refreshes automatically every 10 seconds. {coLastChecked ? `Last checked ${coLastChecked.toLocaleTimeString()}.` : 'Checking membership…'}</p>
                                    <form onSubmit={issueCoInvitation} className="flex flex-wrap gap-2 mb-3">
                                        <input value={coMatric} onChange={e => setCoMatric(e.target.value.toUpperCase())} placeholder="Student matriculation number" className="border theme-border rounded-lg px-3 py-2 text-sm flex-1 min-w-[200px]"/>
                                        <button disabled={coBusy || !coMatric.trim()} className="accent-gradient text-white rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50">{coBusy ? 'Issuing…' : 'Issue private code'}</button>
                                        <button type="button" onClick={() => refreshCoMembers(true)} disabled={coRefreshing} className="border theme-border rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-50">{coRefreshing ? 'Checking…' : 'Check membership'}</button>
                                    </form>
                                    {coStatusMessage && <p role="status" aria-live="polite" className="mb-3 rounded-lg border theme-border px-3 py-2 text-sm">{coStatusMessage}</p>}
                                    {coInvite && <div className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/75 p-4" role="dialog" aria-modal="true" aria-labelledby="co-invite-code-title">
                                        <div className="w-full max-w-md rounded-2xl border theme-border bg-[var(--surface)] p-6 shadow-2xl">
                                            <div className="flex items-start justify-between gap-3">
                                                <div>
                                                    <h3 id="co-invite-code-title" className="text-lg font-bold">Co-supervision activation code issued</h3>
                                                    <p className="mt-1 text-sm theme-text-muted">Share this private code with {coInvite.studentName} ({coInvite.matricNumber}).</p>
                                                </div>
                                                <button type="button" onClick={() => setCoInvite(null)} aria-label="Close code dialog" className="rounded-lg border theme-border px-3 py-1 text-sm">Close</button>
                                            </div>
                                            <div className="mt-5 rounded-xl border-2 theme-border p-4 text-center">
                                                <p className="text-xs uppercase tracking-wide theme-text-muted">Activation code</p>
                                                <p className="my-3 select-all break-all font-mono text-2xl font-extrabold tracking-[0.18em]">{coInvite.code}</p>
                                                <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(coInvite.code); setCoCodeCopied(true) } catch { setCoCodeCopied(false) } }} className="accent-gradient rounded-lg px-4 py-2 text-sm font-semibold text-white">{coCodeCopied ? 'Copied' : 'Copy activation code'}</button>
                                            </div>
                                            <p className="mt-4 rounded-lg bg-amber-500/10 p-3 text-sm font-semibold">Status: Awaiting student redemption. The student is not yet an activated member. Their name will appear in your activated-members list after they redeem this code.</p>
                                            <p className="mt-3 text-xs theme-text-muted">Expires: {new Date(coInvite.expiresAt).toLocaleString('en-GB')}. A student without an account should select Create Student Account, enter their matriculation number and this code, then complete registration. An existing account holder should sign in and redeem the code.</p>
                                        </div>
                                    </div>}
                                    {coRows.length === 0 ? <p className="text-sm theme-text-muted">No students have activated co-supervision with you for this session.</p> :
                                        <div className="divide-y theme-border">{coRows.map((s, i) => <div key={s.matricNumber + i} className="py-3 flex flex-wrap items-center justify-between gap-2">
                                            <div className="min-w-0">
                                                <p className="text-sm font-semibold">{s.fullName}</p>
                                                <p className="text-xs theme-text-muted">{s.matricNumber} · {s.programme}</p>
                                                <span className="mt-1 inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-1 text-xs font-semibold text-emerald-700"><span aria-hidden="true">✓</span> Activated member</span>
                                            </div>
                                            <div className="flex gap-2">
                                                <button onClick={() => setCoGroup(s.relationshipId)} className="border theme-border rounded-lg px-3 py-2 text-xs">Group discussion</button>
                                                <button onClick={() => setCoMeeting({sessionId:s.sessionId, supervisorId:s.coSupervisorId, mode:'AUDIO'})} className="border theme-border rounded-lg px-3 py-2 text-xs">Audio meeting</button>
                                                <button onClick={() => setCoMeeting({sessionId:s.sessionId, supervisorId:s.coSupervisorId, mode:'VIDEO'})} className="accent-gradient text-white rounded-lg px-3 py-2 text-xs">Video meeting</button>
                                            </div>
                                        </div>)}</div>}
                                </section>}
                </aside>
            </div>
            {showGroup && rows[0]?.sessionId && <ProjectGroupChat sessionId={rows[0].sessionId} onClose={() => setShowGroup(false)} />}
            {chatTarget && <ProjectStudentChat sessionId={chatTarget.sessionId} studentUserId={chatTarget.studentUserId} onClose={() => setChatTarget(null)} />}
            {coGroup && <CoSupervisionGroupChat relationshipId={coGroup} onClose={() => setCoGroup(null)} />}
            {coMeeting && <ProjectMeeting sessionId={coMeeting.sessionId} supervisorId={coMeeting.supervisorId} mode={coMeeting.mode} onClose={() => setCoMeeting(null)} />}
            {primaryMeetingMode && rows[0]?.sessionId && <ProjectMeeting sessionId={rows[0].sessionId} mode={primaryMeetingMode} onClose={() => setPrimaryMeetingMode(null)} />}
        </div>
    )
}

export default MyProjectStudents

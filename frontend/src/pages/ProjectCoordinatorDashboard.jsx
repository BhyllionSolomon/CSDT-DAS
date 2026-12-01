import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { getAllSessions } from '../services/sessionService'
import { currentSessionOf } from '../utils/registrationHelpers'
import {
    getCoordinatorAccess, getCoordinatorDashboard, getCoordinatorConversation,
    sendCoordinatorMessage, errorOf,
} from '../services/projectSuiteService'
import { Donut, HBars } from '../components/ProjectCharts'

const field = 'border theme-border rounded-lg px-3 py-2 text-sm'
const stamp = (v) => v ? new Date(v).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '—'
const rating = (v) => v == null ? 'Not rated' : `${Number(v).toFixed(2)} / 5`

function Metric({ label, value, note }) {
    return <div className="card p-4 min-w-0">
        <p className="text-xs theme-text-muted">{label}</p>
        <p className="text-2xl font-bold mt-1 tabular-nums">{value}</p>
        {note && <p className="text-xs theme-text-muted mt-1">{note}</p>}
    </div>
}

function Conversation({ sessionId, supervisor, onClose, onError }) {
    const [conversation, setConversation] = useState(null)
    const [draft, setDraft] = useState('')
    const [busy, setBusy] = useState(false)

    useEffect(() => {
        let active = true
        getCoordinatorConversation(sessionId, supervisor.supervisorId)
            .then(result => { if (active) setConversation(result) })
            .catch(e => onError(errorOf(e)))
        const poll = window.setInterval(() => {
            getCoordinatorConversation(sessionId, supervisor.supervisorId)
                .then(result => { if (active) setConversation(result) })
                .catch(() => {})
        }, 8000)
        return () => { active = false; window.clearInterval(poll) }
    }, [sessionId, supervisor.supervisorId])

    async function send(e) {
        e.preventDefault()
        if (!draft.trim()) return
        setBusy(true)
        try {
            const result = await sendCoordinatorMessage({ sessionId, supervisorId: supervisor.supervisorId, content: draft.trim() })
            setConversation(result)
            setDraft('')
        } catch (e) { onError(errorOf(e)) }
        finally { setBusy(false) }
    }

    return <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3" onMouseDown={e => e.target === e.currentTarget && onClose()}>
        <div className="card w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="p-4 border-b theme-border flex items-center justify-between gap-3">
                <div><h3 className="font-semibold">Conversation with {supervisor.supervisor}</h3><p className="text-xs theme-text-muted">Messages refresh automatically every 8 seconds.</p></div>
                <button onClick={onClose} className="border theme-border rounded-lg px-3 py-1.5 text-sm">Close</button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-[240px]">
                {!conversation && <p className="text-sm theme-text-muted">Loading conversation…</p>}
                {conversation?.messages?.length === 0 && <p className="text-sm theme-text-muted text-center py-10">No messages yet. Start the conversation below.</p>}
                {conversation?.messages?.map(m => <div key={m.id} className={m.mine ? 'flex justify-end' : 'flex justify-start'}>
                    <div className={`max-w-[85%] rounded-2xl px-3 py-2 ${m.mine ? 'accent-gradient text-white' : ''}`} style={!m.mine ? { background: 'var(--surface-soft)' } : undefined}>
                        <p className="text-[11px] opacity-70 mb-1">{m.sender} · {stamp(m.createdAt)}</p>
                        <p className="text-sm whitespace-pre-wrap break-words">{m.content}</p>
                        {m.mine && <p className="text-[10px] opacity-70 text-right mt-1">{m.readAt ? 'Read' : 'Sent'}</p>}
                    </div>
                </div>)}
            </div>
            <form onSubmit={send} className="p-3 border-t theme-border flex gap-2">
                <textarea value={draft} onChange={e => setDraft(e.target.value)} rows={2} maxLength={2000}
                    placeholder="Write a message to this supervisor…" className={`${field} flex-1 resize-y`} />
                <button disabled={busy || !draft.trim()} className="accent-gradient text-white rounded-lg px-4 text-sm font-semibold disabled:opacity-50">{busy ? 'Sending…' : 'Send'}</button>
            </form>
        </div>
    </div>
}

function SupervisorInbox({ sessionId, sessionName, onError, error }) {
    const [conversation, setConversation] = useState(null)
    const [draft, setDraft] = useState('')
    const [busy, setBusy] = useState(false)

    useEffect(() => {
        let active = true
        const load = () => getCoordinatorConversation(sessionId, null)
            .then(result => { if (active) setConversation(result) })
            .catch(e => { if (active) onError(errorOf(e)) })
        load()
        const poll = window.setInterval(load, 8000)
        return () => { active = false; window.clearInterval(poll) }
    }, [sessionId])

    async function send(e) {
        e.preventDefault()
        if (!draft.trim()) return
        setBusy(true)
        try {
            const result = await sendCoordinatorMessage({ sessionId, content: draft.trim() })
            setConversation(result); setDraft('')
        } catch (e) { onError(errorOf(e)) }
        finally { setBusy(false) }
    }

    return <div className="max-w-3xl">
        <h2 className="text-2xl font-bold mb-1">Project Coordinator Messages</h2>
        <p className="theme-text-muted text-sm mb-5">Your conversation with the Project Coordinator · {sessionName}</p>
        {error && <div className="mb-4 px-4 py-3 rounded-lg bg-red-50 text-red-700 text-sm">{error}</div>}
        <div className="card overflow-hidden">
            <div className="p-4 border-b theme-border"><p className="font-semibold">{conversation?.coordinator || 'Project Coordinator'}</p><p className="text-xs theme-text-muted">Messages refresh automatically every 8 seconds.</p></div>
            <div className="p-4 min-h-[280px] max-h-[55vh] overflow-y-auto space-y-3">
                {!conversation && <p className="text-sm theme-text-muted">Loading messages…</p>}
                {conversation?.messages?.length === 0 && <p className="text-sm theme-text-muted text-center py-12">No messages yet. You can start a conversation with the Project Coordinator.</p>}
                {conversation?.messages?.map(m => <div key={m.id} className={m.mine ? 'flex justify-end' : 'flex justify-start'}>
                    <div className={`max-w-[85%] rounded-2xl px-3 py-2 ${m.mine ? 'accent-gradient text-white' : ''}`} style={!m.mine ? { background: 'var(--surface-soft)' } : undefined}>
                        <p className="text-[11px] opacity-70 mb-1">{m.sender} · {stamp(m.createdAt)}</p><p className="text-sm whitespace-pre-wrap">{m.content}</p>
                        {m.mine && <p className="text-[10px] opacity-70 text-right mt-1">{m.readAt ? 'Read' : 'Sent'}</p>}
                    </div>
                </div>)}
            </div>
            <form onSubmit={send} className="p-3 border-t theme-border flex gap-2">
                <textarea value={draft} onChange={e => setDraft(e.target.value)} rows={2} maxLength={2000} placeholder="Reply to the Project Coordinator…" className={`${field} flex-1`} />
                <button disabled={busy || !draft.trim()} className="accent-gradient text-white rounded-lg px-4 text-sm font-semibold disabled:opacity-50">{busy ? 'Sending…' : 'Send'}</button>
            </form>
        </div>
    </div>
}

export default function ProjectCoordinatorDashboard() {
    const [sessions, setSessions] = useState([])
    const [sessionId, setSessionId] = useState('')
    const [access, setAccess] = useState(null)
    const [data, setData] = useState(null)
    const [selectedSupervisor, setSelectedSupervisor] = useState(null)
    const [query, setQuery] = useState('')
    const [error, setError] = useState('')
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        Promise.all([getAllSessions(), getCoordinatorAccess()])
            .then(([rows, allowed]) => {
                setSessions(rows || [])
                setAccess(allowed?.allowed === true)
                const current = currentSessionOf(rows || [])
                if (current) setSessionId(String(current.id))
                else if (rows?.length) setSessionId(String(rows[0].id))
            })
            .catch(e => setError(errorOf(e)))
            .finally(() => setLoading(false))
    }, [])

    useEffect(() => {
        if (!sessionId || access !== true) return
        setData(null); setError('')
        getCoordinatorDashboard(Number(sessionId)).then(setData).catch(e => setError(errorOf(e)))
    }, [sessionId, access])

    const students = useMemo(() => (data?.students || []).filter(s =>
        !query.trim() || `${s.student} ${s.matric} ${s.supervisor} ${s.programme}`.toLowerCase().includes(query.trim().toLowerCase())
    ), [data, query])

    if (loading) return <p className="theme-text-muted">Loading project supervision workspace…</p>
    if (access === false) return sessionId ? <SupervisorInbox sessionId={Number(sessionId)} sessionName={sessions.find(s => String(s.id) === sessionId)?.name || ''} onError={setError} error={error} /> : <p className="theme-text-muted">Select an academic session to open your messages.</p>

    return <div className="max-w-7xl space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
            <div><h2 className="text-2xl font-bold mb-1">Final-Year Project Coordinator Dashboard</h2>
                <p className="theme-text-muted text-sm">Department-wide supervision monitoring, student progress, supervisor activity and follow-up.</p></div>
            <label className="text-sm">Academic session
                <select value={sessionId} onChange={e => setSessionId(e.target.value)} className={`${field} block mt-1 min-w-44`}>
                    {sessions.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
            </label>
        </div>

        {error && <div className="px-4 py-3 rounded-lg bg-red-50 text-red-700 text-sm">{error}</div>}
        {!data && !error && <p className="theme-text-muted">Loading supervision analytics…</p>}
        {data && <>
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
                <Metric label="Final-year students" value={data.totalStudents} note="Students with a published supervisor" />
                <Metric label="Supervisors" value={data.totalSupervisors} note="Eligible supervisors and assigned staff" />
                <Metric label="Meetings recorded" value={data.totalMeetings} note={`${data.attendedMeetings} attended · ${data.missedMeetings} missed`} />
                <Metric label="Students needing attention" value={data.studentsAtRisk} note={`${data.studentsWithoutMeetings} have no meeting recorded`} />
            </div>

            <div className="grid lg:grid-cols-2 gap-4">
                <div className="card p-4">
                    <h3 className="font-semibold mb-3">Overall project progress</h3>
                    <div className="flex items-center gap-5 flex-wrap">
                        <Donut size={150} sub="stages" data={[
                            { label: 'Approved', value: data.approvedStages },
                            { label: 'Not yet approved', value: Math.max(0, data.possibleStages - data.approvedStages) },
                        ]} />
                        <div><p className="text-3xl font-bold">{data.progressPercent}%</p><p className="text-xs theme-text-muted">Approved stage records across all students</p></div>
                    </div>
                </div>
                <div className="card p-4">
                    <h3 className="font-semibold mb-3">Supervision meeting attendance</h3>
                    <Donut size={150} sub="meetings" data={[
                        { label: 'Student attended', value: data.attendedMeetings },
                        { label: 'Student missed', value: data.missedMeetings },
                    ]} />
                    <p className="text-xs theme-text-muted mt-2">A missed meeting is counted only when a supervisor records the appointment as missed.</p>
                </div>
            </div>

            <div className="grid lg:grid-cols-2 gap-4">
                <div className="card p-4">
                    <h3 className="font-semibold mb-3">Average meetings per student by supervisor</h3>
                    <HBars suffix=" / student" data={data.supervisors.filter(s => s.students > 0).map(s => ({ label: s.supervisor, value: s.meetingsPerStudent }))} />
                </div>
                <div className="card p-4">
                    <h3 className="font-semibold mb-3">Approved project-stage progress by supervisor</h3>
                    <HBars suffix="%" max={100} data={data.supervisors.filter(s => s.students > 0).map(s => ({ label: s.supervisor, value: s.progressPercent }))} />
                </div>
            </div>

            <div className="grid lg:grid-cols-2 gap-4">
                <div className="card p-4">
                    <h3 className="font-semibold mb-3">Average supervisor-entered student rating</h3>
                    <HBars max={5} suffix="/5" data={data.supervisors.filter(s => s.averageStudentRating != null).map(s => ({ label: s.supervisor, value: s.averageStudentRating }))} />
                    <p className="text-xs theme-text-muted mt-2">Based on recorded diligence, communication, initiative and professional conduct ratings.</p>
                </div>
                <div className="card p-4">
                    <h3 className="font-semibold mb-3">Highest coordinator-rated students</h3>
                    {(data.students.filter(s => s.coordinatorRating != null).sort((a,b) => b.coordinatorRating - a.coordinatorRating).slice(0,5)).length === 0
                        ? <p className="text-sm theme-text-muted">No independent coordinator ratings have been recorded yet.</p>
                        : <ol className="space-y-2">{data.students.filter(s => s.coordinatorRating != null).sort((a,b) => b.coordinatorRating - a.coordinatorRating).slice(0,5).map((s,i) => <li key={s.supervisionId} className="flex justify-between gap-3 text-sm"><span>{i+1}. {s.student}<span className="block text-xs theme-text-muted">{s.supervisor}</span></span><b>{rating(s.coordinatorRating)}</b></li>)}</ol>}
                </div>
            </div>

            <div className="card p-4">
                <h3 className="font-semibold mb-3">Professional conduct rating by supervisor</h3>
                <HBars max={5} suffix="/5" data={data.supervisors.filter(s => s.averageConduct != null).map(s => ({ label: s.supervisor, value: s.averageConduct }))} />
                <p className="text-xs theme-text-muted mt-2">This rating records punctuality, respect, responsibility and professional behaviour as observed during supervision.</p>
            </div>

            <div className="card overflow-hidden">
                <div className="p-4 border-b theme-border">
                    <h3 className="font-semibold">Supervisor performance comparison</h3>
                    <p className="text-xs theme-text-muted mt-1">Compare recorded meetings, project progress, missed appointments and student engagement ratings. These are evidence-based indicators, not an automatic judgement of teaching quality.</p>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                        <thead className="theme-text-muted uppercase text-xs" style={{ background: 'var(--surface-soft)' }}>
                            <tr><th className="p-3">Supervisor</th><th className="p-3">Students</th><th className="p-3">Students met</th><th className="p-3">Meetings</th><th className="p-3">Missed</th><th className="p-3">No meeting logged</th><th className="p-3">Progress</th><th className="p-3">Supervisor rating</th><th className="p-3">Supervisor conduct avg</th><th className="p-3">Follow-up</th></tr>
                        </thead>
                        <tbody className="divide-y theme-border">
                            {data.supervisors.map(s => <tr key={s.supervisorId}>
                                <td className="p-3"><div className="font-medium">{s.supervisor}</div><div className="text-xs theme-text-muted">{s.designation}</div></td>
                                <td className="p-3 tabular-nums">{s.students}</td><td className="p-3 tabular-nums">{s.studentsWithMeetings}</td><td className="p-3 tabular-nums">{s.meetings}</td>
                                <td className="p-3 tabular-nums">{s.missed}</td><td className="p-3 tabular-nums">{s.studentsWithoutMeetings}</td>
                                <td className="p-3 tabular-nums">{s.progressPercent}%</td>
                                <td className="p-3">{rating(s.averageStudentRating)}<div className="text-[11px] theme-text-muted">{s.studentsRated} rated</div></td>
                                <td className="p-3">{rating(s.averageConduct)}</td>
                                <td className="p-3"><button onClick={() => { setError(''); setSelectedSupervisor(s) }} className="text-xs font-semibold accent-gradient text-white rounded-lg px-3 py-2">Message</button></td>
                            </tr>)}
                            {data.supervisors.length === 0 && <tr><td colSpan="10" className="p-5 text-sm theme-text-muted">No supervisors are configured for this session.</td></tr>}
                        </tbody>
                    </table>
                </div>
            </div>

            <div className="card overflow-hidden">
                <div className="p-4 border-b theme-border flex flex-wrap items-center justify-between gap-3">
                    <div><h3 className="font-semibold">Student activity and individual performance</h3>
                        <p className="text-xs theme-text-muted mt-1">Open a student's record to inspect meetings and progress or rate diligence, communication, initiative and professional conduct. Use Follow up to ask a supervisor to update a missing meeting or no-show record.</p></div>
                    <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search student, matric or supervisor" className={field + ' w-full sm:w-72'} />
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                        <thead className="theme-text-muted uppercase text-xs" style={{ background: 'var(--surface-soft)' }}>
                            <tr><th className="p-3">Student</th><th className="p-3">Supervisor</th><th className="p-3">Progress</th><th className="p-3">Meetings</th><th className="p-3">Last meeting</th><th className="p-3">Last recorded activity</th><th className="p-3">Supervisor rating</th><th className="p-3">Supervisor conduct</th><th className="p-3">Coordinator rating</th><th className="p-3">Activity status</th><th className="p-3">Record</th></tr>
                        </thead>
                        <tbody className="divide-y theme-border">
                            {students.map(s => <tr key={s.supervisionId}>
                                <td className="p-3"><div className="font-medium">{s.student}</div><div className="text-xs theme-text-muted">{s.matric} · {s.programme}</div></td>
                                <td className="p-3">{s.supervisor}</td>
                                <td className="p-3">{s.progressPercent}%<div className="h-1.5 rounded-full mt-1 w-24" style={{ background: 'var(--surface-soft)' }}><div className="h-full rounded-full accent-gradient" style={{ width: `${s.progressPercent}%` }} /></div></td>
                                <td className="p-3">{s.attended} attended / {s.missed} missed</td>
                                <td className="p-3 whitespace-nowrap">{s.lastMeeting || 'None recorded'}</td>
                                <td className="p-3 whitespace-nowrap">{stamp(s.latestActivity)}</td>
                                <td className="p-3">{rating(s.studentRating)}</td>
                                <td className="p-3">{s.conduct == null ? 'Not rated' : `${s.conduct}/5`}</td>
                                <td className="p-3">{rating(s.coordinatorRating)}</td>
                                <td className="p-3"><span className={`text-xs rounded-full px-2 py-1 ${s.severity === 'ON_TRACK' ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>{s.severity.replaceAll('_', ' ')}</span></td>
                                <td className="p-3 whitespace-nowrap"><Link to={`/project-cases/${s.supervisionId}?tab=assessment`} className="font-semibold text-xs underline" style={{ color: 'var(--accent)' }}>Review / rate</Link>{(s.noMeetingRecorded || s.missed > 0) && <button onClick={() => setSelectedSupervisor(data.supervisors.find(x => x.supervisorId === s.supervisorId) || { supervisorId: s.supervisorId, supervisor: s.supervisor })} className="block mt-1 text-xs font-semibold underline" style={{ color: 'var(--accent)' }}>Follow up with supervisor</button>}</td>
                            </tr>)}
                            {students.length === 0 && <tr><td colSpan="11" className="p-5 text-sm theme-text-muted">No student matches this search.</td></tr>}
                        </tbody>
                    </table>
                </div>
            </div>
        </>}
        {selectedSupervisor && <Conversation sessionId={Number(sessionId)} supervisor={selectedSupervisor} onClose={() => setSelectedSupervisor(null)} onError={setError} />}
    </div>
}

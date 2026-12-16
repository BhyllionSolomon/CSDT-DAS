import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { getAllSessions } from '../services/sessionService'
import { currentSessionOf } from '../utils/registrationHelpers'
import {
    getCoordinatorAccess, getCoordinatorDashboard, getCoordinatorConversation,
    sendCoordinatorMessage, editCoordinatorMessage, getCoordinatorInbox, getUnreadCoordinatorMessages, errorOf,
} from '../services/projectSuiteService'
import { Donut, HBars, TrendLine } from '../components/ProjectCharts'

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
    const [editingId, setEditingId] = useState(null)
    const [editDraft, setEditDraft] = useState('')
    const [selectedMessage, setSelectedMessage] = useState(null)
    const longPressTimer = useRef(null)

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

    function beginEdit(m) { if (!m?.mine || !m.content) return; setSelectedMessage(null); setEditingId(m.id); setEditDraft(m.content) }
    async function saveEdit() {
        if (!editingId || !editDraft.trim()) return
        setBusy(true)
        try { setConversation(await editCoordinatorMessage(editingId, editDraft.trim())); setEditingId(null); setEditDraft('') }
        catch (e) { onError(errorOf(e)) }
        finally { setBusy(false) }
    }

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
                <div><h3 className="font-semibold">Message recipient: {supervisor.supervisor}</h3><p className="text-xs theme-text-muted">You are sending messages to this supervisor. Each message displays its sender, recipient and read status.</p></div>
                <button onClick={onClose} className="border theme-border rounded-lg px-3 py-1.5 text-sm">Close</button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-[240px]">
                {!conversation && <p className="text-sm theme-text-muted">Loading conversation…</p>}
                {conversation?.messages?.length === 0 && <p className="text-sm theme-text-muted text-center py-10">No messages yet. Start the conversation below.</p>}
                {conversation?.messages?.map(m => <div key={m.id} onContextMenu={e => {if(m.mine){e.preventDefault();setSelectedMessage(m.id)}}} onTouchStart={() => {if(m.mine)longPressTimer.current=window.setTimeout(()=>setSelectedMessage(m.id),550)}} onTouchEnd={() => window.clearTimeout(longPressTimer.current)} onTouchMove={() => window.clearTimeout(longPressTimer.current)} className={m.mine ? 'flex justify-end' : 'flex justify-start'}>
                    <div className={`max-w-[85%] rounded-2xl px-3 py-2 ${m.mine ? 'accent-gradient text-white' : ''}`} style={!m.mine ? { background: 'var(--surface-soft)' } : undefined}>
                        <p className="text-[11px] opacity-70 mb-1">From: {m.sender} · To: {m.recipientId === supervisor.supervisorId ? supervisor.supervisor : 'You'} · {stamp(m.createdAt)}</p>
                        {editingId===m.id?<div className="space-y-2 min-w-[240px]"><textarea value={editDraft} onChange={e=>setEditDraft(e.target.value)} rows={3} maxLength={2000} className="w-full rounded-lg p-2 text-sm text-slate-900"/><div className="flex justify-end gap-2"><button type="button" onClick={()=>{setEditingId(null);setEditDraft('')}}>Cancel</button><button type="button" disabled={busy||!editDraft.trim()} onClick={saveEdit}>Save edit</button></div></div>:<p className="text-sm whitespace-pre-wrap break-words">{m.content}</p>}
                        {m.editedAt&&<p className="text-[10px] opacity-70">Edited</p>}{m.mine&&editingId!==m.id&&<button type="button" onClick={()=>beginEdit(m)} className="text-[11px] underline mt-1">Edit</button>}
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
        {selectedMessage && <div className="fixed inset-0 z-[60] pointer-events-none" role="dialog" aria-label="Message actions"><div className="fixed bottom-6 left-1/2 -translate-x-1/2 rounded-xl border theme-border p-2 shadow-xl pointer-events-auto flex gap-2" style={{background:'var(--surface)'}}><button type="button" onClick={()=>{const m=conversation?.messages?.find(x=>String(x.id)===String(selectedMessage));if(m)beginEdit(m)}} className="accent-gradient text-white rounded-lg px-5 py-2 text-sm font-semibold">Edit message</button><button type="button" onClick={()=>setSelectedMessage(null)} className="rounded-lg px-4 py-2 text-sm">Cancel</button></div></div>}
    </div>
}

function SupervisorInbox({ onError, error }) {
    const [messages, setMessages] = useState([])
    const [selected, setSelected] = useState(null)
    const [conversation, setConversation] = useState(null)
    const [draft, setDraft] = useState('')
    const [busy, setBusy] = useState(false)
    const [query, setQuery] = useState('')
    const [filter, setFilter] = useState('all')
    const [editingId, setEditingId] = useState(null)
    const [editDraft, setEditDraft] = useState('')
    const [selectedMessage, setSelectedMessage] = useState(null)
    const longPressTimer = useRef(null)

    useEffect(() => {
        let active = true
        const load = () => getCoordinatorInbox().then(rows => { if (active) setMessages(rows || []) }).catch(e => { if (active) onError(errorOf(e)) })
        load()
        const poll = window.setInterval(load, 10000)
        return () => { active = false; window.clearInterval(poll) }
    }, [])

    useEffect(() => {
        if (!selected) return
        let active = true
        const load = () => getCoordinatorConversation(selected.sessionId, selected.supervisorId).then(result => { if (active) setConversation(result) }).catch(e => { if (active) onError(errorOf(e)) })
        setConversation(null)
        load()
        const poll = window.setInterval(load, 8000)
        return () => { active = false; window.clearInterval(poll) }
    }, [selected?.sessionId, selected?.supervisorId])

    function beginEdit(m) { if (!m?.mine || !m.content) return; setSelectedMessage(null); setEditingId(m.id); setEditDraft(m.content) }
    async function saveEdit() {
        if (!editingId || !editDraft.trim() || !selected) return
        setBusy(true)
        try { setConversation(await editCoordinatorMessage(editingId, editDraft.trim())); setEditingId(null); setEditDraft(''); setMessages(await getCoordinatorInbox()) }
        catch (e) { onError(errorOf(e)) }
        finally { setBusy(false) }
    }

    async function send(e) {
        e.preventDefault()
        if (!selected || !draft.trim()) return
        setBusy(true)
        try {
            const result = await sendCoordinatorMessage({ sessionId: selected.sessionId, supervisorId: selected.supervisorId, content: draft.trim() })
            setConversation(result)
            setDraft('')
            const rows = await getCoordinatorInbox()
            setMessages(rows || [])
        } catch (e) { onError(errorOf(e)) }
        finally { setBusy(false) }
    }

    const visible = messages.filter(m =>
        (filter === 'all' || (filter === 'unread' ? m.unread : !m.unread)) &&
        (!query.trim() || (m.sender + ' ' + m.content + ' ' + m.sessionName + ' ' + m.supervisor).toLowerCase().includes(query.trim().toLowerCase()))
    )

    return <div className="max-w-6xl space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
            <div><h2 className="text-2xl font-bold mb-1">Inbox</h2><p className="theme-text-muted text-sm">Messages addressed to you, showing who sent each message.</p></div>
            <span className="text-sm theme-text-muted">{messages.length} received message{messages.length === 1 ? '' : 's'}</span>
        </div>
        {error && <div className="px-4 py-3 rounded-lg bg-red-50 text-red-700 text-sm">{error}</div>}
        <section className="card overflow-hidden">
            <div className="p-3 sm:p-4 border-b theme-border flex flex-col sm:flex-row gap-3">
                <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search sender or message…" className={field + ' flex-1 min-w-0'} />
                <select value={filter} onChange={e => setFilter(e.target.value)} className={field} aria-label="Filter inbox messages"><option value="all">All messages</option><option value="unread">Unread</option><option value="read">Read</option></select>
            </div>
            {visible.length === 0 ? <div className="p-8 text-center"><p className="font-semibold">No messages found</p><p className="text-sm theme-text-muted mt-1">{messages.length ? 'Try another search or filter.' : 'Messages sent directly to you will appear here.'}</p></div> :
            <div className="divide-y theme-border">{visible.map(m => <button key={m.id} type="button" onClick={() => { setSelected(m); setDraft(''); onError('') }} className={'w-full text-left p-4 hover:bg-black/5 dark:hover:bg-white/5 transition-colors ' + (selected?.id === m.id ? 'bg-black/5 dark:bg-white/5' : '')}>
                <div className="flex items-start justify-between gap-3"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><strong className="text-sm">{m.sender}</strong>{m.unread && <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold bg-blue-100 text-blue-800">Unread</span>}</div>
                <p className="text-sm mt-1 line-clamp-2">{m.content}</p><p className="text-xs theme-text-muted mt-2">{m.sessionName} · Project supervisor: {m.supervisor}</p></div><time className="text-xs theme-text-muted whitespace-nowrap">{stamp(m.createdAt)}</time></div>
            </button>)}</div>}
        </section>
        {selected && <section className="card overflow-hidden">
            <div className="p-4 border-b theme-border flex items-start justify-between gap-3"><div><h3 className="font-semibold">Conversation with {selected.sender}</h3><p className="text-xs theme-text-muted mt-1">{selected.sessionName} · Project supervisor: {selected.supervisor}</p></div><button type="button" onClick={() => { setSelected(null); setConversation(null) }} className="border theme-border rounded-lg px-3 py-1.5 text-sm">Close</button></div>
            <div className="p-4 min-h-[220px] max-h-[55vh] overflow-y-auto space-y-3">
                {!conversation && <p className="text-sm theme-text-muted">Loading conversation…</p>}
                {conversation?.messages?.map(m => <div key={m.id} onContextMenu={e=>{if(m.mine){e.preventDefault();setSelectedMessage(m.id)}}} onTouchStart={()=>{if(m.mine)longPressTimer.current=window.setTimeout(()=>setSelectedMessage(m.id),550)}} onTouchEnd={()=>window.clearTimeout(longPressTimer.current)} onTouchMove={()=>window.clearTimeout(longPressTimer.current)} className={m.mine?'flex justify-end':'flex justify-start'}><div className={'max-w-[88%] rounded-2xl px-3 py-2 ' + (m.mine ? 'accent-gradient text-white' : '')} style={!m.mine ? { background: 'var(--surface-soft)' } : undefined}><p className="text-[11px] opacity-70 mb-1">From: {m.sender} · {stamp(m.createdAt)}</p>{editingId===m.id?<div className="space-y-2 min-w-[240px]"><textarea value={editDraft} onChange={e=>setEditDraft(e.target.value)} rows={3} maxLength={2000} className="w-full rounded-lg p-2 text-sm text-slate-900"/><div className="flex justify-end gap-2"><button type="button" onClick={()=>{setEditingId(null);setEditDraft('')}}>Cancel</button><button type="button" disabled={busy||!editDraft.trim()} onClick={saveEdit}>Save edit</button></div></div>:<p className="text-sm whitespace-pre-wrap break-words">{m.content}</p>}{m.editedAt&&<p className="text-[10px] opacity-70">Edited</p>}{m.mine&&editingId!==m.id&&<button type="button" onClick={()=>beginEdit(m)} className="text-[11px] underline mt-1">Edit</button>}{m.mine&&<p className="text-[10px] opacity-70 text-right mt-1">{m.readAt?'Read':'Sent'}</p>}</div></div>)}
                {conversation?.messages?.length === 0 && <p className="text-sm theme-text-muted text-center py-8">No conversation messages are available.</p>}
            </div>
            <form onSubmit={send} className="p-3 border-t theme-border flex flex-col sm:flex-row gap-2"><textarea value={draft} onChange={e => setDraft(e.target.value)} rows={2} maxLength={2000} placeholder={'Reply to ' + selected.sender + '…'} className={field + ' flex-1 resize-y'} /><button disabled={busy || !draft.trim()} className="accent-gradient text-white rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50">{busy ? 'Sending…' : 'Send reply'}</button></form>
        </section>}
        {selectedMessage && <div className="fixed inset-0 z-[60] pointer-events-none" role="dialog" aria-label="Message actions"><div className="fixed bottom-6 left-1/2 -translate-x-1/2 rounded-xl border theme-border p-2 shadow-xl pointer-events-auto flex gap-2" style={{background:'var(--surface)'}}><button type="button" onClick={()=>{const m=conversation?.messages?.find(x=>String(x.id)===String(selectedMessage));if(m)beginEdit(m)}} className="accent-gradient text-white rounded-lg px-5 py-2 text-sm font-semibold">Edit message</button><button type="button" onClick={()=>setSelectedMessage(null)} className="rounded-lg px-4 py-2 text-sm">Cancel</button></div></div>}
    </div>
}
export default function ProjectCoordinatorDashboard() {
    const [searchParams] = useSearchParams()
    const messagesView = searchParams.get('view') === 'messages'
    const [sessions, setSessions] = useState([])
    const [sessionId, setSessionId] = useState('')
    const [access, setAccess] = useState(null)
    const [data, setData] = useState(null)
    const [selectedSupervisor, setSelectedSupervisor] = useState(null)
    const [query, setQuery] = useState('')
    const [error, setError] = useState('')
    const [loading, setLoading] = useState(true)
    const [unread, setUnread] = useState([])

    useEffect(() => {
        Promise.all([getAllSessions(), getCoordinatorAccess()])
            .then(([rows, allowed]) => {
                setSessions(rows || [])
                setAccess(allowed?.allowed === true
                    ? { allowed: true, departmentWide: allowed.departmentWide === true }
                    : false)
                const current = currentSessionOf(rows || [])
                if (current) setSessionId(String(current.id))
                else if (rows?.length) setSessionId(String(rows[0].id))
            })
            .catch(e => setError(errorOf(e)))
            .finally(() => setLoading(false))
    }, [])

    useEffect(() => {
        if (!sessionId) return
        let active = true
        const load = () => getUnreadCoordinatorMessages().then(rows => { if (active) setUnread(rows || []) }).catch(() => {})
        load()
        const timer = window.setInterval(load, 10000)
        return () => { active = false; window.clearInterval(timer) }
    }, [sessionId])

    useEffect(() => {
        if (!sessionId || access?.allowed !== true) return
        setData(null); setError('')
        getCoordinatorDashboard(Number(sessionId)).then(setData).catch(e => setError(errorOf(e)))
    }, [sessionId, access])

    const departmentWide = access?.departmentWide === true

    const students = useMemo(() => (data?.students || []).filter(s =>
        !query.trim() || `${s.student} ${s.matric} ${s.supervisor} ${s.programme}`.toLowerCase().includes(query.trim().toLowerCase())
    ), [data, query])

    if (loading) return <p className="theme-text-muted">Loading project supervision workspace…</p>
    if (messagesView || access === false) return <SupervisorInbox onError={setError} error={error} />

    if (messagesView) return <div className="max-w-5xl space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
                <h2 className="text-2xl font-bold mb-1">Project Messages</h2>
                <p className="theme-text-muted text-sm">Open a supervisor conversation, read messages and send a reply.</p>
            </div>
            <div className="flex items-center gap-2">
                <label className="text-sm">Academic session
                    <select value={sessionId} onChange={e => setSessionId(e.target.value)} className={`${field} block mt-1 min-w-44`}>
                        {sessions.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                </label>
                <Link to="/project-coordinator" className="mt-5 border theme-border rounded-lg px-3 py-2 text-sm">Back to dashboard</Link>
            </div>
        </div>
        {error && <div className="px-4 py-3 rounded-lg bg-red-50 text-red-700 text-sm">{error}</div>}
        {!data && <p className="theme-text-muted">Loading supervisor conversations…</p>}
        {data && <section className="card overflow-hidden">
            <div className="p-4 border-b theme-border">
                <h3 className="font-semibold">Supervisors</h3>
                <p className="text-xs theme-text-muted mt-1">Select a supervisor to open the conversation.</p>
            </div>
            <div className="divide-y theme-border">
                {(data.supervisors || []).map(s => <button key={s.supervisorId} onClick={() => { setError(''); setSelectedSupervisor(s) }}
                    className="w-full text-left p-4 hover:bg-black/5 dark:hover:bg-white/5 flex items-center justify-between gap-3">
                    <span><strong className="block">{s.supervisor}</strong><span className="text-xs theme-text-muted">{s.students} assigned project students</span></span>
                    <span className="text-sm font-semibold" style={{ color: 'var(--accent)' }}>Open messages →</span>
                </button>)}
                {data.supervisors?.length === 0 && <p className="p-5 text-sm theme-text-muted">No supervisors are available for this session.</p>}
            </div>
        </section>}
        {selectedSupervisor && <Conversation sessionId={Number(sessionId)} supervisor={selectedSupervisor} onClose={() => setSelectedSupervisor(null)} onError={setError} />}
    </div>

    return <div className="max-w-7xl space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
            <div><h2 className="text-2xl font-bold mb-1">Final-Year Project Coordinator Dashboard</h2>
                <p className="theme-text-muted text-sm">{departmentWide ? 'Department-wide supervision monitoring, student progress and follow-up.' : 'Your private supervision analytics, student progress and follow-up.'}</p></div>
            <label className="text-sm">Academic session
                <select value={sessionId} onChange={e => setSessionId(e.target.value)} className={`${field} block mt-1 min-w-44`}>
                    {sessions.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
            </label>
        </div>

        {error && <div className="px-4 py-3 rounded-lg bg-red-50 text-red-700 text-sm">{error}</div>}
        {unread.length > 0 && <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
            <p className="font-semibold">New message alert · {unread.length} unread</p>
            {unread.slice(0, 6).map(m => <div key={m.id} className="mt-2 border-t border-amber-200 pt-2 text-sm flex flex-wrap items-center justify-between gap-2">
                <div><p><strong>From: {m.sender}</strong> · To: {m.recipient} · {stamp(m.createdAt)}</p><p>{m.content}</p><p className="text-xs">Supervisor: {m.supervisor}</p></div>
                <button onClick={() => { const s=data?.supervisors?.find(x=>x.supervisorId===m.supervisorId); if(s) setSelectedSupervisor(s); }} className="rounded-lg px-3 py-2 text-xs font-semibold accent-gradient text-white">Open conversation</button>
            </div>)}
        </div>}
        {!data && !error && <p className="theme-text-muted">Loading supervision analytics…</p>}
        {data && <>
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
                <Metric label="Final-year students" value={data.totalStudents} note="Students with a published supervisor" />
                <Metric label="Supervisors" value={data.totalSupervisors} note="Eligible supervisors and assigned staff" />
                <Metric label="Meetings recorded" value={data.totalMeetings} note={`${data.attendedMeetings} attended · ${data.missedMeetings} missed`} />
                <Metric label="Students needing attention" value={data.studentsAtRisk} note={`${data.studentsWithoutMeetings} have no meeting recorded`} />
            </div>

            <section className="card p-4">
                <h3 className="font-semibold">Project management analytics</h3>
                <p className="text-xs theme-text-muted mt-1 mb-3">Open only the analysis you need. {departmentWide ? "Percentages are calculated against the selected session's department-wide totals." : "These figures cover only the project students assigned to your supervision."}</p>
                <div className="space-y-2">
                    <details className="border theme-border rounded-lg p-3">
                        <summary className="font-semibold cursor-pointer">Interactive pie charts · {departmentWide ? 'department totals' : 'your supervision totals'}</summary>
                        <div className="grid md:grid-cols-2 gap-5 pt-4">
                            <div><h4 className="text-sm font-semibold mb-2">Meeting outcomes ({data.totalMeetings} total)</h4><Donut size={160} sub="meetings" data={[{label:'Attended',value:data.attendedMeetings},{label:'Missed',value:data.missedMeetings}]} /><p className="text-xs theme-text-muted mt-2">Hover over a segment to inspect its exact count.</p></div>
                            <div><h4 className="text-sm font-semibold mb-2">Project-stage completion ({data.possibleStages} total)</h4><Donut size={160} sub="stage records" data={[{label:'Approved',value:data.approvedStages},{label:'Pending / not approved',value:Math.max(0,data.possibleStages-data.approvedStages)}]} /></div>
                            {departmentWide && <div className="md:col-span-2"><h4 className="text-sm font-semibold mb-2">Each lecturer's share of all recorded meetings</h4><Donut size={190} sub="all lecturers" data={data.supervisors.filter(s=>s.meetings>0).map(s=>({label:s.supervisor,value:s.meetings}))}/><p className="text-xs theme-text-muted mt-2">The percentage beside each lecturer is their contribution to the department's total recorded meetings. Hover over each segment for the count and percentage.</p></div>}
                        </div>
                    </details>
                    {departmentWide && <details className="border theme-border rounded-lg p-3">
                        <summary className="font-semibold cursor-pointer">Interactive bar charts · lecturer comparison</summary>
                        <div className="space-y-5 pt-4">
                            <div><h4 className="text-sm font-semibold mb-2">Share of all recorded meetings</h4><HBars suffix="%" max={100} data={data.supervisors.map(s=>({label:s.supervisor,value:s.meetingSharePercent}))}/><p className="text-xs theme-text-muted mt-2">Each lecturer's percentage is their meetings divided by all meetings recorded in this session.</p></div>
                            <div><h4 className="text-sm font-semibold mb-2">Supervisee meeting coverage</h4><HBars suffix="%" max={100} data={data.supervisors.map(s=>({label:s.supervisor,value:s.meetingCoveragePercent}))}/><p className="text-xs theme-text-muted mt-2">Percentage of the lecturer's assigned students with at least one recorded meeting. Zero means no assigned student has a meeting logged; 100 means every assigned student does.</p></div>
                            <div><h4 className="text-sm font-semibold mb-2">Student attendance at recorded meetings</h4><HBars suffix="%" max={100} data={data.supervisors.filter(s=>s.meetings>0).map(s=>({label:s.supervisor,value:s.attendancePercent}))}/></div>
                            <div><h4 className="text-sm font-semibold mb-2">Approved project-stage progress</h4><HBars suffix="%" max={100} data={data.supervisors.map(s=>({label:s.supervisor,value:s.progressPercent}))}/></div>
                        </div>
                    </details>}
                    <details className="border theme-border rounded-lg p-3">
                        <summary className="font-semibold cursor-pointer">Interactive activity trend graph · month by month</summary>
                        <div className="pt-4"><TrendLine data={data.activityTrend || []} series={[{key:'meetings',label:'Meetings recorded',color:'#3b82f6'},{key:'attended',label:'Attended',color:'#16a34a'},{key:'missed',label:'Missed',color:'#ef4444'}]}/><p className="text-xs theme-text-muted mt-2">The trend uses the recorded meeting dates in the selected academic session. Hover over graph points to inspect monthly totals.</p></div>
                    </details>
                    {departmentWide && <details className="border theme-border rounded-lg p-3">
                        <summary className="font-semibold cursor-pointer">Lecturer performance register · totals and percentages</summary>
                        <div className="overflow-x-auto pt-3"><table className="w-full text-sm text-left"><thead className="theme-text-muted text-xs uppercase"><tr><th className="p-2">Lecturer</th><th className="p-2">Students</th><th className="p-2">Meetings</th><th className="p-2">Share of total</th><th className="p-2">Coverage</th><th className="p-2">Attendance</th><th className="p-2">Progress</th></tr></thead><tbody className="divide-y theme-border">{data.supervisors.map(s=><tr key={s.supervisorId}><td className="p-2 font-medium">{s.supervisor}</td><td className="p-2">{s.students}</td><td className="p-2">{s.meetings}</td><td className="p-2">{s.meetingSharePercent}%</td><td className="p-2">{s.meetingCoveragePercent}%</td><td className="p-2">{s.meetings ? s.attendancePercent+'%' : '—'}</td><td className="p-2">{s.progressPercent}%</td></tr>)}</tbody></table></div>
                    </details>}
                    {departmentWide && <details className="border theme-border rounded-lg p-3">
                        <summary className="font-semibold cursor-pointer">Zero activity and full coverage watchlist</summary>
                        <div className="grid md:grid-cols-2 gap-4 pt-3"><div><h4 className="text-sm font-semibold mb-2">0% meeting coverage</h4>{data.supervisors.filter(s=>s.students>0 && s.meetingCoveragePercent===0).map(s=><p key={s.supervisorId} className="text-sm py-1">{s.supervisor} · 0 of {s.students} students met</p>)}{!data.supervisors.some(s=>s.students>0 && s.meetingCoveragePercent===0)&&<p className="text-sm theme-text-muted">No assigned lecturer is currently at 0%.</p>}</div><div><h4 className="text-sm font-semibold mb-2">100% meeting coverage</h4>{data.supervisors.filter(s=>s.students>0 && s.meetingCoveragePercent===100).map(s=><p key={s.supervisorId} className="text-sm py-1">{s.supervisor} · all {s.students} students met</p>)}{!data.supervisors.some(s=>s.students>0 && s.meetingCoveragePercent===100)&&<p className="text-sm theme-text-muted">No lecturer has reached 100% coverage yet.</p>}</div></div>
                    </details>}
                    <details className="border theme-border rounded-lg p-3">
                        <summary className="font-semibold cursor-pointer">Prompt attention to student needs · measurement status</summary>
                        <p className="text-sm theme-text-muted pt-3">This measure is not yet reliably quantifiable: the current project records capture meetings and project stages, but do not record when a student first raises a request or when a supervisor responds. A response-time metric must not be guessed from meeting counts. The system needs a student support/request log with submitted time, first response time and resolution status before this chart can report a valid percentage.</p>
                    </details>
                </div>
            </section>

            <details className="card overflow-hidden">
                <summary className="p-4 cursor-pointer font-semibold">{departmentWide ? 'Supervisor performance overview · Show / hide' : 'My supervision report · Show / hide'}</summary>
                <div className="p-4 border-t theme-border">
                    <h3 className="font-semibold">{departmentWide ? 'Supervisor performance overview' : 'My supervision report'}</h3>
                    <p className="text-xs theme-text-muted mt-1">{departmentWide ? 'Review recorded meetings, project progress, missed appointments and student engagement ratings. These are evidence-based indicators, not an automatic judgement of teaching quality.' : 'Review your recorded meetings, project progress, missed appointments and student engagement ratings for this session.'}</p>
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
            </details>

            <details className="card overflow-hidden">
                <summary className="p-4 cursor-pointer font-semibold">{departmentWide ? 'Student activity and individual performance · Show / hide' : 'My project students · Show / hide'}</summary>
                <div className="p-4 border-t theme-border flex flex-wrap items-center justify-between gap-3">
                    <div><h3 className="font-semibold">{departmentWide ? 'Student activity and individual performance' : 'My project students and their progress'}</h3>
                        <p className="text-xs theme-text-muted mt-1">Open a student's record to inspect meetings and progress or rate diligence, communication, initiative and professional conduct. Use Follow up to ask a supervisor to update a missing meeting or no-show record.</p></div>
                    <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search student or matric number" className={field + ' w-full sm:w-72'} />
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
                                <td className="p-3 whitespace-nowrap"><Link to={`/project-cases/${s.supervisionId}?tab=assessment`} className="font-semibold text-xs underline" style={{ color: 'var(--accent)' }}>Review / rate</Link>{departmentWide && (s.noMeetingRecorded || s.missed > 0) && <button onClick={() => setSelectedSupervisor(data.supervisors.find(x => x.supervisorId === s.supervisorId) || { supervisorId: s.supervisorId, supervisor: s.supervisor })} className="block mt-1 text-xs font-semibold underline" style={{ color: 'var(--accent)' }}>Follow up with supervisor</button>}</td>
                            </tr>)}
                            {students.length === 0 && <tr><td colSpan="11" className="p-5 text-sm theme-text-muted">No student matches this search.</td></tr>}
                        </tbody>
                    </table>
                </div>
            </details>
        </>}
        {selectedSupervisor && <Conversation sessionId={Number(sessionId)} supervisor={selectedSupervisor} onClose={() => setSelectedSupervisor(null)} onError={setError} />}
    </div>
}

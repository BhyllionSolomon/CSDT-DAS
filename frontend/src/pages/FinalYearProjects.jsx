import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { getAllSessions } from '../services/sessionService'
import { currentSessionOf } from '../utils/registrationHelpers'
import { DESIGNATIONS, designationLabel } from '../utils/projects'
import {
    getStaff, saveStaff, getAssignments, getAllAssignments, searchAssignments, searchUnassignedStudents, assignUnassignedStudent, getLatestDraft, createDraft, moveDraftItem, publishDraft, reassignAssignment,
} from '../services/projectService'

const msg = (err) => err.response?.data?.message || err.message
const when = (v) => (v ? new Date(v).toLocaleString('en-GB') : '—')

export default function FinalYearProjects() {
    const { user } = useAuth()
    const isHod = ['HOD', 'ADMIN'].includes(String(user?.role || '').toUpperCase())
    const [sessions, setSessions] = useState([])
    const [sessionId, setSessionId] = useState('')
    const [staff, setStaff] = useState([])
    const canManageHierarchy = isHod || staff.some(s => s.username === user?.username && (s.coordinator || s.assistantCoordinator))
    const canViewCgpa = canManageHierarchy
    const [assignments, setAssignments] = useState([])
    const [allAssignments, setAllAssignments] = useState([])
    const [searchedAssignments, setSearchedAssignments] = useState([])
    const [assignmentSupervisor, setAssignmentSupervisor] = useState({})
    const [assignmentSearch, setAssignmentSearch] = useState('')
    const [unassignedLookup, setUnassignedLookup] = useState('')
    const [unassignedMatches, setUnassignedMatches] = useState([])
    const [unassignedSupervisor, setUnassignedSupervisor] = useState({})
    const [boardReassignItemId, setBoardReassignItemId] = useState(null)
    const [boardSupervisorId, setBoardSupervisorId] = useState('')
    const [draft, setDraft] = useState(null)
    const [unassignedSearch, setUnassignedSearch] = useState('')
    const [showSettings, setShowSettings] = useState(false)
    const [showHistory, setShowHistory] = useState(false)
    const [loading, setLoading] = useState(true)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const [message, setMessage] = useState('')

    useEffect(() => {
        getAllSessions().then((rows) => {
            setSessions(rows || [])
            const current = currentSessionOf(rows || [])
            if (current) setSessionId(String(current.id))
        }).catch((e) => setError(msg(e))).finally(() => setLoading(false))
    }, [])

    const refresh = useCallback(async () => {
        const [s, a, latest, allRows] = await Promise.all([
            getStaff(), getAssignments(sessionId), getLatestDraft(sessionId), getAllAssignments(),
        ])
        // API responses are normalised before rendering so an empty or unexpected
        // response cannot cause .filter/.map crashes in the allocation screen.
        setStaff(Array.isArray(s) ? s : [])
        setAssignments(Array.isArray(a) ? a : [])
        setAllAssignments(Array.isArray(allRows) ? allRows : [])
        setDraft(latest && typeof latest === 'object' ? {
            ...latest,
            items: Array.isArray(latest.items) ? latest.items : [],
            history: Array.isArray(latest.history) ? latest.history : [],
        } : null)
    }, [sessionId, sessions])

    useEffect(() => {
        if (!sessionId || sessions.length === 0) return
        Promise.resolve().then(() => refresh()).catch((e) => setError(msg(e)))
    }, [sessionId, sessions, refresh])

    // Search the official student record first, then fetch that student's
    // existing supervision rows. This keeps login/account cleanup separate
    // from the official student and project allocation records.
    useEffect(() => {
        const query = assignmentSearch.trim()
        if (!query) {
            setSearchedAssignments([])
            return
        }
        let cancelled = false
        const timer = setTimeout(() => {
            searchAssignments(query)
                .then(rows => { if (!cancelled) setSearchedAssignments(Array.isArray(rows) ? rows : []) })
                .catch(e => { if (!cancelled) setError(msg(e)) })
        }, 250)
        return () => { cancelled = true; clearTimeout(timer) }
    }, [assignmentSearch])

    useEffect(() => {
        const query = unassignedLookup.trim()
        if (!query || !sessionId) { setUnassignedMatches([]); return }
        let cancelled = false
        const timer = setTimeout(() => {
            searchUnassignedStudents(sessionId, query)
                .then(rows => { if (!cancelled) setUnassignedMatches(Array.isArray(rows) ? rows : []) })
                .catch(e => { if (!cancelled) setError(msg(e)) })
        }, 250)
        return () => { cancelled = true; clearTimeout(timer) }
    }, [unassignedLookup, sessionId])

    async function run(fn, successText) {
        setBusy(true); setError(''); setMessage('')
        try {
            const result = await fn()
            if (successText) setMessage(typeof successText === 'function' ? successText(result) : successText)
            return result
        } catch (e) {
            setError(msg(e))
            return null
        } finally { setBusy(false) }
    }

    function patch(userId, change) {
        setStaff(rows => rows.map(r => {
            if (r.userId === userId) return { ...r, ...change }
            if (change.coordinator) return { ...r, coordinator: false }
            if (change.assistantCoordinator) return { ...r, assistantCoordinator: false }
            return r
        }))
    }

    async function saveSettings() {
        const result = await run(() => saveStaff(staff.map(r => ({
            userId: r.userId, designation: r.designation, displayTitle: r.displayTitle || '', displayOrder: Number(r.displayOrder || 9999), eligible: r.eligible,
            firstClassEligible: r.firstClassEligible, coordinator: r.coordinator,
            assistantCoordinator: r.assistantCoordinator, maxLoad: Number(r.maxLoad || 5),
        }))), 'Supervisor settings saved.')
        if (result) setStaff(result)
    }

    async function assignFoundStudent(student) {
        const supervisorId = Number(unassignedSupervisor[student.studentId] || 0)
        if (!supervisorId) { setError('Select a supervisor first.'); return }
        const result = await run(() => assignUnassignedStudent(Number(sessionId), student.studentId, supervisorId), student.fullName + ' assigned successfully.')
        if (result) {
            setUnassignedMatches(rows => rows.filter(row => row.studentId !== student.studentId))
            setUnassignedSupervisor(prev => { const next = { ...prev }; delete next[student.studentId]; return next })
            await refresh()
        }
    }

    async function reassign(row) {
        const nextSupervisorId = Number(assignmentSupervisor[row.id] || row.supervisorId)
        if (!nextSupervisorId) return
        const result = await run(() => reassignAssignment(row.id, nextSupervisorId), `Reassigned ${row.fullName} successfully.`)
        if (result !== null) await refresh()
    }

    async function reassignBoardStudentTo(item, supervisorId) {
        const nextSupervisorId = Number(supervisorId)
        if (!nextSupervisorId) return
        const result = await run(async () => {
            const matches = await searchAssignments(item.matricNumber)
            const assignment = (Array.isArray(matches) ? matches : []).find(row =>
                String(row.matricNumber).replace(/[^a-z0-9]/gi, '').toUpperCase() ===
                String(item.matricNumber).replace(/[^a-z0-9]/gi, '').toUpperCase()
            )
            if (!assignment) throw new Error(`No published supervision record was found for ${item.fullName} (${item.matricNumber}).`)
            await reassignAssignment(assignment.id, nextSupervisorId)
        }, `Reassigned ${item.fullName} successfully.`)
        if (result !== null) {
            setBoardReassignItemId(null)
            setBoardSupervisorId('')
            await refresh()
        }
    }

    async function generate() {
        const result = await run(() => createDraft(Number(sessionId)))
        if (result) {
            setDraft(result)
            setMessage(`Loaded ${result.items.length} new, unassigned student(s). Existing published allocations are unchanged.`)
        }
    }

    async function move(item, supervisorId) {
        const result = await run(() => moveDraftItem(draft.draftId, item.itemId, Number(supervisorId),
            'Changed during Project Coordinator review.'))
        if (result) setDraft(result)
    }

    async function publish() {
        if (!window.confirm('Publish this reviewed allocation? It will become the official project supervision schedule visible to students and staff.')) return
        const result = await run(() => publishDraft(draft.draftId))
        if (result) {
            setDraft(result)
            await refresh()
            setMessage('Allocation published. The public schedule is now available to students and staff.')
        }
    }

    const supervisors = useMemo(() => staff.filter(s => s.eligible), [staff])
    // Results come from the direct student-to-allocation lookup endpoint.
    const matchingAssignments = searchedAssignments
    // Declare these derived arrays before the memo that consumes them.
    // Referencing draftItems inside groups' useMemo before its initialization
    // triggers a temporal-dead-zone ReferenceError in the browser.
    const draftItems = Array.isArray(draft?.items) ? draft.items : []
    const draftHistory = Array.isArray(draft?.history) ? draft.history : []
    const filteredDraftItems = draftItems.filter(item =>
        [item.fullName, item.matricNumber, item.programme].filter(Boolean).join(' ').toLowerCase().includes(unassignedSearch.trim().toLowerCase())
    )
    const groups = useMemo(() => supervisors.map(s => ({
        ...s, items: filteredDraftItems.filter(i => i.supervisorId === s.userId),
    })), [supervisors, filteredDraftItems])

    if (loading) return <p className="theme-text-muted">Loading project allocation…</p>

    return (
        <div className="max-w-none space-y-5">
            <div>
                <h2 className="text-2xl font-bold mb-1">Final-Year Project Allocation</h2>
                <p className="theme-text-muted text-sm">
                    Select the academic session and generate an automatic supervisor proposal for newly added, active 400-level students who do not already have a supervisor. You can then keep the proposed supervisors or manually select a different supervisor for any student. Existing published allocations are left unchanged.
                </p>
            </div>

            {error && <div className="px-4 py-3 rounded-lg bg-red-50 text-red-700 text-sm">{error}</div>}
            {message && <div className="px-4 py-3 rounded-lg bg-green-50 text-green-700 text-sm">{message}</div>}

            <div className="card p-4 flex flex-wrap gap-4 items-end">
                <div>
                    <label className="block text-sm font-medium mb-1">Academic session</label>
                    <select value={sessionId} onChange={e => setSessionId(e.target.value)}
                            className="border theme-border rounded-lg px-3 py-2 text-sm">
                        {sessions.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                </div>
                <button onClick={generate} disabled={busy || !sessionId}
                        className="accent-gradient text-white rounded-lg px-5 py-2.5 text-sm font-semibold disabled:opacity-50">
                    {busy ? 'Generating…' : 'Generate Automatic Proposal'}
                </button>
                <span className="text-xs theme-text-muted pb-2">{supervisors.length} eligible supervisors · {assignments.length} current allocations</span>
            </div>

            <div className="final-year-project-workspace"><main className="final-year-project-main min-w-0">
            {draft && (
                <section className="space-y-4">
                    <div className="card p-4">
                        <div className="flex flex-wrap justify-between gap-3 items-center">
                            <div>
                                <h3 className="font-semibold text-lg">Allocation review — {draft.sessionName}</h3>
                                <p className="text-xs theme-text-muted">Draft #{draft.draftId} · {draft.status} · Last updated {when(draft.updatedAt)}</p>
                            </div>
                            <span className={`text-xs rounded-full px-3 py-1 ${draft.status === 'PUBLISHED' ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'}`}>
                                {draft.status}
                            </span>
                        </div>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-4">
                            {[
                                ['Students', draftItems.length],
                                ['Supervisors used', new Set(draftItems.map(i => i.supervisorId)).size],
                            ].map(([label, value]) => <div key={label} className="rounded-lg p-3" style={{ background: 'var(--surface-soft)' }}>
                                <p className="text-2xl font-bold">{value}</p><p className="text-xs theme-text-muted">{label}</p>
                            </div>)}
                        </div>
                    </div>


                    <section className="space-y-3">
                        <div className="card p-4">
                            <h3 className="font-semibold">Supervisor Allocation Boards</h3>
                            <p className="text-xs theme-text-muted mt-1">Each supervisor has a separate board showing the students currently proposed or assigned to them. Use the dropdown on a student's row to move that student to another supervisor. Empty boards are also shown so you can allocate students to them.</p>
                            {draftItems.length > 0 && (
                                <div className="mt-3">
                                    <label className="block text-xs font-medium theme-text-muted mb-1">Search unassigned students</label>
                                    <input type="search" value={unassignedSearch} onChange={e => setUnassignedSearch(e.target.value)}
                                        placeholder="Search by student name, matric number or programme"
                                        className="w-full sm:max-w-md border theme-border rounded-lg px-3 py-2 text-sm" />
                                    <p className="text-xs theme-text-muted mt-1">Showing {filteredDraftItems.length} of {draftItems.length} new students awaiting supervision.</p>
                                </div>
                            )}
                        </div>
                        {draftItems.length === 0 ? (
                            <div className="card p-5 text-sm theme-text-muted">No newly added, unassigned active 400-level students were found for this session. Existing students who already have supervisors are intentionally excluded.</div>
                        ) : filteredDraftItems.length === 0 ? (
                            <div className="card p-5 text-sm theme-text-muted">No unassigned students match that search.</div>
                        ) : (
                            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                                {groups.map(supervisor => (
                                    <div key={supervisor.userId} className="card overflow-hidden">
                                        <div className="p-4 border-b theme-border flex flex-wrap items-center justify-between gap-2" style={{ background: 'var(--surface-soft)' }}>
                                            <div>
                                                <h4 className="font-semibold">{supervisor.fullName}</h4>
                                                <p className="text-xs theme-text-muted">{designationLabel(supervisor.designation)}</p>
                                            </div>
                                            <span className="text-xs rounded-full px-3 py-1" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
                                                {supervisor.items.length} student(s)
                                            </span>
                                        </div>
                                        {supervisor.items.length === 0 ? (
                                            <p className="p-4 text-sm theme-text-muted">No matching students currently assigned to this supervisor.</p>
                                        ) : (
                                            <div className="overflow-x-auto">
                                                <table className="w-full text-sm">
                                                    <thead className="theme-text-muted text-xs uppercase">
                                                        <tr>
                                                            <th className="p-3 text-left">Student</th>
                                                            <th className="p-3 text-left">Matric number</th>
                                                            <th className="p-3 text-left">Move to supervisor</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y theme-border">
                                                        {supervisor.items.map(item => (
                                                            <tr key={item.itemId}>
                                                                <td className="p-3">
                                                                    <div className="flex flex-wrap items-center gap-2">
                                                                        <span className="font-medium">{item.fullName}</span>
                                                                        {isHod && String(item.matricNumber).replace(/[^a-z0-9]/gi, '').toUpperCase() === 'KDUSEN23004'
                                                                            && supervisor.fullName.trim().toLowerCase() === 'solomon k.o' && (
                                                                            <button onClick={() => reassignBoardStudentTo(item, supervisor.userId)} disabled={busy}
                                                                                className="accent-gradient text-white rounded-lg px-2.5 py-1 text-xs font-semibold disabled:opacity-40">
                                                                                Reassign to Solomon K.O
                                                                            </button>
                                                                        )}
                                                                    </div>
                                                                    <div className="text-xs theme-text-muted">{item.programme}</div>
                                                                </td>
                                                                <td className="p-3 whitespace-nowrap">{item.matricNumber}</td>
                                                                <td className="p-3">
                                                                    <select disabled={busy || draft.status !== 'DRAFT'} value={item.supervisorId}
                                                                        onChange={e => move(item, e.target.value)}
                                                                        className="border theme-border rounded-lg px-2 py-2 text-sm min-w-44 max-w-full">
                                                                        {supervisors.map(s => <option key={s.userId} value={s.userId}>{s.fullName}</option>)}
                                                                    </select>
                                                                </td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>

                    {draft.status === 'DRAFT' && (
                        <div className="flex gap-3 flex-wrap">
                            <button onClick={publish} disabled={busy || draft.items.length === 0}
                                className="accent-gradient text-white rounded-lg px-6 py-2.5 text-sm font-semibold disabled:opacity-50">
                                {busy ? 'Saving…' : 'Publish Approved Allocation'}
                            </button>
                            <span className="self-center text-xs theme-text-muted">Automatic proposals can be adjusted manually, student by student. Publishing makes the reviewed schedule official.</span>
                        </div>
                    )}
                    <div className="card p-4">
                        <button onClick={() => setShowHistory(v => !v)} className="font-semibold text-sm">
                            {showHistory ? 'Hide' : 'View'} allocation history ({draftHistory.length})
                        </button>
                        {showHistory && <div className="mt-3 space-y-2">
                            {draftHistory.map((h, i) => <div key={i} className="text-xs border-l-2 theme-border pl-3 py-1">
                                <strong>{h.action.replaceAll('_', ' ')}</strong> · {h.matricNumber || 'Whole draft'} · {h.previousSupervisor || '—'} → {h.newSupervisor || '—'}
                                <div className="theme-text-muted">{h.changedBy} · {when(h.changedAt)} {h.note ? `· ${h.note}` : ''}</div>
                            </div>)}
                        </div>}
                    </div>
                </section>
            )}


            {canManageHierarchy && (
                <div className="card">
                    <div className="p-4 border-b theme-border">
                        <h3 className="font-semibold">Official Word document hierarchy</h3>
                        <p className="text-xs theme-text-muted mt-1">
                            Set the exact title prefix and display order for each supervisor. Lower numbers appear first in the published Word document.
                            Example: 1 = Professor, 2 = next supervisor. Enter titles exactly as they should print (Prof., Dr., Mr., Miss.).
                        </p>
                    </div>
                    <div className="p-4 overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="theme-text-muted text-xs uppercase">
                                <tr><th className="p-2 text-left">Word order</th><th className="p-2 text-left">Title prefix</th><th className="p-2 text-left">Staff name</th><th className="p-2 text-left">Designation</th></tr>
                            </thead>
                            <tbody className="divide-y theme-border">
                                {[...staff].sort((a,b) => Number(a.displayOrder || 9999) - Number(b.displayOrder || 9999) || a.fullName.localeCompare(b.fullName)).map(r => (
                                    <tr key={r.userId}>
                                        <td className="p-2"><input type="number" min="1" max="9999" value={r.displayOrder || 9999}
                                            onChange={e => patch(r.userId, { displayOrder: Number(e.target.value) })}
                                            className="border theme-border rounded px-2 py-1 w-24" /></td>
                                        <td className="p-2"><input value={r.displayTitle || ''} placeholder="e.g. Prof."
                                            onChange={e => patch(r.userId, { displayTitle: e.target.value })}
                                            className="border theme-border rounded px-2 py-1 w-28" /></td>
                                        <td className="p-2 font-medium">{r.fullName}</td>
                                        <td className="p-2">{designationLabel(r.designation)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        <button onClick={saveSettings} disabled={busy} className="mt-4 accent-gradient text-white rounded-lg px-5 py-2 text-sm font-semibold">
                            {busy ? 'Saving…' : 'Save Word hierarchy'}
                        </button>
                    </div>
                </div>
            )}

            {isHod && (
                <div className="card">
                    <button onClick={() => setShowSettings(v => !v)} className="w-full p-4 text-left font-semibold flex justify-between">
                        <span>H.O.D. supervisor settings</span><span className="text-xs theme-text-muted">{showSettings ? 'Hide' : 'Show'}</span>
                    </button>
                    {showSettings && <div className="px-4 pb-4">
                        <p className="text-xs theme-text-muted mb-3">Select all project supervisors, then separately select the subset eligible to receive First Class students.</p>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="theme-text-muted text-xs uppercase"><tr>
                                    <th className="p-2 text-left">Supervises</th><th className="p-2 text-left">First Class eligible</th>
                                    <th className="p-2 text-left">Lecturer</th><th className="p-2 text-left">Designation</th><th className="p-2 text-left">Current / Maximum</th><th className="p-2 text-left">Maximum students</th>
                                    <th className="p-2 text-left">Project Coordinator</th><th className="p-2 text-left">Assistant Coordinator</th>
                                </tr></thead>
                                <tbody className="divide-y theme-border">{staff.map(r => <tr key={r.userId}>
                                    <td className="p-2"><input type="checkbox" checked={r.eligible} onChange={e => patch(r.userId, { eligible: e.target.checked, firstClassEligible: e.target.checked ? r.firstClassEligible : false })}/></td>
                                    <td className="p-2"><input type="checkbox" checked={r.firstClassEligible} disabled={!r.eligible}
                                        onChange={e => patch(r.userId, { firstClassEligible: e.target.checked })}/></td>
                                    <td className="p-2 font-medium">{r.fullName}</td>
                                    <td className="p-2"><select value={r.designation} onChange={e => patch(r.userId, { designation: e.target.value, maxLoad: e.target.value === "PROFESSOR" && Number(r.maxLoad) === 5 ? 6 : r.maxLoad })}
                                        className="border theme-border rounded px-2 py-1">{DESIGNATIONS.map(([code, label]) => <option key={code} value={code}>{label}</option>)}</select></td>
                                    <td className="p-2 tabular-nums">{r.currentLoad} / {r.maxLoad}</td>
                                    <td className="p-2"><input type="number" min="1" max="30" value={r.maxLoad} onChange={e => patch(r.userId, { maxLoad: Number(e.target.value) })} className="border theme-border rounded px-2 py-1 w-20" /></td>
                                    <td className="p-2"><input type="checkbox" checked={r.coordinator} onChange={e => patch(r.userId, { coordinator: e.target.checked })}/></td>
                                    <td className="p-2"><input type="checkbox" checked={r.assistantCoordinator} onChange={e => patch(r.userId, { assistantCoordinator: e.target.checked })}/></td>
                                </tr>)}</tbody>
                            </table>
                        </div>
                        <button onClick={saveSettings} disabled={busy} className="mt-4 accent-gradient text-white rounded-lg px-5 py-2 text-sm font-semibold">Save supervisor settings</button>
                    </div>}
                </div>
            )}
            </main><aside className="final-year-project-tools min-w-0 space-y-4">
            {isHod && (
                <section className="card p-4 space-y-3">
                    <div>
                        <h3 className="font-semibold text-lg">Find a student</h3>
                        <p className="text-xs theme-text-muted">Search by name or matric number. The result shows the student's current supervisor; reassign directly from that row.</p>
                    </div>
                    <input
                        type="search"
                        value={assignmentSearch}
                        onChange={e => setAssignmentSearch(e.target.value)}
                        placeholder="Type a student name or matric number…"
                        className="w-full sm:max-w-xl border theme-border rounded-lg px-3 py-2.5 text-sm"
                    />
                    {assignmentSearch.trim() ? (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="theme-text-muted text-xs uppercase"><tr>
                                    <th className="p-2 text-left">Student</th>
                                    <th className="p-2 text-left">Matric number</th>
                                    <th className="p-2 text-left">Currently assigned to</th>
                                    <th className="p-2 text-left">Reassign to</th>
                                </tr></thead>
                                <tbody className="divide-y theme-border">
                                    {matchingAssignments.map(row => (
                                        <tr key={row.id}>
                                            <td className="p-2 font-medium">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span>{row.fullName}</span>
                                                    <button onClick={() => reassign(row)} disabled={busy}
                                                        className="accent-gradient text-white rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-40">Reassign</button>
                                                </div>
                                            </td>
                                            <td className="p-2 whitespace-nowrap">{row.matricNumber}</td>
                                            <td className="p-2">{row.supervisorName}<div className="text-xs theme-text-muted">{row.academicSessionName}</div></td>
                                            <td className="p-2">
                                                <select value={assignmentSupervisor[row.id] || row.supervisorId}
                                                    onChange={e => setAssignmentSupervisor(prev => ({ ...prev, [row.id]: e.target.value }))}
                                                    className="border theme-border rounded-lg px-2 py-2 min-w-44">
                                                    {supervisors.map(s => <option key={s.userId} value={s.userId}>{s.fullName}</option>)}
                                                </select>
                                            </td>
                                        </tr>
                                    ))}
                                    {matchingAssignments.length === 0 && <tr><td colSpan="5" className="p-3 theme-text-muted">No student allocation matches that search.</td></tr>}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <p className="text-sm theme-text-muted">Start typing to find a student. No long allocation list is displayed.</p>
                    )}
                </section>
            )}

            {(isHod || canManageHierarchy) && (
                <section className="card p-4 space-y-3">
                    <div><h3 className="font-semibold text-lg">Find and assign an unassigned student</h3>
                        <p className="text-xs theme-text-muted">Search active 400-level students in the selected academic session, including students not yet included in an allocation draft. Assign directly from the result.</p></div>
                    <input type="search" value={unassignedLookup} onChange={e => setUnassignedLookup(e.target.value)}
                        placeholder="Enter student name or matric number…"
                        className="w-full sm:max-w-xl border theme-border rounded-lg px-3 py-2.5 text-sm" />
                    {unassignedLookup.trim() && <div className="overflow-x-auto"><table className="w-full text-sm">
                        <thead className="theme-text-muted text-xs uppercase"><tr><th className="p-2 text-left">Student</th><th className="p-2 text-left">Matric number</th><th className="p-2 text-left">Programme</th><th className="p-2 text-left">Session / Level</th><th className="p-2 text-left">Assign supervisor</th><th className="p-2"></th></tr></thead>
                        <tbody className="divide-y theme-border">{unassignedMatches.map(student => <tr key={student.studentId}>
                            <td className="p-2 font-medium">{student.fullName}<div className="text-xs text-amber-700">Unassigned</div></td>
                            <td className="p-2 whitespace-nowrap">{student.matricNumber}</td><td className="p-2">{student.programme}</td>
                            <td className="p-2">{student.sessionName}<div className="text-xs theme-text-muted">Level {student.levelNumber}</div></td>
                            <td className="p-2"><select value={unassignedSupervisor[student.studentId] || ''} onChange={e => setUnassignedSupervisor(prev => ({ ...prev, [student.studentId]: e.target.value }))} className="border theme-border rounded-lg px-2 py-2 min-w-44">
                                <option value="">Select supervisor</option>{supervisors.map(s => <option key={s.userId} value={s.userId}>{s.fullName}</option>)}
                            </select></td><td className="p-2"><button onClick={() => assignFoundStudent(student)} disabled={busy} className="accent-gradient text-white rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-40">Assign</button></td>
                        </tr>)}{unassignedMatches.length === 0 && <tr><td colSpan="6" className="p-3 theme-text-muted">No unassigned eligible student matches this search in the selected session.</td></tr>}</tbody>
                    </table></div>}
                </section>
            )}

            </aside></div>
        </div>
    )
}

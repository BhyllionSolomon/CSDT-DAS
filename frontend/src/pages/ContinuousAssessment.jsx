import { useEffect, useRef, useState } from 'react'
import { Download, Eye, EyeOff, Trash2, FileDown, Users } from 'lucide-react'
import SessionSemesterBar from '../components/SessionSemesterBar'
import {
    getCaCourses, getCaSheet, createCaItem, updateCaItem, deleteCaItem, saveCaScores,
    getCaSubmissions, gradeCaSubmission, downloadCaSubmission, aggregateCa, reopenCa, CA_CATEGORIES, caLabel, uploadAssignmentBrief, downloadAssignmentBrief,
} from '../services/caService'

const msg = (err) => err.response?.data?.message || err.message
const num = (v) => (v === '' || v == null ? null : Number(v))
const round = (v) => Math.round(v * 100) / 100
const dateText = (v) => v ? new Date(v).toLocaleString() : 'No deadline'

function ContinuousAssessment() {
    const [sel, setSel] = useState(null)
    const [courses, setCourses] = useState([])
    const [courseId, setCourseId] = useState('')
    const [sheet, setSheet] = useState(null)
    const [edits, setEdits] = useState({})
    const [form, setForm] = useState({ category: 'ASSIGNMENT', title: '', maxMark: '', instructions: '', dueAt: '', publish: true, assignmentFile: null })
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState(null)
    const [notice, setNotice] = useState(null)
    const [selectedItem, setSelectedItem] = useState(null)
    const [submissions, setSubmissions] = useState([])
    const [gradeEdits, setGradeEdits] = useState({})
    const [presentationSearch, setPresentationSearch] = useState('')
    const [activePresentationStudentId, setActivePresentationStudentId] = useState('')
    const [presentationMarks, setPresentationMarks] = useState({})
    const [presentationCriteria, setPresentationCriteria] = useState([{ label: '', maxMark: '2' }])
    const [presentationRoundId, setPresentationRoundId] = useState('1')
    const lastSubmissionCount = useRef(0)

    useEffect(() => {
        if (!sel) return
        setCourses([]); setCourseId(''); setSheet(null); setError(null)
        getCaCourses(sel.sessionId, sel.semester).then(setCourses).catch((e) => setError(msg(e)))
    }, [sel])

    async function load() {
        if (!sel || !courseId) return
        setSheet(await getCaSheet(courseId, sel.sessionId, sel.semester))
        setEdits({})
    }

    useEffect(() => {
        if (!sel || !courseId) return
        setSheet(null); setError(null); setNotice(null)
        load().catch((e) => setError(msg(e)))
    }, [courseId, sel])

    async function act(action, success) {
        setError(null); setNotice(null); setBusy(true)
        try { await action(); await load(); if (success) setNotice(success) }
        catch (err) { setError(msg(err)) } finally { setBusy(false) }
    }

    const cell = (itemId, student) => edits[itemId]?.[student.studentId] !== undefined
        ? edits[itemId][student.studentId] : (student.scores[itemId] ?? '')
    const setCell = (itemId, studentId, value) =>
        setEdits({ ...edits, [itemId]: { ...(edits[itemId] || {}), [studentId]: value } })
    const rawTotal = (student) => round(sheet.items.reduce((t, i) => t + (num(cell(i.id, student)) || 0), 0))
    const total = (student) => sheet.allocated > 0 ? round(rawTotal(student) * 30 / sheet.allocated) : 0
    const dirty = Object.keys(edits).length > 0

    function saveAll() {
        act(async () => {
            for (const [itemId, changes] of Object.entries(edits)) {
                const entries = Object.entries(changes).map(([studentId, value]) => ({ studentId: Number(studentId), score: num(value) }))
                if (entries.length) await saveCaScores(itemId, entries)
            }
        }, 'Scores saved and CA totals recalculated.')
    }

    async function createClassPresentation() {
        if (!courseId || !sel) return
        const criteria = presentationCriteria.map(c => ({ label: c.label.trim(), maxMark: Number(c.maxMark) }))
        if (!criteria.length || criteria.some(c => !c.label || !Number.isFinite(c.maxMark) || c.maxMark <= 0)) {
            setError('Enter a name and a positive maximum mark for every evaluation metric.')
            return
        }
        const duplicate = criteria.find((c, index) => criteria.findIndex(x => x.label.toLowerCase() === c.label.toLowerCase()) !== index)
        if (duplicate) { setError(`The metric "${duplicate.label}" appears more than once.`); return }
        const nextRound = (presentationRounds.reduce((max, round) => Math.max(max, round.number), 0) || 0) + 1
        act(async () => {
            for (const criterion of criteria) {
                const created = await createCaItem({
                    courseId: Number(courseId), sessionId: Number(sel.sessionId), semester: sel.semester,
                    category: 'PRESENTATION', title: `Class Presentation #${nextRound} — ${criterion.label}`,
                    maxMark: criterion.maxMark,
                    instructions: `Class presentation ${nextRound}. Lecturer-defined evaluation metric. Maximum score: ${criterion.maxMark}.`,
                    dueAt: null,
                })
                await updateCaItem(created.id, { released: true })
            }
            setPresentationRoundId(String(nextRound))
            setActivePresentationStudentId('')
            setPresentationMarks({})
        }, `Presentation ${nextRound} created. Previous presentation marks have been preserved.`)
    }

    const allPresentationItems = sheet?.items.filter(i =>
        i.category === 'PRESENTATION' && /^Class Presentation(?: #\d+)? — /.test(i.title || '')
    ) || []
    const presentationRounds = Object.values(allPresentationItems.reduce((groups, item) => {
        const match = item.title.match(/^Class Presentation(?: #(\d+))? — (.+)$/)
        const number = match?.[1] ? Number(match[1]) : 1
        if (!groups[number]) groups[number] = { number, items: [] }
        groups[number].items.push(item)
        return groups
    }, {})).sort((a, b) => a.number - b.number)
    useEffect(() => {
        if (!sheet) return
        const latest = presentationRounds[presentationRounds.length - 1]
        if (!latest) {
            setPresentationCriteria([{ label: '', maxMark: '2' }])
            setPresentationRoundId('1')
            return
        }
        setPresentationRoundId(String(latest.number))
        setPresentationCriteria(latest.items.map(item => ({
            label: item.title.replace(/^Class Presentation(?: #\d+)? — /, ''),
            maxMark: String(item.max),
        })))
    }, [sheet])
    const activePresentationRound = presentationRounds.find(round => String(round.number) === presentationRoundId)
        || presentationRounds[presentationRounds.length - 1]
    const presentationItems = activePresentationRound?.items || []
    const presentationTotalMax = presentationItems.reduce((sum, item) => sum + Number(item.max || 0), 0)
    const presentationStudents = (sheet?.students || []).filter(s => {
        const q = presentationSearch.trim().toLowerCase()
        return !q || (s.fullName || '').toLowerCase().includes(q) || (s.matricNumber || '').toLowerCase().includes(q)
    })
    const activePresentationStudent = sheet?.students.find(s => String(s.studentId) === String(activePresentationStudentId))
    const completedPresentations = (student) => presentationRounds.filter(round =>
        round.items.length > 0 && round.items.every(item => student.scores[item.id] != null)
    ).length
    const assessmentStatus = (student, item) => {
        if (item.category === 'ASSIGNMENT') {
            const status = student.submissionStatus?.[item.id]
            if (status === 'SUBMITTED') return 'Submitted, awaiting mark'
            if (status === 'GRADED' || student.scores[item.id] != null) return 'Marked'
            return 'Not submitted'
        }
        return student.scores[item.id] == null ? 'Not assessed' : 'Marked'
    }

    function choosePresentationStudent(student) {
        setActivePresentationStudentId(String(student.studentId))
        const next = {}
        presentationItems.forEach(item => {
            next[item.id] = student.scores[item.id] == null ? '' : String(student.scores[item.id])
        })
        setPresentationMarks(next)
    }

    async function savePresentationStudent() {
        if (!activePresentationStudent || presentationItems.length === 0) return
        const missingMetric = presentationItems.find(item =>
            presentationMarks[item.id] === '' || presentationMarks[item.id] == null
        )
        if (missingMetric) {
            setError(`Enter a mark for every metric before saving this presentation. Missing: ${missingMetric.title.replace(/^Class Presentation(?: #\d+)? — /, '')}.`)
            return
        }
        setBusy(true); setError(null); setNotice(null)
        try {
            for (const item of presentationItems) {
                const value = presentationMarks[item.id]
                const score = Number(value)
                if (!Number.isFinite(score) || score < 0 || score > Number(item.max)) throw new Error(`"${item.title.replace(/^Class Presentation(?: #\d+)? — /, '')}" must be between 0 and ${item.max}.`)
                await saveCaScores(item.id, [{ studentId: activePresentationStudent.studentId, score }])
            }
            await load()
            setNotice(`Presentation marks saved for ${activePresentationStudent.fullName}.`)
            setActivePresentationStudentId('')
            setPresentationMarks({})
            setPresentationSearch('')
        } catch (e) { setError(msg(e)) } finally { setBusy(false) }
    }

    function addItem(e) {
        e.preventDefault()
        act(async () => {
            const created = await createCaItem({
                courseId: Number(courseId), sessionId: Number(sel.sessionId), semester: sel.semester,
                category: form.category, title: form.title, maxMark: Number(form.maxMark),
                instructions: form.instructions, dueAt: form.dueAt || null,
            })
            if (form.assignmentFile) await uploadAssignmentBrief(created.id, form.assignmentFile)
            if (form.publish) await updateCaItem(created.id, { released: true })
            setForm({ ...form, title: '', maxMark: '', instructions: '', dueAt: '', assignmentFile: null })
        }, form.publish ? 'Assessment created and posted to students.' : 'Assessment saved as a draft.')
    }

    function removeItem(item) {
        if (!window.confirm(`Delete "${item.title}" and all its scores and submissions?`)) return
        act(() => deleteCaItem(item.id), 'Assessment deleted.')
    }

    async function openSubmissions(item) {
        setSelectedItem(item); setSubmissions([]); setError(null); lastSubmissionCount.current = 0
        try { const rows = await getCaSubmissions(item.id); setSubmissions(rows); lastSubmissionCount.current = rows.filter(x => x.id).length }
        catch (e) { setError(msg(e)) }
    }

    useEffect(() => {
        if (!selectedItem) return
        const timer = window.setInterval(async () => {
            try {
                const rows = await getCaSubmissions(selectedItem.id)
                const count = rows.filter(x => x.id).length
                if (count > lastSubmissionCount.current) setNotice(`New student submission received for ${selectedItem.title}.`)
                lastSubmissionCount.current = count
                setSubmissions(rows)
            } catch { /* The next refresh will retry. */ }
        }, 30000)
        return () => window.clearInterval(timer)
    }, [selectedItem])

    async function grade(submission) {
        const value = gradeEdits[submission.id] || {}
        setBusy(true); setError(null); setNotice(null)
        try {
            await gradeCaSubmission(submission.id, { score: Number(value.score), feedback: value.feedback || '' })
            setSubmissions(await getCaSubmissions(selectedItem.id))
            await load()
            setNotice(`Marked ${submission.fullName}.`)
        } catch (e) { setError(msg(e)) } finally { setBusy(false) }
    }

    async function downloadBrief(item) {
        try {
            const blob = await downloadAssignmentBrief(item.id)
            const url = URL.createObjectURL(blob)
            const a = document.createElement('a'); a.href = url; a.download = item.assignmentFileName || 'assignment-brief'; a.click()
            URL.revokeObjectURL(url)
        } catch (e) { setError(msg(e)) }
    }

    async function download(submission) {
        try {
            const blob = await downloadCaSubmission(submission.id)
            const url = URL.createObjectURL(blob)
            const a = document.createElement('a'); a.href = url; a.download = submission.fileName; a.click()
            URL.revokeObjectURL(url)
        } catch (e) { setError(msg(e)) }
    }

    async function reopenFinalisedCa() {
        if (!window.confirm('Reopen this CA for corrections? All individual assessment marks will be preserved. Only the finalised CA snapshot will be removed.')) return
        setBusy(true); setError(null); setNotice(null)
        try {
            await reopenCa({ courseId: Number(courseId), sessionId: Number(sel.sessionId), semester: sel.semester })
            await load()
            setNotice('CA reopened. You can continue adding assessments and editing marks.')
        } catch (e) { setError(msg(e)) } finally { setBusy(false) }
    }

    async function finaliseCa() {
        if (!window.confirm('Aggregate all recorded marks for this course into final CA scores out of 30? Students with no recorded mark will receive zero for that activity.')) return
        setBusy(true); setError(null); setNotice(null)
        try {
            const rows = await aggregateCa({ courseId: Number(courseId), sessionId: Number(sel.sessionId), semester: sel.semester })
            setNotice(`CA aggregated for ${rows.length} students. Final scores are now available out of 30.`)
            await load()
        } catch (e) { setError(msg(e)) } finally { setBusy(false) }
    }

    function exportCsv() {
        const head = ['Matric number', 'Name', ...sheet.items.map((i) => `${i.title} (/${i.max})`), 'Raw total', 'CA total (/30)']
        const rows = sheet.students.map((s) => [s.matricNumber, s.fullName, ...sheet.items.map((i) => s.scores[i.id] ?? ''), rawTotal(s), total(s)])
        const csv = [head, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n')
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
        a.download = 'continuous-assessment.csv'; a.click()
    }

    return (
        <div className="max-w-6xl">
            <h2 className="text-2xl font-bold mb-2">Continuous Assessment</h2>
            <p className="theme-text-muted text-sm mb-6">
                Create and post assignments, practicals, presentations and tests. Set deadlines, review submissions,
                mark students and calculate the final CA proportionally out of 30.
            </p>
            {error && <div className="mb-4 px-4 py-3 rounded-lg bg-red-50 text-red-700 text-sm">{error}</div>}
            {notice && <div className="mb-4 px-4 py-3 rounded-lg bg-green-50 text-green-700 text-sm">{notice}</div>}
            {sheet?.finalised && <div className="mb-4 px-4 py-3 rounded-lg border border-amber-400 bg-amber-50 text-amber-900 text-sm"><b>CA finalised</b>{sheet.finalisedAt ? ` on ${dateText(sheet.finalisedAt)}` : ''}. Assessment marks are locked. Reopen the CA if corrections or additional assessments are required.</div>}

            <SessionSemesterBar onChange={setSel}>
                <div>
                    <label className="block text-sm font-medium mb-1">Course</label>
                    <select value={courseId} onChange={(e) => setCourseId(e.target.value)} className="border theme-border rounded-lg px-3 py-2 text-sm">
                        <option value="">Choose a course…</option>
                        {courses.map((c) => <option key={c.courseId} value={c.courseId}>{c.code} · {c.title} ({c.rosterSize})</option>)}
                    </select>
                </div>
            </SessionSemesterBar>

            {sel && courses.length === 0 && !error && <div className="card p-6 text-sm theme-text-muted">You have no allocated course for this session and semester.</div>}

            {sheet && <>
                <div className="card p-4 mb-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                        <div><b>Class Presentation</b><p className="text-xs theme-text-muted">Score each class presentation separately. Creating a new presentation keeps all earlier marks and prevents them from being overwritten.</p></div>
                    </div>
                    {presentationItems.length > 0 && <div className="rounded-lg border theme-border p-3 mb-3">
                        <div className="flex flex-wrap justify-between items-center gap-2">
                            <b className="text-sm">Saved evaluation metrics</b>
                            {presentationRounds.length > 1 && <label className="text-xs theme-text-muted">Presentation
                                <select value={presentationRoundId} onChange={e => { setPresentationRoundId(e.target.value); setActivePresentationStudentId(''); setPresentationMarks({}) }} className="ml-2 border theme-border rounded px-2 py-1 text-sm">
                                    {presentationRounds.map(round => <option key={round.number} value={round.number}>Presentation {round.number}</option>)}
                                </select>
                            </label>}
                        </div>
                        <div className="mt-2 space-y-1">{presentationItems.map((item, index) => <div key={item.id} className="flex justify-between gap-3 text-sm"><span>{index + 1}. {item.title.replace(/^Class Presentation(?: #\d+)? — /, '')}</span><b>/ {item.max}</b></div>)}</div>
                        <div className="border-t theme-border mt-2 pt-2 text-sm font-semibold">Saved rubric total: {presentationTotalMax} marks</div>
                    </div>}
                    <div className="rounded-lg border theme-border p-3 mb-4">
                        <div className="flex items-center justify-between gap-2 mb-3"><b className="text-sm">{presentationRounds.length ? 'Rubric for the next presentation' : 'Set the presentation rubric'}</b><button type="button" onClick={() => setPresentationCriteria(prev => [...prev, { label: '', maxMark: '2' }])} className="text-sm underline">+ Add metric</button></div>
                        <div className="space-y-2">
                            {presentationCriteria.map((criterion, index) => <div key={index} className="grid grid-cols-1 sm:grid-cols-[1fr_130px_auto] gap-2 items-end">
                                <label className="text-xs theme-text-muted">Metric {index + 1}<input value={criterion.label} maxLength={100} onChange={e => setPresentationCriteria(prev => prev.map((c, i) => i === index ? { ...c, label: e.target.value } : c))} placeholder="e.g. Technical accuracy" className="block w-full border theme-border rounded-lg px-3 py-2 mt-1 text-sm" /></label>
                                <label className="text-xs theme-text-muted">Maximum mark<input type="number" min="0.01" step="0.01" value={criterion.maxMark} onChange={e => setPresentationCriteria(prev => prev.map((c, i) => i === index ? { ...c, maxMark: e.target.value } : c))} className="block w-full border theme-border rounded-lg px-3 py-2 mt-1 text-sm" /></label>
                                <button type="button" disabled={presentationCriteria.length === 1} onClick={() => setPresentationCriteria(prev => prev.filter((_, i) => i !== index))} className="text-red-600 text-xs underline disabled:opacity-30 pb-2">Remove</button>
                            </div>)}
                        </div>
                        <div className="flex flex-wrap justify-between items-center gap-3 mt-3"><span className="text-sm font-semibold">New metrics total: {round(presentationCriteria.reduce((sum, c) => sum + (Number(c.maxMark) || 0), 0))} marks</span><button type="button" onClick={createClassPresentation} disabled={busy || sheet.finalised || !presentationCriteria.length} className="accent-gradient text-white rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50">{busy ? 'Saving…' : presentationRounds.length ? 'Create next presentation' : 'Create first presentation'}</button></div>
                        {presentationRounds.length > 0 && <p className="text-xs theme-text-muted mt-2">This creates a new presentation attempt. Earlier scores remain saved under their presentation number.</p>}
                    </div>
                    <div className="rounded-xl border theme-border p-4 mb-4">
                        <h3 className="font-semibold mb-1">Grade a student presenting now</h3>
                        <p className="text-xs theme-text-muted mb-3">Scoring Presentation {activePresentationRound?.number || 1}. Select the student and enter marks for this presentation. You can assess the same student again in the next presentation.</p>
                        <input
                            type="search"
                            value={presentationSearch}
                            onChange={e => setPresentationSearch(e.target.value)}
                            placeholder="Search student name or matric number…"
                            className="w-full border theme-border rounded-lg px-3 py-2 text-sm mb-3"
                        />
                        <div className="max-h-52 overflow-y-auto divide-y theme-border rounded-lg border theme-border">
                            {presentationStudents.map(student => (
                                <button key={student.studentId} type="button"
                                    onClick={() => choosePresentationStudent(student)}
                                    className={`w-full text-left px-3 py-2 text-sm hover:bg-black/5 ${String(activePresentationStudentId) === String(student.studentId) ? 'bg-black/5 font-semibold' : ''}`}>
                                    <span className="block">{student.fullName}</span>
                                    <span className="text-xs theme-text-muted">{student.matricNumber}</span>
                                </button>
                            ))}
                            {presentationStudents.length === 0 && <p className="p-3 text-sm theme-text-muted">No matching student found in this course cohort.</p>}
                        </div>
                        {activePresentationStudent && (
                            <div className="mt-4 rounded-lg bg-black/5 p-3">
                                <div className="font-semibold mb-3">{activePresentationStudent.fullName} <span className="text-xs font-normal theme-text-muted">{activePresentationStudent.matricNumber}</span></div>
                                {presentationItems.length > 0 ? (
                                    <>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            {presentationItems.map((item, index) => (
                                                <label key={item.id} className="text-sm">
                                                    {index + 1}. {item.title.replace(/^Class Presentation(?: #\d+)? — /, '')} <span className="theme-text-muted">(/{item.max})</span>
                                                    <input type="number" min="0" max={item.max} step="0.01" disabled={sheet.finalised}
                                                        value={presentationMarks[item.id] ?? ''}
                                                        onChange={e => setPresentationMarks(prev => ({ ...prev, [item.id]: e.target.value }))}
                                                        className="block w-full border theme-border rounded-lg px-3 py-2 mt-1" />
                                                </label>
                                            ))}
                                        </div>
                                        <div className="flex items-center justify-between gap-3 mt-4">
                                            <b>Total: {round(presentationItems.reduce((sum, item) => sum + (Number(presentationMarks[item.id]) || 0), 0))} / {presentationTotalMax}</b>
                                            <button type="button" onClick={savePresentationStudent} disabled={busy || sheet.finalised}
                                                className="accent-gradient text-white rounded-lg px-5 py-2 text-sm font-semibold disabled:opacity-50">
                                                {busy ? 'Saving…' : 'Save this student’s marks'}
                                            </button>
                                        </div>
                                    </>
                                ) : <p className="text-sm text-amber-700">Save your evaluation metrics above before grading a presenter.</p>}
                            </div>
                        )}
                    </div>
                    <div className="flex justify-between gap-2 flex-wrap mb-2 text-sm">
                        <b>{sheet.allocated} raw marks allocated across activities</b>
                        <span className="theme-text-muted">All activities are converted proportionally to a final CA score out of 30.</span>
                    </div>
                    <form onSubmit={addItem} className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-4">
                        <label className="text-sm">Activity type
                            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="block w-full border theme-border rounded-lg px-3 py-2 mt-1">
                                {CA_CATEGORIES.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
                            </select>
                        </label>
                        <label className="text-sm">Title
                            <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required maxLength={80} placeholder="e.g. Assignment 1" className="block w-full border theme-border rounded-lg px-3 py-2 mt-1" />
                        </label>
                        <label className="text-sm">Maximum raw marks
                            <input type="number" min="0.01" step="0.01" value={form.maxMark} onChange={(e) => setForm({ ...form, maxMark: e.target.value })} required placeholder="e.g. 10" className="block w-full border theme-border rounded-lg px-3 py-2 mt-1" />
                        </label>
                        <label className="text-sm">Submission deadline (date and time)
                            <input type="datetime-local" value={form.dueAt} onChange={(e) => setForm({ ...form, dueAt: e.target.value })} className="block w-full border theme-border rounded-lg px-3 py-2 mt-1" />
                        </label>
                        <label className="text-sm md:col-span-2">Attach assignment brief (PDF or Word, max 15 MB)<input type="file" accept=".pdf,.doc,.docx" onChange={(e) => setForm({ ...form, assignmentFile: e.target.files?.[0] || null })} className="block w-full mt-1" /></label>
                        <label className="text-sm md:col-span-2">Instructions / assignment details
                            <textarea rows="3" maxLength="3000" value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} placeholder="Describe the task, format, practical requirements and submission instructions." className="block w-full border theme-border rounded-lg px-3 py-2 mt-1" />
                        </label>
                        <label className="md:col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={form.publish} onChange={(e) => setForm({ ...form, publish: e.target.checked })} /> Post to students immediately</label>
                        <div className="md:col-span-2"><button disabled={busy || sheet.finalised} className="accent-gradient text-white rounded-lg px-5 py-2 text-sm font-medium disabled:opacity-50">{busy ? 'Saving…' : form.publish ? 'Create and post assessment' : 'Save as draft'}</button></div>
                    </form>
                </div>

                <div className="card overflow-hidden mb-5">
                    <div className="theme-sidebar text-white px-4 py-3 flex justify-between items-center flex-wrap gap-2 text-sm">
                        <b>{sheet.students.length} students in this course cohort</b>
                        <div className="flex gap-3 items-center"><button onClick={exportCsv} className="flex items-center gap-1 underline"><Download size={14}/> Export CA scores</button><button onClick={finaliseCa} disabled={busy || sheet.finalised || sheet.items.length === 0} className="bg-white text-slate-900 rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-50">{sheet.finalised ? 'CA finalised' : 'Aggregate final CA /30'}</button>{sheet.finalised && <button onClick={reopenFinalisedCa} disabled={busy} className="bg-amber-300 text-slate-900 rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-50">Reopen for editing</button>}</div>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left">
                            <thead style={{ backgroundColor: 'var(--surface-soft)' }}><tr>
                                <th className="px-3 py-2">Student</th><th className="px-3 py-2">Presentations completed</th>
                                {sheet.items.map((i) => <th key={i.id} className="px-2 py-2 min-w-[135px] align-top">
                                    <b className="block">{i.title}</b><span className="block text-xs theme-text-muted">{caLabel(i.category)} · /{i.max}</span>
                                    {i.dueAt && <span className="block text-[11px] theme-text-muted">Due {dateText(i.dueAt)}</span>}{i.assignmentFileName && <span className="block text-[11px] theme-text-muted">Brief: {i.assignmentFileName}</span>}
                                    <div className="flex gap-2 mt-1 flex-wrap">
                                        <button onClick={() => act(() => updateCaItem(i.id, { released: !i.released }), i.released ? 'Hidden from students.' : 'Posted to students.')} disabled={busy || sheet.finalised} className="text-xs underline">{i.released ? <><Eye size={12} className="inline"/> Posted</> : <><EyeOff size={12} className="inline"/> Draft</>}</button>
                                        <button onClick={() => openSubmissions(i)} className="text-xs underline"><Users size={12} className="inline"/> Submissions ({i.submissionCount})</button>
                                        <button onClick={() => removeItem(i)} disabled={busy || sheet.finalised} className="text-red-500 disabled:opacity-30"><Trash2 size={12}/></button>
                                    </div>
                                </th>)}
                                <th className="px-3 py-2">Raw total</th><th className="px-3 py-2">CA /30</th>
                            </tr></thead>
                            <tbody className="divide-y theme-border">
                                {sheet.students.map((s) => <tr key={s.studentId}>
                                    <td className="px-3 py-2">
                                        <b>{s.fullName}</b><span className="block text-xs theme-text-muted">{s.matricNumber}</span>
                                        <details className="mt-1 text-xs">
                                            <summary className="cursor-pointer underline theme-text-muted">Assessment history</summary>
                                            <div className="mt-2 space-y-1 min-w-[220px]">
                                                {sheet.items.map(item => <div key={item.id} className="flex justify-between gap-3 border-b theme-border pb-1">
                                                    <span>{item.title}</span>
                                                    <span className="text-right whitespace-nowrap">
                                                        <b>{s.scores[item.id] == null ? 'Not assessed' : `${s.scores[item.id]} / ${item.max}`}</b>
                                                        <span className="block theme-text-muted">{s.submittedAt?.[item.id] ? `Submitted ${dateText(s.submittedAt[item.id])}` : s.recordedAt?.[item.id] ? dateText(s.recordedAt[item.id]) : 'No mark recorded'}</span>
                                                        {item.category === 'ASSIGNMENT' && <span className="block theme-text-muted">{assessmentStatus(s,item)}</span>}
                                                    </span>
                                                </div>)}
                                            </div>
                                        </details>
                                    </td>
                                    <td className="px-3 py-2 text-center font-semibold">{completedPresentations(s)}</td>
                                    {sheet.items.map((i) => <td key={i.id} className="px-2 py-2">
                                        <input type="number" min="0" max={i.max} step="0.01" placeholder="Not assessed" value={cell(i.id,s)} disabled={sheet.finalised} onChange={(e) => setCell(i.id,s.studentId,e.target.value)} className="w-24 border theme-border rounded px-2 py-1"/>
                                        <span className="block text-[11px] theme-text-muted mt-1">{assessmentStatus(s,i)}{s.recordedAt?.[i.id] ? ` · Marked ${dateText(s.recordedAt[i.id])}` : ''}{s.submittedAt?.[i.id] ? ` · Submitted ${dateText(s.submittedAt[i.id])}` : ''}</span>
                                    </td>)}
                                    <td className="px-3 py-2">{rawTotal(s)}</td><td className="px-3 py-2 font-bold">{total(s)} / 30</td>
                                </tr>)}
                            </tbody>
                        </table>
                    </div>
                    <div className="p-4 flex gap-3 items-center">
                        <button onClick={saveAll} disabled={busy || sheet.finalised || !dirty} className="accent-gradient text-white rounded-lg px-5 py-2 text-sm disabled:opacity-50">{busy ? 'Saving…' : 'Save scores'}</button>
                        {dirty && <span className="text-xs text-amber-600">Unsaved score changes</span>}
                    </div>
                </div>
            </>}

            {selectedItem && <div className="card p-4">
                <div className="flex justify-between items-center gap-2 mb-3">
                    <div><h3 className="font-bold text-lg">Submissions: {selectedItem.title}</h3><p className="text-xs theme-text-muted">Maximum score: {selectedItem.max}</p></div>
                    <button onClick={() => setSelectedItem(null)} className="underline text-sm">Close</button>
                </div>
                {submissions.length === 0 ? <p className="text-sm theme-text-muted">No students have submitted this assessment yet.</p> :
                    <div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead><tr><th className="p-2">Student</th><th className="p-2">Submitted</th><th className="p-2">File</th><th className="p-2">Score</th><th className="p-2">Feedback</th><th className="p-2">Action</th></tr></thead>
                    <tbody className="divide-y theme-border">{submissions.map(s => <tr key={s.studentId}>
                        <td className="p-2"><b>{s.fullName}</b><span className="block text-xs theme-text-muted">{s.matricNumber}</span></td>
                        <td className="p-2">{dateText(s.submittedAt)}</td>
                        <td className="p-2">{s.id ? <button onClick={() => download(s)} className="underline"><FileDown size={13} className="inline"/> {s.fileName}</button> : <span className="text-amber-700">Not submitted</span>}</td>
                        <td className="p-2"><input type="number" min="0" max={selectedItem.max} step="0.01" value={gradeEdits[s.id]?.score ?? s.score ?? ''} onChange={e => setGradeEdits({...gradeEdits,[s.id]:{...gradeEdits[s.id],score:e.target.value}})} className="w-20 border theme-border rounded px-2 py-1"/></td>
                        <td className="p-2"><input value={gradeEdits[s.id]?.feedback ?? s.feedback ?? ''} onChange={e => setGradeEdits({...gradeEdits,[s.id]:{...gradeEdits[s.id],feedback:e.target.value}})} className="w-40 border theme-border rounded px-2 py-1" placeholder="Feedback"/></td>
                        <td className="p-2"><button disabled={busy || sheet?.finalised || !s.id || (gradeEdits[s.id]?.score ?? s.score) == null} onClick={() => grade(s)} className="accent-gradient text-white rounded px-3 py-1 text-xs">Save mark</button></td>
                    </tr>)}</tbody></table></div>}
            </div>}
        </div>
    )
}

export default ContinuousAssessment

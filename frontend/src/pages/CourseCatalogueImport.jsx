import { useEffect, useMemo, useState } from 'react'
import api from '../services/api'
import { useAuth } from '../context/AuthContext'

const PROGRAMMES = [
    { code: 'CS', label: 'Computer Science' },
    { code: 'CYB', label: 'Cybersecurity' },
    { code: 'IFT', label: 'Information Technology' },
    { code: 'SEN', label: 'Software Engineering' },
]
const LEVELS = ['100', '200', '300', '400']
const emptyRow = { programme: '', level: '', courseCode: '', courseTitle: '', creditUnits: '', status: 'C', lectureHours: '', practicalHours: '', issues: [] }

function CourseCatalogueImport() {
    const { user } = useAuth()
    const canManage = ['HOD', 'ADMIN'].includes(user?.role)
    const [file, setFile] = useState(null)
    const [session, setSession] = useState('2026/2027')
    const [semester, setSemester] = useState('FIRST')
    const [programmeFilter, setProgrammeFilter] = useState('')
    const [levelFilter, setLevelFilter] = useState('')
    const [preview, setPreview] = useState(null)
    const [catalogue, setCatalogue] = useState([])
    const [history, setHistory] = useState([])
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const [message, setMessage] = useState('')

    const rows = preview?.rows || []
    const flagged = useMemo(() => rows.filter(r => (r.issues || []).length > 0), [rows])
    const filteredCatalogue = useMemo(() => catalogue.filter(row =>
        (!programmeFilter || row.programme === programmeFilter) &&
        (!levelFilter || row.level === levelFilter)
    ), [catalogue, programmeFilter, levelFilter])

    async function loadCatalogue() {
        try {
            const { data } = await api.get('/course-catalogue-imports/catalogue', {
                params: { academicSession: session, semester }
            })
            setCatalogue(Array.isArray(data) ? data : [])
        } catch (e) {
            setError(e.response?.data?.message || 'Could not load the confirmed course catalogue.')
        }
    }
    async function loadHistory() {
        if (!canManage) return
        try { const { data } = await api.get('/course-catalogue-imports'); setHistory(data) } catch { /* history is optional during first load */ }
    }
    useEffect(() => { loadCatalogue(); loadHistory() }, [session, semester, canManage])

    function refreshCatalogue() { loadCatalogue(); loadHistory() }

    async function extract() {
        if (!file) { setError('Select the Word document first.'); return }
        setBusy(true); setError(''); setMessage('')
        try {
            const body = new FormData()
            body.append('file', file)
            body.append('academicSession', session)
            body.append('semester', semester)
            const { data } = await api.post('/course-catalogue-imports/preview', body, { headers: { 'Content-Type': 'multipart/form-data' } })
            setPreview(data)
            setMessage(`Extracted ${data.rowCount} course rows from ${data.sectionSummaries?.length || 0} programme/level tables. Review the rows and unit totals before confirming.`)
            loadHistory()
        } catch (e) { setError(e.response?.data?.message || e.message || 'Document extraction failed.') }
        finally { setBusy(false) }
    }

    function updateRow(index, key, value) {
        setPreview(current => {
            const updatedRows = current.rows.map((row, i) => i === index ? { ...row, [key]: value, issues: [] } : row)
            const summaries = (current.sectionSummaries || []).map(section => {
                const sectionRows = updatedRows.filter(r => r.programme === section.programme && r.level === section.level)
                const calculatedUnits = sectionRows.reduce((sum, r) => sum + (Number(r.creditUnits) || 0), 0)
                return { ...section, courseCount: sectionRows.length, calculatedUnits, unitsMatch: section.declaredUnits == null || Number(section.declaredUnits) === calculatedUnits }
            })
            return { ...current, rows: updatedRows, sectionSummaries: summaries }
        })
    }
    function addRow() {
        setPreview(current => ({ ...current, rows: [...current.rows, { ...emptyRow }] }))
    }
    function removeRow(index) {
        setPreview(current => {
            const updatedRows = current.rows.filter((_, i) => i !== index)
            const summaries = (current.sectionSummaries || []).map(section => {
                const sectionRows = updatedRows.filter(r => r.programme === section.programme && r.level === section.level)
                const calculatedUnits = sectionRows.reduce((sum, r) => sum + (Number(r.creditUnits) || 0), 0)
                return { ...section, courseCount: sectionRows.length, calculatedUnits, unitsMatch: section.declaredUnits == null || Number(section.declaredUnits) === calculatedUnits }
            })
            return { ...current, rows: updatedRows, sectionSummaries: summaries }
        })
    }

    async function confirmImport() {
        if (!preview) return
        const missing = rows.find(r => !r.courseCode?.trim() || !r.courseTitle?.trim() || !r.programme || !r.level || Number(r.creditUnits) < 1 || !['C','R'].includes(String(r.status).toUpperCase()) || Number(r.lectureHours) < 0 || Number(r.practicalHours) < 0 || r.lectureHours === '' || r.practicalHours === '')
        if (missing) { setError('Complete all required fields and correct course status and lecture/practical hours before confirming.'); return }
        const duplicates = new Set()
        for (const row of rows) {
            const key = `${row.programme}|${row.level}|${String(row.courseCode).toUpperCase().replace(/\s+/g, '')}`
            if (duplicates.has(key)) { setError(`Duplicate course code in ${row.programme} ${row.level}: ${row.courseCode}`); return }
            duplicates.add(key)
        }
        setBusy(true); setError(''); setMessage('')
        try {
            const { data } = await api.put(`/course-catalogue-imports/${preview.id}/confirm`, { rows, sectionSummaries: preview.sectionSummaries || [] })
            setPreview(current => ({ ...current, status: data.status }))
            setMessage(`Catalogue confirmed: ${data.confirmedRows} course entries saved. Existing course records and lecturer allocations were not changed.`)
            refreshCatalogue()
        } catch (e) { setError(e.response?.data?.message || e.message || 'Could not confirm import.') }
        finally { setBusy(false) }
    }

    const sectionIssueCount = (preview?.sectionSummaries || []).filter(s => s.declaredUnits != null && !s.unitsMatch).length

    return (
        <div className="space-y-6">
            <div>
                <p className="text-sm font-semibold uppercase tracking-wide text-indigo-600">Courses / Catalogue</p>
                <h1 className="text-2xl font-bold text-slate-900 mt-1">{canManage ? 'Course Catalogue Import' : 'Course Catalogue'}</h1>
                <p className="text-sm text-slate-600 mt-2 max-w-3xl">{canManage
                    ? 'Import the approved departmental Word course schedule, review every extracted row and confirm a separate read-only catalogue. This does not create lecturer allocations or modify existing course records.'
                    : 'Browse the confirmed departmental course catalogue. This view is read-only; course allocations and registration are managed separately.'}</p>
            </div>

            <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
                <h2 className="font-semibold text-slate-800">{canManage ? '1. Select catalogue session' : 'Filter catalogue'}</h2>
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <label className="text-sm text-slate-600">Academic session
                        <input value={session} onChange={e => setSession(e.target.value)} className="mt-1 w-full border rounded-lg px-3 py-2" placeholder="2026/2027" />
                    </label>
                    <label className="text-sm text-slate-600">Semester
                        <select value={semester} onChange={e => setSemester(e.target.value)} className="mt-1 w-full border rounded-lg px-3 py-2">
                            <option value="FIRST">First Semester</option><option value="SECOND">Second Semester</option>
                        </select>
                    </label>
                    <label className="text-sm text-slate-600">Programme
                        <select value={programmeFilter} onChange={e => setProgrammeFilter(e.target.value)} className="mt-1 w-full border rounded-lg px-3 py-2"><option value="">All programmes</option>{PROGRAMMES.map(p => <option key={p.code} value={p.code}>{p.label}</option>)}</select>
                    </label>
                    <label className="text-sm text-slate-600">Level
                        <select value={levelFilter} onChange={e => setLevelFilter(e.target.value)} className="mt-1 w-full border rounded-lg px-3 py-2"><option value="">All levels</option>{LEVELS.map(v => <option key={v} value={v}>{v} Level</option>)}</select>
                    </label>
                </div>
                {canManage && <div className="border-t pt-4 space-y-3">
                    <h3 className="font-semibold text-slate-800">Upload approved course document (.docx)</h3>
                    <input type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={e => setFile(e.target.files?.[0] || null)} className="block w-full text-sm" />
                    <div className="flex flex-wrap items-center gap-3">
                        <button disabled={busy || !file} onClick={extract} className="rounded-lg bg-indigo-600 text-white px-4 py-2 text-sm font-semibold disabled:opacity-50">{busy ? 'Processing…' : 'Extract and Preview'}</button>
                        {file && <span className="text-xs text-slate-500">{file.name}</span>}
                    </div>
                    <p className="text-xs text-slate-500">The original document is retained with the import record for audit and later reference.</p>
                </div>}
            </section>

            {error && <div role="alert" className="rounded-lg bg-red-50 border border-red-200 text-red-700 px-4 py-3 text-sm">{error}</div>}
            {message && <div role="status" className="rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 text-sm">{message}</div>}

            {canManage && preview && (
                <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
                    <div className="flex flex-wrap justify-between gap-3 items-start">
                        <div><h2 className="font-semibold text-slate-800">2. Review extracted courses</h2><p className="text-xs text-slate-500 mt-1">{preview.sourceFilename} · {preview.academicSession} · {preview.semester} Semester</p></div>
                        <div className="flex gap-2 text-xs"><span className="rounded-full bg-slate-100 px-3 py-1">{rows.length} rows</span><span className="rounded-full bg-amber-50 text-amber-800 px-3 py-1">{flagged.length} flagged</span><span className="rounded-full bg-slate-100 px-3 py-1">{preview.status}</span></div>
                    </div>
                    {(flagged.length > 0 || sectionIssueCount > 0) && <p className="text-sm text-amber-800 bg-amber-50 rounded-lg p-3">Review flagged course rows and any mismatch between the stated unit totals and the sum of extracted course units. The importer does not silently change source values.</p>}
                    <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3">
                        {(preview.sectionSummaries || []).map((section, i) => <div key={i} className="border rounded-xl p-3">
                            <p className="font-semibold text-sm">{PROGRAMMES.find(p => p.code === section.programme)?.label || section.programme} · {section.level} Level</p>
                            <p className="text-xs text-slate-600 mt-1">{section.courseCount} courses · {section.calculatedUnits} extracted units</p>
                            <p className={section.unitsMatch ? 'text-xs text-emerald-700 mt-1' : 'text-xs text-amber-700 mt-1'}>{section.declaredUnits == null ? 'No total stated' : `Document total: ${section.declaredUnits} units`}</p>
                            {section.issue && <p className="text-xs text-amber-700 mt-1">{section.issue}</p>}
                        </div>)}
                    </div>
                    <div className="overflow-x-auto border rounded-xl">
                        <table className="min-w-[1150px] w-full text-xs">
                            <thead className="bg-slate-50 text-slate-600"><tr>{['Programme','Level','Course code','Course title','Units','Status','LH','PH','Review'].map(x => <th key={x} className="text-left p-2 font-semibold">{x}</th>)}<th /></tr></thead>
                            <tbody className="divide-y">
                                {rows.map((r, i) => <tr key={i} className={(r.issues?.length || !r.programme || !r.level) ? 'bg-amber-50/50' : ''}>
                                    <td className="p-1"><select disabled={preview.status === 'CONFIRMED'} value={r.programme || ''} onChange={e => updateRow(i,'programme',e.target.value)} className="border rounded p-1 w-28"><option value="">Select</option>{PROGRAMMES.map(p => <option key={p.code} value={p.code}>{p.code}</option>)}</select></td>
                                    <td className="p-1"><select disabled={preview.status === 'CONFIRMED'} value={r.level || ''} onChange={e => updateRow(i,'level',e.target.value)} className="border rounded p-1 w-20"><option value="">Level</option>{LEVELS.map(v => <option key={v}>{v}</option>)}</select></td>
                                    {['courseCode','courseTitle','creditUnits','status','lectureHours','practicalHours'].map(key => <td className="p-1" key={key}><input disabled={preview.status === 'CONFIRMED'} value={r[key] ?? ''} onChange={e => updateRow(i,key,e.target.value)} className={`border rounded p-1 ${key === 'courseTitle' ? 'w-64' : key === 'courseCode' ? 'w-28' : 'w-14'}`} /></td>)}
                                    <td className="p-2 text-amber-800 max-w-48">{(r.issues || []).join(' ') || '—'}</td>
                                    <td className="p-1">{preview.status !== 'CONFIRMED' && <button onClick={() => removeRow(i)} className="text-red-600 px-2">Remove</button>}</td>
                                </tr>)}
                            </tbody>
                        </table>
                    </div>
                    {preview.status !== 'CONFIRMED' && <div className="flex flex-wrap gap-3"><button onClick={addRow} className="border rounded-lg px-3 py-2 text-sm">Add missing course row</button><button disabled={busy || !rows.length || sectionIssueCount > 0} onClick={confirmImport} className="rounded-lg bg-emerald-600 text-white px-4 py-2 text-sm font-semibold disabled:opacity-50">{busy ? 'Saving…' : 'Confirm Catalogue Import'}</button></div>}
                    {sectionIssueCount > 0 && <p className="text-xs text-amber-700">Confirmation is disabled until all stated section totals match. Where the source has no total, check the table manually before adding a total or correcting rows.</p>}
                </section>
            )}

            <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
                <div className="flex flex-wrap justify-between items-center gap-2"><div><h2 className="font-semibold text-slate-800">{canManage ? 'Confirmed course catalogue' : 'Course catalogue'}</h2><p className="text-xs text-slate-500 mt-1">{session} · {semester === 'FIRST' ? 'First' : 'Second'} Semester · {filteredCatalogue.length} courses</p></div><button onClick={refreshCatalogue} className="border rounded-lg px-3 py-2 text-sm">Refresh</button></div>
                {filteredCatalogue.length === 0 ? <p className="text-sm text-slate-500">No confirmed catalogue entries are available for this session and semester yet.</p> : <div className="overflow-x-auto border rounded-xl"><table className="min-w-[850px] w-full text-sm"><thead className="bg-slate-50 text-slate-600"><tr>{['Programme','Level','Course code','Course title','Units','Status','LH','PH'].map(h => <th key={h} className="text-left p-2">{h}</th>)}</tr></thead><tbody className="divide-y">{filteredCatalogue.map((row,i) => <tr key={i}><td className="p-2">{PROGRAMMES.find(p => p.code === row.programme)?.label || row.programme}</td><td className="p-2">{row.level}</td><td className="p-2 font-medium">{row.courseCode}</td><td className="p-2">{row.courseTitle}</td><td className="p-2">{row.creditUnits}</td><td className="p-2">{row.status}</td><td className="p-2">{row.lectureHours}</td><td className="p-2">{row.practicalHours}</td></tr>)}</tbody></table></div>}
            </section>

            {canManage && <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
                <h2 className="font-semibold text-slate-800 mb-3">Import history</h2>
                {history.length === 0 ? <p className="text-sm text-slate-500">No catalogue imports yet.</p> : <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-slate-500 border-b"><th className="py-2">Source document</th><th>Session</th><th>Semester</th><th>Status</th><th>Date</th></tr></thead><tbody className="divide-y">{history.map(item => <tr key={item.id}><td className="py-2 pr-3">{item.sourceFilename}</td><td>{item.academicSession}</td><td>{item.semester}</td><td><span className={item.status === 'CONFIRMED' ? 'text-emerald-700' : 'text-amber-700'}>{item.status}</span></td><td>{new Date(item.createdAt).toLocaleString()}</td></tr>)}</tbody></table></div>}
            </section>}
        </div>
    )
}
export default CourseCatalogueImport

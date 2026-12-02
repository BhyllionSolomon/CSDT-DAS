import { useEffect, useMemo, useState } from 'react'
import api from '../services/api'

const PROGRAMMES = [
    { code: 'CS', label: 'Computer Science' },
    { code: 'CYB', label: 'Cybersecurity' },
    { code: 'IFT', label: 'Information Technology' },
    { code: 'SEN', label: 'Software Engineering' },
]
const LEVELS = ['100', '200', '300', '400']
const emptyRow = { programme: '', level: '', courseCode: '', courseTitle: '', creditUnits: '', status: 'C', lectureHours: '', practicalHours: '', issues: [] }

function CourseCatalogueImport() {
    const [file, setFile] = useState(null)
    const [session, setSession] = useState('2026/2027')
    const [semester, setSemester] = useState('FIRST')
    const [preview, setPreview] = useState(null)
    const [history, setHistory] = useState([])
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const [message, setMessage] = useState('')

    const rows = preview?.rows || []
    const flagged = useMemo(() => rows.filter(r => (r.issues || []).length > 0), [rows])

    async function loadHistory() {
        try { const { data } = await api.get('/course-catalogue-imports'); setHistory(data) } catch { /* history is optional during first load */ }
    }
    useEffect(() => { loadHistory() }, [])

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
            setMessage(`Extracted ${data.rowCount} course rows. Review every row before confirming.`)
            loadHistory()
        } catch (e) { setError(e.response?.data?.message || e.message || 'Document extraction failed.') }
        finally { setBusy(false) }
    }

    function updateRow(index, key, value) {
        setPreview(current => ({ ...current, rows: current.rows.map((row, i) => i === index ? { ...row, [key]: value, issues: [] } : row) }))
    }

    function addRow() {
        setPreview(current => ({ ...current, rows: [...current.rows, { ...emptyRow }] }))
    }

    function removeRow(index) {
        setPreview(current => ({ ...current, rows: current.rows.filter((_, i) => i !== index) }))
    }

    async function confirmImport() {
        if (!preview) return
        const missing = rows.find(r => !r.courseCode?.trim() || !r.courseTitle?.trim() || !r.programme || !r.level || Number(r.creditUnits) < 1)
        if (missing) { setError('Complete the required fields: programme, level, course code, title and credit units.'); return }
        setBusy(true); setError(''); setMessage('')
        try {
            const { data } = await api.put(`/course-catalogue-imports/${preview.id}/confirm`, { rows })
            setPreview(current => ({ ...current, status: data.status }))
            setMessage(`Catalogue confirmed: ${data.confirmedRows} course entries saved. Existing course allocations were not changed.`)
            loadHistory()
        } catch (e) { setError(e.response?.data?.message || e.message || 'Could not confirm import.') }
        finally { setBusy(false) }
    }

    return (
        <div className="space-y-6">
            <div>
                <p className="text-sm font-semibold uppercase tracking-wide text-indigo-600">Courses / Catalogue</p>
                <h1 className="text-2xl font-bold text-slate-900 mt-1">Course Catalogue Import</h1>
                <p className="text-sm text-slate-600 mt-2 max-w-3xl">Import a departmental Word course schedule, review extracted courses and confirm a separate catalogue record. This does not create lecturer allocations or modify existing course records.</p>
            </div>

            <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
                <h2 className="font-semibold text-slate-800">1. Upload source document</h2>
                <div className="grid md:grid-cols-3 gap-4">
                    <label className="text-sm text-slate-600">Academic session
                        <input value={session} onChange={e => setSession(e.target.value)} className="mt-1 w-full border rounded-lg px-3 py-2" placeholder="2026/2027" />
                    </label>
                    <label className="text-sm text-slate-600">Semester
                        <select value={semester} onChange={e => setSemester(e.target.value)} className="mt-1 w-full border rounded-lg px-3 py-2">
                            <option value="FIRST">First Semester</option><option value="SECOND">Second Semester</option>
                        </select>
                    </label>
                    <label className="text-sm text-slate-600">Word document (.docx)
                        <input type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={e => setFile(e.target.files?.[0] || null)} className="mt-1 block w-full text-sm" />
                    </label>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                    <button disabled={busy || !file} onClick={extract} className="rounded-lg bg-indigo-600 text-white px-4 py-2 text-sm font-semibold disabled:opacity-50">{busy ? 'Processing…' : 'Extract and Preview'}</button>
                    {file && <span className="text-xs text-slate-500">{file.name}</span>}
                </div>
                <p className="text-xs text-slate-500">The original document is retained with the import record for audit and later reference.</p>
            </section>

            {error && <div role="alert" className="rounded-lg bg-red-50 border border-red-200 text-red-700 px-4 py-3 text-sm">{error}</div>}
            {message && <div role="status" className="rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 text-sm">{message}</div>}

            {preview && (
                <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
                    <div className="flex flex-wrap justify-between gap-3 items-start">
                        <div><h2 className="font-semibold text-slate-800">2. Review extracted courses</h2><p className="text-xs text-slate-500 mt-1">{preview.sourceFilename} · {preview.academicSession} · {preview.semester} Semester</p></div>
                        <div className="flex gap-2 text-xs"><span className="rounded-full bg-slate-100 px-3 py-1">{rows.length} rows</span><span className="rounded-full bg-amber-50 text-amber-800 px-3 py-1">{flagged.length} flagged</span><span className="rounded-full bg-slate-100 px-3 py-1">{preview.status}</span></div>
                    </div>
                    {flagged.length > 0 && <p className="text-sm text-amber-800 bg-amber-50 rounded-lg p-3">Some entries need attention. Check the programme, level, status and lecture/practical hours. Direct Entry notes are not treated as separate course rows.</p>}
                    <div className="overflow-x-auto border rounded-xl">
                        <table className="min-w-[1100px] w-full text-xs">
                            <thead className="bg-slate-50 text-slate-600"><tr>{['Programme','Level','Course code','Course title','Units','Status','LH','PH','Review'].map(x => <th key={x} className="text-left p-2 font-semibold">{x}</th>)}<th /></tr></thead>
                            <tbody className="divide-y">
                                {rows.map((r, i) => <tr key={i} className={(r.issues?.length || !r.programme || !r.level) ? 'bg-amber-50/50' : ''}>
                                    <td className="p-1"><select disabled={preview.status === 'CONFIRMED'} value={r.programme || ''} onChange={e => updateRow(i,'programme',e.target.value)} className="border rounded p-1 w-28"><option value="">Select</option>{PROGRAMMES.map(p => <option key={p.code} value={p.code}>{p.code}</option>)}</select></td>
                                    <td className="p-1"><select disabled={preview.status === 'CONFIRMED'} value={r.level || ''} onChange={e => updateRow(i,'level',e.target.value)} className="border rounded p-1 w-20"><option value="">Level</option>{LEVELS.map(v => <option key={v}>{v}</option>)}</select></td>
                                    {['courseCode','courseTitle','creditUnits','status','lectureHours','practicalHours'].map(key => <td className="p-1" key={key}><input disabled={preview.status === 'CONFIRMED'} value={r[key] ?? ''} onChange={e => updateRow(i,key,e.target.value)} className={`border rounded p-1 ${key === 'courseTitle' ? 'w-64' : key === 'courseCode' ? 'w-28' : 'w-14'}`} /></td>)}
                                    <td className="p-2 text-amber-800 max-w-48">{(r.issues || []).join(' ') || (!r.programme || !r.level ? 'Assign programme/level' : '—')}</td>
                                    <td className="p-1">{preview.status !== 'CONFIRMED' && <button onClick={() => removeRow(i)} className="text-red-600 px-2">Remove</button>}</td>
                                </tr>)}
                            </tbody>
                        </table>
                    </div>
                    {preview.status !== 'CONFIRMED' && <div className="flex flex-wrap gap-3"><button onClick={addRow} className="border rounded-lg px-3 py-2 text-sm">Add missing course row</button><button disabled={busy || !rows.length} onClick={confirmImport} className="rounded-lg bg-emerald-600 text-white px-4 py-2 text-sm font-semibold disabled:opacity-50">{busy ? 'Saving…' : 'Confirm Catalogue Import'}</button></div>}
                </section>
            )}

            <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
                <h2 className="font-semibold text-slate-800 mb-3">3. Import history</h2>
                {history.length === 0 ? <p className="text-sm text-slate-500">No catalogue imports yet.</p> : <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-slate-500 border-b"><th className="py-2">Source document</th><th>Session</th><th>Semester</th><th>Status</th><th>Date</th></tr></thead><tbody className="divide-y">{history.map(item => <tr key={item.id}><td className="py-2 pr-3">{item.sourceFilename}</td><td>{item.academicSession}</td><td>{item.semester}</td><td><span className={item.status === 'CONFIRMED' ? 'text-emerald-700' : 'text-amber-700'}>{item.status}</span></td><td>{new Date(item.createdAt).toLocaleString()}</td></tr>)}</tbody></table></div>}
            </section>
        </div>
    )
}
export default CourseCatalogueImport

import { useEffect, useState } from 'react'
import api from '../services/api'

export default function FinalYearProjectAccessReview() {
    const [rows, setRows] = useState([])
    const [eligible, setEligible] = useState([])
    const [reasons, setReasons] = useState({})
    const [busy, setBusy] = useState(null)
    const [error, setError] = useState('')
    const [notice, setNotice] = useState('')

    async function load() {
        try {
            const [queue, candidates] = await Promise.all([
                api.get('/final-year-project/access/review'),
                api.get('/final-year-project/access/eligible')
            ])
            setRows(queue.data); setEligible(candidates.data)
        } catch (e) { setError(e.response?.data?.message || 'Could not load applications. Check your adviser assignment.') }
    }
    useEffect(() => { load() }, [])

    async function downloadEvidence(studentId, file) {
        setError('')
        try {
            const { data } = await api.get('/final-year-project/access/' + studentId + '/evidence/' + file.id + '/download', { responseType: 'blob' })
            const url = URL.createObjectURL(data)
            const link = document.createElement('a')
            link.href = url; link.download = file.fileName; link.click()
            URL.revokeObjectURL(url)
        } catch (e) { setError(e.response?.data?.message || 'Could not open the private evidence file.') }
    }

    async function enrolAll() {
        const candidates = [...eligible]
        if (!candidates.length) return
        setBusy('all'); setError(''); setNotice('')
        let completed = 0
        try {
            for (const row of candidates) {
                await api.post('/final-year-project/access/' + row.studentId + '/enrol')
                completed += 1
            }
            await load()
            setNotice(completed + ' student project record(s) enrolled. Students can now sign in and submit their evidence.')
        } catch (e) {
            await load()
            setError((e.response?.data?.message || 'Bulk enrolment stopped.') + ' Successfully enrolled: ' + completed + ' of ' + candidates.length + '.')
        } finally { setBusy(null) }
    }

    async function enrol(id) {
        setBusy(id); setError(''); setNotice('')
        try {
            const { data } = await api.post('/final-year-project/access/' + id + '/enrol')
            setEligible(old => old.filter(row => row.studentId !== id))
            setRows(old => [data, ...old])
            setNotice('Student enrolled. They can now sign in and submit their evidence.')
        } catch (e) { setError(e.response?.data?.message || 'The student could not be enrolled.') }
        finally { setBusy(null) }
    }

    async function act(id, action, body) {
        setBusy(id); setError(''); setNotice('')
        try {
            const { data } = await api.post('/final-year-project/access/' + id + '/' + action, body || {})
            setRows(old => old.map(row => row.studentId === id ? data : row))
            setNotice('Decision saved.')
        } catch (e) { setError(e.response?.data?.message || 'The decision could not be saved.') }
        finally { setBusy(null) }
    }

    return (
        <div className="max-w-6xl mx-auto p-4 md:p-6 space-y-5">
            <header><p className="text-sm font-semibold text-indigo-600">CSDT-DAS / Level Adviser and HOD</p><h1 className="text-2xl font-bold mt-1">Final Year Project Registration Review</h1><p className="text-sm text-slate-600 mt-2">Approve project registration and clear payment as two separate decisions. Level Advisers can act only within their assigned programme and level.</p></header>
            {error && <div role="alert" className="bg-red-50 text-red-700 p-3 rounded-lg text-sm">{error}</div>}
            {notice && <div role="status" className="bg-green-50 text-green-700 p-3 rounded-lg text-sm">{notice}</div>}
            <section className="border rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Students with an allocated supervisor not yet enrolled</h2><p className="text-xs text-slate-500 mt-1">{eligible.length} eligible student(s) in your authorised scope</p></div>{eligible.length > 0 && <button disabled={busy !== null} onClick={enrolAll} className="rounded-lg bg-indigo-600 text-white px-3 py-2 text-sm disabled:opacity-50">{busy === 'all' ? 'Enrolling…' : 'Enrol all eligible students'}</button>}</div>
                {eligible.map(row => <div key={row.studentId} className="flex flex-wrap items-center justify-between gap-3 border-b last:border-0 pb-2">
                    <div><p className="font-medium text-sm">{row.studentName}</p><p className="text-xs text-slate-500">{row.matricNumber} · {row.programme} · {row.level}</p></div>
                    <button disabled={busy !== null} onClick={() => enrol(row.studentId)} className="rounded-lg border px-3 py-2 text-sm disabled:opacity-50">Enrol for Final Year Project</button>
                </div>)}
                {!eligible.length && <p className="text-sm text-slate-500">No eligible un-enrolled project students in your assigned scope.</p>}
            </section>
            <div className="space-y-3">
                {rows.map(row => <article key={row.studentId} className="border rounded-xl p-4 space-y-3">
                    <div className="flex flex-wrap justify-between gap-3">
                        <div><h2 className="font-semibold">{row.studentName}</h2><p className="text-xs text-slate-500">{row.matricNumber} · {row.programme} · {row.level}</p></div>
                        <div className="text-sm text-right"><p>Project: <b>{row.projectStatus}</b></p><p>Payment: <b>{row.paymentStatus}</b></p></div>
                    </div>
                    <div className="text-sm"><p className="font-medium mb-1">Evidence submitted</p>
                        {row.evidence?.length ? <ul className="list-disc pl-5 text-slate-600">{row.evidence.map(file => <li key={file.id} className="flex items-center gap-2">{file.fileName} · {Math.ceil(file.sizeBytes / 1024)} KB <button onClick={() => downloadEvidence(row.studentId,file)} className="text-indigo-600 underline">View evidence</button></li>)}</ul> : <p className="text-slate-500">No evidence attached.</p>}
                    </div>
                    {row.projectStatus === 'UNDER_REVIEW' && <div className="flex flex-wrap gap-2 items-center">
                        <button disabled={busy === row.studentId} onClick={() => act(row.studentId, 'approve-project')} className="rounded-lg bg-indigo-600 text-white px-3 py-2 text-sm disabled:opacity-50">Approve Final Year Project registration</button>
                        <input aria-label="Rejection reason" value={reasons[row.studentId] || ''} onChange={e => setReasons(old => ({...old,[row.studentId]:e.target.value}))} placeholder="Reason if rejecting" className="border rounded-lg px-3 py-2 text-sm min-w-48" />
                        <button disabled={busy === row.studentId || !(reasons[row.studentId] || '').trim()} onClick={() => act(row.studentId, 'reject-project', {reason:reasons[row.studentId]})} className="rounded-lg border border-red-300 text-red-700 px-3 py-2 text-sm disabled:opacity-50">Reject</button>
                    </div>}
                    {row.projectStatus === 'NOT_SUBMITTED' && <p className="text-xs text-slate-500">Enrolled; awaiting the student's evidence submission.</p>}
                    {row.projectStatus === 'APPROVED' && row.paymentStatus !== 'CLEARED' && <button disabled={busy === row.studentId} onClick={() => act(row.studentId, 'clear-payment')} className="rounded-lg bg-green-700 text-white px-3 py-2 text-sm disabled:opacity-50">Clear payment / academic registration</button>}
                    {row.projectApprovedBy && <p className="text-xs text-slate-500">Project decision: {row.projectApprovedBy} · {row.projectApprovedAt ? new Date(row.projectApprovedAt).toLocaleString() : ''}</p>}
                    {row.paymentClearedBy && <p className="text-xs text-slate-500">Payment clearance: {row.paymentClearedBy} · {row.paymentClearedAt ? new Date(row.paymentClearedAt).toLocaleString() : ''}</p>}
                </article>)}
                {!rows.length && <div className="border rounded-xl p-8 text-center text-sm text-slate-500">No Final Year Project registration applications are awaiting review.</div>}
            </div>
        </div>
    )
}

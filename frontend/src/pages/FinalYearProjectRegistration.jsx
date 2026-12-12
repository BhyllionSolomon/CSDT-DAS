import { useEffect, useState } from 'react'
import api from '../services/api'

const label = (value) => String(value || 'Not submitted').replaceAll('_', ' ')

export default function FinalYearProjectRegistration() {
    const [status, setStatus] = useState(null)
    const [files, setFiles] = useState([])
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const [message, setMessage] = useState('')

    async function load() {
        try { const { data } = await api.get('/final-year-project/access/mine'); setStatus(data) }
        catch (e) { setError(e.response?.data?.message || 'Could not load your Final Year Project registration status.') }
    }
    useEffect(() => { load() }, [])

    async function submit(e) {
        e.preventDefault()
        setError(''); setMessage('')
        if (!files.length) { setError('Select at least one payment or registration evidence file.'); return }
        const body = new FormData()
        files.forEach(file => body.append('evidence', file))
        setBusy(true)
        try {
            const { data } = await api.post('/final-year-project/access/submit', body)
            setStatus(data); setMessage('Your evidence has been submitted for review. You will see your approval status here.'); window.dispatchEvent(new Event('final-year-project-access-updated'))
            setFiles([])
        } catch (e) { setError(e.response?.data?.message || 'Submission failed. Please try again.') }
        finally { setBusy(false) }
    }

    return (
        <div className="max-w-4xl mx-auto p-4 md:p-6 space-y-6">
            <header>
                <p className="text-sm font-semibold text-indigo-600">CSDT-DAS / Student Services</p>
                <h1 className="text-2xl font-bold mt-1">Final Year Project Registration</h1>
                <p className="text-sm text-slate-600 mt-2">Submit your payment or academic-registration evidence for verification. Uploading evidence does not automatically approve your registration.</p>
            </header>
            {error && <div role="alert" className="rounded-lg bg-red-50 text-red-700 p-3 text-sm">{error}</div>}
            {message && <div role="status" className="rounded-lg bg-green-50 text-green-700 p-3 text-sm">{message}</div>}
            <section className="rounded-xl border p-5 space-y-3">
                <h2 className="font-semibold">Your current status</h2>
                <div className="grid sm:grid-cols-2 gap-3">
                    <div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">Project registration</p><p className="font-semibold mt-1">{label(status?.projectStatus)}</p></div>
                    <div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">Payment / academic clearance</p><p className="font-semibold mt-1">{label(status?.paymentStatus)}</p></div>
                </div>
                {status?.rejectionReason && <p className="text-sm text-red-700">Reason: {status.rejectionReason}</p>}
                {status?.projectStatus === 'APPROVED' && status?.paymentStatus !== 'CLEARED' &&
                    <p className="text-sm text-indigo-700">Your Final Year Project workspace is approved. Other student functions remain restricted until payment/registration evidence is cleared.</p>}
                {status?.paymentStatus === 'CLEARED' &&
                    <p className="text-sm text-green-700">Your full student access has been cleared.</p>}
            </section>
            {status?.projectStatus !== 'APPROVED' && status?.paymentStatus !== 'CLEARED' && (
                <form onSubmit={submit} className="rounded-xl border p-5 space-y-4">
                    <h2 className="font-semibold">Upload evidence</h2>
                    <p className="text-sm text-slate-600">Accepted formats: PDF, JPG and PNG. Maximum 10 MB per file, up to five files (30 MB total per submission).</p>
                    <input type="file" multiple accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                        onChange={e => setFiles(Array.from(e.target.files || []).slice(0, 5))}
                        className="block w-full text-sm" />
                    {files.length > 0 && <ul className="text-sm list-disc pl-5">{files.map(f => <li key={f.name}>{f.name} ({Math.ceil(f.size / 1024)} KB)</li>)}</ul>}
                    <button disabled={busy || !files.length} className="rounded-lg bg-indigo-600 px-4 py-2 text-white text-sm font-semibold disabled:opacity-50">
                        {busy ? 'Submitting…' : 'Submit for verification'}
                    </button>
                </form>
            )}
            {Array.isArray(status?.evidence) && status.evidence.length > 0 && (
                <section className="rounded-xl border p-5">
                    <h2 className="font-semibold mb-3">Submitted evidence</h2>
                    <ul className="space-y-2 text-sm">{status.evidence.map(file => <li key={file.id} className="flex justify-between gap-3"><span>{file.fileName}</span><span className="text-slate-500">{new Date(file.uploadedAt).toLocaleString()}</span></li>)}</ul>
                </section>
            )}
        </div>
    )
}

import { useEffect, useMemo, useState } from 'react'
import api from '../services/api'

const field = 'w-full rounded-lg border theme-border px-3 py-2 text-sm'

function StudentAccountLinks() {
    const [accounts, setAccounts] = useState([])
    const [students, setStudents] = useState([])
    const [accountId, setAccountId] = useState('')
    const [studentId, setStudentId] = useState('')
    const [query, setQuery] = useState('')
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')

    async function load() {
        setLoading(true); setError('')
        try {
            const [a, s] = await Promise.all([
                api.get('/users/unlinked-students'),
                api.get('/users/unlinked-student-records')
            ])
            setAccounts(Array.isArray(a.data) ? a.data : [])
            setStudents(Array.isArray(s.data) ? s.data : [])
        } catch (e) {
            setError(e.response?.data?.message || 'Could not load unlinked accounts and student records.')
        } finally { setLoading(false) }
    }

    useEffect(() => { load() }, [])

    const filteredStudents = useMemo(() => {
        const q = query.trim().toLowerCase()
        return students.filter(s => (!q ||
            String(s.matricNumber || '').toLowerCase().includes(q) ||
            String(s.fullName || '').toLowerCase().includes(q)))
    }, [students, query])

    async function link(event) {
        event.preventDefault()
        setError(''); setSuccess('')
        if (!accountId || !studentId) { setError('Select both the student login account and the official student record.'); return }
        const account = accounts.find(a => String(a.id) === accountId)
        const student = students.find(s => String(s.id) === studentId)
        if (!account || !student) return
        const confirmed = window.confirm(
            'Confirm identity before linking:\n\n' +
            'Login account: ' + account.fullName + ' (' + account.username + ')\n' +
            'Official record: ' + student.fullName + ' (' + student.matricNumber + ')\n\n' +
            'Only continue if the student has been physically or otherwise reliably verified.'
        )
        if (!confirmed) return
        setSaving(true)
        try {
            const response = await api.put(`/users/${accountId}/link-student/${studentId}`)
            setSuccess(response.data?.message || 'Student account linked successfully. The student must sign out and sign in again.')
            setAccountId(''); setStudentId(''); setQuery('')
            await load()
        } catch (e) {
            setError(e.response?.data?.message || e.response?.data?.error || 'The account could not be linked.')
        } finally { setSaving(false) }
    }

    return (
        <div className="max-w-5xl space-y-5">
            <header>
                <h2 className="text-2xl font-bold">Link Student Login Accounts</h2>
                <p className="mt-1 text-sm theme-text-muted">Connect a student's existing CSDT-DAS login to their official departmental student record. This enables their allocated supervisor to message them privately without granting additional departmental access.</p>
            </header>

            {success && <div role="status" className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{success}</div>}
            {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

            <form onSubmit={link} className="card space-y-4 p-5">
                <div>
                    <label className="mb-1 block text-sm font-semibold">Unlinked student login account</label>
                    <select className={field} value={accountId} onChange={e => setAccountId(e.target.value)} required>
                        <option value="">Select login account…</option>
                        {accounts.map(a => <option key={a.id} value={a.id}>{a.fullName} · username: {a.username}</option>)}
                    </select>
                    <p className="mt-1 text-xs theme-text-muted">Only accounts with the STUDENT role that are not yet linked are listed.</p>
                </div>
                <div>
                    <label className="mb-1 block text-sm font-semibold">Find official student record</label>
                    <input className={field} value={query} onChange={e => setQuery(e.target.value)} placeholder="Search by matriculation number or student name" />
                    <select className={field + ' mt-2'} value={studentId} onChange={e => setStudentId(e.target.value)} required>
                        <option value="">Select verified student record…</option>
                        {filteredStudents.map(s => <option key={s.id} value={s.id}>{s.matricNumber} · {s.fullName} · {s.programme} · {s.level}</option>)}
                    </select>
                </div>
                <div className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    Verify the student's identity and matriculation number before linking. A wrong link could expose another student's project records and private messages. Each account and student record can be linked only once.
                </div>
                <div className="flex flex-wrap gap-2">
                    <button disabled={saving || loading || !accounts.length || !filteredStudents.length} className="accent-gradient rounded-lg px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{saving ? 'Linking…' : 'Verify and Link Account'}</button>
                    <button type="button" onClick={load} disabled={loading} className="rounded-lg border theme-border px-4 py-2.5 text-sm">Refresh records</button>
                </div>
            </form>

            <section className="card overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b theme-border px-4 py-3">
                    <h3 className="font-semibold">Accounts awaiting linkage</h3>
                    <span className="text-sm theme-text-muted">{accounts.length} unlinked account(s)</span>
                </div>
                {loading ? <p className="p-5 text-sm theme-text-muted">Loading records…</p> : accounts.length === 0
                    ? <p className="p-5 text-sm theme-text-muted">There are no unlinked student accounts.</p>
                    : <div className="divide-y theme-border">{accounts.map(a => <div key={a.id} className="flex flex-wrap justify-between gap-2 px-4 py-3 text-sm"><span className="font-medium">{a.fullName}</span><span className="theme-text-muted">{a.username}</span></div>)}</div>}
            </section>
        </div>
    )
}

export default StudentAccountLinks

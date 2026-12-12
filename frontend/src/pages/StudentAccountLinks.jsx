import { useEffect, useMemo, useState } from 'react'
import api from '../services/api'

const field = 'w-full rounded-lg border theme-border px-3 py-2.5 text-sm'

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
        setLoading(true)
        setError('')
        try {
            const [accountsResponse, studentsResponse] = await Promise.all([
                api.get('/users/unlinked-students'),
                api.get('/users/unlinked-student-records')
            ])
            if (!Array.isArray(accountsResponse.data) || !Array.isArray(studentsResponse.data)) {
                throw new Error('The server returned an unexpected response. Please try again.')
            }
            setAccounts(accountsResponse.data)
            setStudents(studentsResponse.data)
        } catch (e) {
            setAccounts([])
            setStudents([])
            setError(e.response?.data?.message || e.message || 'Could not load student records. Please try again.')
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => { load() }, [])

    const filteredStudents = useMemo(() => {
        const term = query.trim().toLowerCase()
        return students.filter(student => !term ||
            String(student.matricNumber || '').toLowerCase().includes(term) ||
            String(student.fullName || '').toLowerCase().includes(term))
    }, [students, query])

    async function link(event) {
        event.preventDefault()
        setError('')
        setSuccess('')
        const account = accounts.find(item => String(item.id) === accountId)
        const student = students.find(item => String(item.id) === studentId)
        if (!account || !student) {
            setError('Choose both the login account and the matching student record.')
            return
        }

        const confirmed = window.confirm(
            'Link this login to this student record?\n\n' +
            'Login: ' + account.fullName + ' (' + account.username + ')\n' +
            'Student: ' + student.fullName + ' (' + student.matricNumber + ')\n\n' +
            'Continue only after confirming the name and matriculation number.'
        )
        if (!confirmed) return

        setSaving(true)
        try {
            const response = await api.put(`/users/${accountId}/link-student/${studentId}`)
            setSuccess(response.data?.message || 'Account linked successfully.')
            setAccountId('')
            setStudentId('')
            setQuery('')
            await load()
        } catch (e) {
            setError(e.response?.data?.message || e.response?.data?.error || 'The account could not be linked. Please try again.')
        } finally {
            setSaving(false)
        }
    }

    return (
        <div className="max-w-3xl space-y-4">
            <header>
                <h2 className="text-2xl font-bold">Link Student Account</h2>
                <p className="mt-1 text-sm theme-text-muted">Match a student's login to their official student record.</p>
            </header>

            {error && (
                <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    <span>{error}</span>
                    <button type="button" onClick={load} disabled={loading} className="shrink-0 rounded-md border border-red-300 px-3 py-1.5 font-semibold disabled:opacity-50">
                        {loading ? 'Loading…' : 'Try Again'}
                    </button>
                </div>
            )}
            {success && <div role="status" className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{success}</div>}

            {loading ? (
                <div className="card p-5 text-sm theme-text-muted">Loading student records…</div>
            ) : !error && (
                <form onSubmit={link} className="card space-y-4 p-5">
                    <div>
                        <label htmlFor="student-login" className="mb-1.5 block text-sm font-semibold">1. Select student login</label>
                        <select id="student-login" className={field} value={accountId} onChange={event => setAccountId(event.target.value)} required>
                            <option value="">Choose login account</option>
                            {accounts.map(account => (
                                <option key={account.id} value={account.id}>{account.fullName} — {account.username}</option>
                            ))}
                        </select>
                        {accounts.length === 0 && <p className="mt-1.5 text-xs theme-text-muted">No student logins are waiting to be linked.</p>}
                    </div>

                    <div>
                        <label htmlFor="student-search" className="mb-1.5 block text-sm font-semibold">2. Find the student's official record</label>
                        <input id="student-search" className={field} value={query} onChange={event => { setQuery(event.target.value); setStudentId('') }} placeholder="Search name or matric number" />
                        <select className={field + ' mt-2'} value={studentId} onChange={event => setStudentId(event.target.value)} required>
                            <option value="">Choose matching student record</option>
                            {filteredStudents.map(student => (
                                <option key={student.id} value={student.id}>{student.fullName} — {student.matricNumber}</option>
                            ))}
                        </select>
                        {filteredStudents.length === 0 && <p className="mt-1.5 text-xs theme-text-muted">No matching student record found.</p>}
                    </div>

                    <p className="text-xs theme-text-muted">Check the student's name and matric number carefully before linking.</p>
                    <button type="submit" disabled={saving || !accounts.length || !filteredStudents.length} className="accent-gradient rounded-lg px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
                        {saving ? 'Linking account…' : 'Confirm and Link'}
                    </button>
                    <p className="text-xs theme-text-muted">{accounts.length} login account(s) waiting to be linked.</p>
                </form>
            )}
        </div>
    )
}

export default StudentAccountLinks

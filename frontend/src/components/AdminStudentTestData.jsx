import { useState } from 'react'
import api from '../services/api'
import { useAuth } from '../context/AuthContext'

export default function AdminStudentTestData() {
  const { user } = useAuth()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [selected, setSelected] = useState(null)
  const [preview, setPreview] = useState(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  if (user?.role !== 'ADMIN') return null

  async function search(event) {
    event.preventDefault(); setError(''); setMessage(''); setSelected(null); setPreview(null); setLoading(true)
    try { const response = await api.get('/admin/student-test-data', { params: { search: query.trim() } }); setResults(response.data || []) }
    catch (e) { setError(e.response?.data?.message || 'Could not search student records.') }
    finally { setLoading(false) }
  }

  async function choose(student) {
    setError(''); setSelected(student); setPreview(null); setLoading(true)
    try { const response = await api.get(`/admin/student-test-data/${student.id}`); setPreview(response.data) }
    catch (e) { setError(e.response?.data?.message || 'Could not load this student record.') }
    finally { setLoading(false) }
  }

  async function remove() {
    if (!selected || !preview) return
    setSaving(true); setError(''); setMessage('')
    try {
      const response = await api.delete(`/admin/student-test-data/${selected.id}`)
      setMessage(response.data?.message || 'Test account details removed. Official student record preserved.')
      setResults(current => current.filter(item => item.id !== selected.id)); setSelected(null); setPreview(null)
    } catch (e) { setError(e.response?.data?.message || 'Cleanup failed. No success was reported.') }
    finally { setSaving(false) }
  }

  return <section className="mb-5 space-y-4 rounded-xl border border-amber-200 bg-white p-5 shadow-sm">
    <div><h3 className="text-lg font-semibold text-slate-800">Ore Fatokun — Delete Test Account Data</h3>
      <p className="mt-1 text-sm text-slate-600">This cleanup is restricted to Ore Fatokun’s test account. His official student profile and project allocation are kept; only the test login and test activity are cleared.</p></div>
    <form onSubmit={search} className="flex flex-col gap-2 sm:flex-row">
      <input value={query} onChange={e => setQuery(e.target.value)} minLength={2} required placeholder="Search by student name or matric number" className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm" />
      <button disabled={loading} className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{loading ? 'Loading…' : 'Search Student'}</button>
    </form>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {message && <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-800">{message}</p>}
    {results.length > 0 && <div className="divide-y rounded-lg border">{results.map(s => <button type="button" key={s.id} onClick={() => choose(s)} className="flex w-full flex-wrap items-center justify-between gap-2 px-3 py-3 text-left hover:bg-slate-50"><span><strong className="block text-sm text-slate-800">{s.fullName}</strong><span className="text-xs text-slate-500">{s.matricNumber} · {s.programmeCode || 'Programme not set'}</span></span><span className="text-xs text-blue-700">Review record</span></button>)}</div>}
    {selected && preview && <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
      <h4 className="font-semibold text-slate-800">Confirm the exact student</h4>
      <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2"><div><dt className="text-slate-500">Full name</dt><dd className="font-medium">{preview.fullName}</dd></div><div><dt className="text-slate-500">Matric number</dt><dd className="font-medium">{preview.matricNumber}</dd></div><div><dt className="text-slate-500">Test username</dt><dd className="font-medium">{preview.username || 'No linked login'}</dd></div><div><dt className="text-slate-500">Test email</dt><dd className="font-medium">{preview.email || 'None'}</dd></div></dl>
      <p className="text-sm text-slate-700">This removes the linked test login and its personal email/phone details, pending sign-up, activation code, project messages, meetings, supervision meetings and activity (the project allocation itself is retained), FYP work sessions, journal and uploaded evidence. It does not delete the official student record or unrelated students.</p>
      <div className="flex flex-wrap gap-2"><button type="button" onClick={() => { setSelected(null); setPreview(null) }} className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm">Cancel</button><button type="button" onClick={remove} disabled={saving} className="rounded-md bg-red-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{saving ? 'Removing test data…' : 'Delete Student Test Data'}</button></div>
    </div>}
  </section>
}
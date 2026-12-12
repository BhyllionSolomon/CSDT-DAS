import { useEffect, useState } from 'react'
import api from '../services/api'

function ManageProgrammes() {
    const [programmes, setProgrammes] = useState([])
    const [departments, setDepartments] = useState([])
    const [code, setCode] = useState('')
    const [name, setName] = useState('')
    const [departmentId, setDepartmentId] = useState('')
    const [description, setDescription] = useState('')
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')

    async function loadData() {
        setLoading(true)
        setError('')
        try {
            const [programmeResponse, departmentResponse] = await Promise.all([
                api.get('/programmes'),
                api.get('/departments')
            ])
            setProgrammes(programmeResponse.data || [])
            setDepartments((departmentResponse.data || []).filter(d => d.active !== false))
        } catch (err) {
            setError(err.response?.data?.message || err.message || 'Could not load programmes and departments.')
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => { loadData() }, [])

    async function handleSubmit(event) {
        event.preventDefault()
        setSaving(true)
        setError('')
        setSuccess('')
        try {
            const params = new URLSearchParams({
                code: code.trim().toUpperCase(),
                name: name.trim(),
                departmentId: String(departmentId),
                description: description.trim()
            })
            await api.post(`/programmes?${params.toString()}`)
            setCode('')
            setName('')
            setDescription('')
            setSuccess(`${name.trim()} has been added successfully.`)
            await loadData()
        } catch (err) {
            setError(err.response?.data?.message || err.response?.data?.error || err.message || 'Could not add programme.')
        } finally {
            setSaving(false)
        }
    }

    return (
        <div className="max-w-5xl mx-auto">
            <div className="mb-6">
                <h1 className="text-2xl font-bold text-text">Manage Programmes</h1>
                <p className="text-sm text-text-muted mt-1">Add and view academic programmes available for student records and registration.</p>
            </div>

            {error && <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
            {success && <div role="status" className="mb-4 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">{success}</div>}

            <form onSubmit={handleSubmit} className="bg-surface border border-border rounded-xl p-5 mb-7">
                <h2 className="text-lg font-semibold text-text mb-4">Add New Programme</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <label className="block text-sm font-medium text-text">
                        Programme Name
                        <input required value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Physics" className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-text" />
                    </label>
                    <label className="block text-sm font-medium text-text">
                        Programme Code
                        <input required value={code} onChange={e => setCode(e.target.value.toUpperCase())} placeholder="e.g. PHY" maxLength={20} className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-text uppercase" />
                    </label>
                    <label className="block text-sm font-medium text-text md:col-span-2">
                        Department
                        <select required value={departmentId} onChange={e => setDepartmentId(e.target.value)} className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-text">
                            <option value="">Select department</option>
                            {departments.map(department => <option key={department.id} value={department.id}>{department.name} ({department.code})</option>)}
                        </select>
                    </label>
                    <label className="block text-sm font-medium text-text md:col-span-2">
                        Description (optional)
                        <textarea value={description} onChange={e => setDescription(e.target.value)} rows={2} placeholder="Optional programme description" className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-text" />
                    </label>
                </div>
                <div className="mt-5 flex justify-end">
                    <button type="submit" disabled={saving || loading || departments.length === 0} className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
                        {saving ? 'Saving…' : 'Add Programme'}
                    </button>
                </div>
                {!loading && departments.length === 0 && <p className="mt-3 text-sm text-amber-700">No active department is available. Activate or create a department before adding a programme.</p>}
            </form>

            <section className="bg-surface border border-border rounded-xl overflow-hidden">
                <div className="flex items-center justify-between px-5 py-4 border-b border-border">
                    <h2 className="font-semibold text-text">Existing Programmes</h2>
                    <span className="text-xs text-text-muted">{programmes.length} programme(s)</span>
                </div>
                {loading ? <p className="p-5 text-sm text-text-muted">Loading programmes…</p> : programmes.length === 0 ? <p className="p-5 text-sm text-text-muted">No programmes found.</p> : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-background text-text-muted"><tr><th className="text-left px-5 py-3">Code</th><th className="text-left px-5 py-3">Programme</th><th className="text-left px-5 py-3">Department</th><th className="text-left px-5 py-3">Status</th></tr></thead>
                            <tbody className="divide-y divide-border">
                                {programmes.map(programme => <tr key={programme.id}>
                                    <td className="px-5 py-3 font-semibold text-text">{programme.code}</td>
                                    <td className="px-5 py-3 text-text">{programme.name}</td>
                                    <td className="px-5 py-3 text-text-muted">{programme.departmentName || programme.department?.name || '—'}</td>
                                    <td className="px-5 py-3"><span className={programme.active === false ? 'text-red-600' : 'text-green-700'}>{programme.active === false ? 'Inactive' : 'Active'}</span></td>
                                </tr>)}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </div>
    )
}

export default ManageProgrammes

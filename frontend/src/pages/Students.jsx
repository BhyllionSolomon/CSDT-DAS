import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { getAllStudents, createStudent, unlinkStudentAccount } from '../services/studentService'
import { getAllSessions } from '../services/sessionService'
import { getAllProgrammes } from '../services/programmeService'
import api from '../services/api'
import { useAuth } from '../context/AuthContext'

const EMPTY_FORM = {
    matricNumber: '',
    fullName: '',
    phoneNumber: '',
    departmentId: '',
    programmeId: '',
    levelId: '',
    academicSessionId: '',
}

function Students() {
    const { user } = useAuth()
    const [searchParams] = useSearchParams()
    const canAddStudents = ['HOD', 'ADMIN'].includes(user?.role)
    const [students, setStudents] = useState([])
    const [studentSearch, setStudentSearch] = useState('')
    const [departments, setDepartments] = useState([])
    const [programmes, setProgrammes] = useState([])
    const [levels, setLevels] = useState([])
    const [sessions, setSessions] = useState([])
    const [loading, setLoading] = useState(true)
    const [showForm, setShowForm] = useState(false)
    const [saving, setSaving] = useState(false)
    const [form, setForm] = useState(EMPTY_FORM)
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')
    const [studentToUnlink, setStudentToUnlink] = useState(null)
    const [unlinkingId, setUnlinkingId] = useState(null)
    const isAdmin = user?.role === 'ADMIN' || user?.roles?.includes('ADMIN')

    useEffect(() => {
        getAllStudents()
            .then(setStudents)
            .catch((err) => setError(err.response?.data?.message || err.message))
            .finally(() => setLoading(false))

        if (canAddStudents) {
            Promise.all([
                api.get('/departments').then((r) => r.data),
                getAllProgrammes(),
                api.get('/levels').then((r) => r.data),
                getAllSessions(),
            ]).then(([d, p, l, s]) => {
                const activeDepartments = d.filter((item) => item.active !== false)
                const activeProgrammes = p.filter((item) => item.active !== false)
                const activeLevels = l.filter((item) => item.active !== false)
                const activeSessions = s.filter((item) => item.active !== false)
                setDepartments(activeDepartments)
                setProgrammes(activeProgrammes)
                setLevels(activeLevels)
                setSessions(activeSessions)

                const requestedProgrammeId = searchParams.get('programmeId')
                const requestedLevelCode = searchParams.get('levelCode')
                if (requestedProgrammeId && requestedLevelCode) {
                    const selectedProgramme = activeProgrammes.find((item) => String(item.id) === String(requestedProgrammeId))
                    const selectedLevel = activeLevels.find((item) =>
                        String(item.code || item.levelNumber || item.name).replace(/\D/g, '') === requestedLevelCode
                    )
                    if (selectedProgramme && selectedLevel) {
                        setForm((current) => ({
                            ...current,
                            departmentId: String(selectedProgramme.departmentId),
                            programmeId: String(selectedProgramme.id),
                            levelId: String(selectedLevel.id),
                        }))
                        setShowForm(true)
                    }
                }
            }).catch((err) => {
                setError(err.response?.data?.message || 'Could not load the student registration options. Please refresh and try again.')
            })
        }
    }, [canAddStudents])

    const filteredStudents = useMemo(() => {
        const query = studentSearch.trim().toLowerCase()
        if (!query) return students
        return students.filter((student) =>
            [student.fullName, student.matricNumber, student.departmentCode, student.programmeCode, student.levelCode]
                .some((value) => String(value || '').toLowerCase().includes(query))
        )
    }, [students, studentSearch])

    const availableProgrammes = useMemo(
        () => programmes.filter((p) => String(p.departmentId) === String(form.departmentId)),
        [programmes, form.departmentId]
    )

    function updateField(field, value) {
        setForm((current) => ({
            ...current,
            [field]: value,
            ...(field === 'departmentId' ? { programmeId: '' } : {}),
        }))
        setError('')
        setSuccess('')
    }

    async function handleCreateStudent(event) {
        event.preventDefault()
        setError('')
        setSuccess('')

        if (!form.matricNumber.trim() || !form.fullName.trim() ||
            !form.departmentId || !form.programmeId || !form.levelId || !form.academicSessionId) {
            setError('Complete all required fields before saving.')
            return
        }

        setSaving(true)
        try {
            const created = await createStudent({
                ...form,
                matricNumber: form.matricNumber.trim(),
                fullName: form.fullName.trim(),
                phoneNumber: form.phoneNumber.trim(),
                departmentId: Number(form.departmentId),
                programmeId: Number(form.programmeId),
                levelId: Number(form.levelId),
                academicSessionId: Number(form.academicSessionId),
            })
            setStudents((current) => [created, ...current])
            setForm(EMPTY_FORM)
            setShowForm(false)
            setSuccess(`Student ${created.fullName} (${created.matricNumber}) has been added successfully.`)
        } catch (err) {
            setError(err.response?.data?.message || err.response?.data?.error || err.message || 'The student could not be added.')
        } finally {
            setSaving(false)
        }
    }

    async function handleUnlinkAccount() {
        if (!studentToUnlink) return
        setError('')
        setSuccess('')
        setUnlinkingId(studentToUnlink.id)
        try {
            const response = await unlinkStudentAccount(studentToUnlink.id)
            setSuccess(typeof response === 'string' ? response : 'Student login successfully released.')
            setStudentToUnlink(null)
        } catch (err) {
            setError(err.response?.data?.message || err.response?.data?.error || err.message || 'The student login could not be released.')
        } finally {
            setUnlinkingId(null)
        }
    }

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 className="text-2xl font-bold text-slate-800">Students</h2>
                    <p className="mt-1 text-sm text-slate-500">View and manage student records in the department.</p>
                </div>
                {canAddStudents && (
                    <button
                        type="button"
                        onClick={() => { setShowForm((value) => !value); setError(''); setSuccess('') }}
                        className="rounded-lg bg-slate-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-900"
                    >
                        {showForm ? 'Close Form' : '+ Add Student'}
                    </button>
                )}
            </div>

            {success && <div role="status" className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{success}</div>}
            {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

            {studentToUnlink && (
                <div role="dialog" aria-modal="true" aria-labelledby="unlink-title" className="rounded-xl border border-amber-300 bg-amber-50 p-4">
                    <h3 id="unlink-title" className="font-semibold text-amber-950">Release student login?</h3>
                    <p className="mt-2 text-sm text-amber-900">This disables the old login and releases its email so the student can register again. The official student record, course records and FYP meetings, messages and journals will remain unchanged.</p>
                    <p className="mt-2 text-sm font-semibold text-slate-800">{studentToUnlink.fullName} · {studentToUnlink.matricNumber}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                        <button type="button" disabled={unlinkingId !== null} onClick={handleUnlinkAccount} className="rounded-lg bg-amber-700 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-800 disabled:opacity-60">{unlinkingId === studentToUnlink.id ? 'Releasing login…' : 'Confirm unlink'}</button>
                        <button type="button" disabled={unlinkingId !== null} onClick={() => setStudentToUnlink(null)} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700">Cancel</button>
                    </div>
                </div>
            )}

            {showForm && canAddStudents && (
                <form onSubmit={handleCreateStudent} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="mb-4">
                        <h3 className="text-lg font-semibold text-slate-800">Add a Student</h3>
                        <p className="mt-1 text-sm text-slate-500">Enter the student's admission details. Fields marked * are required.</p>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        <div>
                            <label className="mb-1 block text-sm font-medium text-slate-700">Matric Number *</label>
                            <input required value={form.matricNumber} onChange={(e) => updateField('matricNumber', e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500" placeholder="e.g. KDU/CSC/..." />
                        </div>
                        <div>
                            <label className="mb-1 block text-sm font-medium text-slate-700">Full Name *</label>
                            <input required value={form.fullName} onChange={(e) => updateField('fullName', e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500" placeholder="Student's full name" />
                        </div>
                        <div>
                            <label className="mb-1 block text-sm font-medium text-slate-700">Phone Number</label>
                            <input type="tel" value={form.phoneNumber} onChange={(e) => updateField('phoneNumber', e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500" placeholder="Optional" />
                        </div>
                        <div>
                            <label className="mb-1 block text-sm font-medium text-slate-700">Department *</label>
                            <select required value={form.departmentId} onChange={(e) => updateField('departmentId', e.target.value)} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
                                <option value="">Select department</option>
                                {departments.map((d) => <option key={d.id} value={d.id}>{d.code} — {d.name}</option>)}
                            </select>
                        </div>
                        <div>
                            <label className="mb-1 block text-sm font-medium text-slate-700">Programme *</label>
                            <select required value={form.programmeId} onChange={(e) => updateField('programmeId', e.target.value)} disabled={!form.departmentId} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100">
                                <option value="">Select programme</option>
                                {availableProgrammes.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
                            </select>
                        </div>
                        <div>
                            <label className="mb-1 block text-sm font-medium text-slate-700">Current Level *</label>
                            <select required value={form.levelId} onChange={(e) => updateField('levelId', e.target.value)} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
                                <option value="">Select level</option>
                                {levels.sort((a, b) => Number(a.levelNumber ?? 0) - Number(b.levelNumber ?? 0)).map((l) => <option key={l.id} value={l.id}>{l.name || l.code}</option>)}
                            </select>
                        </div>
                        <div>
                            <label className="mb-1 block text-sm font-medium text-slate-700">Admission Academic Session *</label>
                            <select required value={form.academicSessionId} onChange={(e) => updateField('academicSessionId', e.target.value)} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
                                <option value="">Select session</option>
                                {sessions.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                            </select>
                        </div>
                    </div>

                    {(departments.length === 0 || programmes.length === 0 || levels.length === 0 || sessions.length === 0) && (
                        <p className="mt-4 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">Some registration options are not configured. Check departments, programmes, levels and academic sessions before adding a student.</p>
                    )}

                    <div className="mt-5 flex flex-wrap justify-end gap-2">
                        <button type="button" onClick={() => { setShowForm(false); setForm(EMPTY_FORM); setError('') }} className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Cancel</button>
                        <button type="submit" disabled={saving} className="rounded-md bg-green-700 px-5 py-2 text-sm font-semibold text-white hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-60">{saving ? 'Saving Student…' : 'Save Student'}</button>
                    </div>
                </form>
            )}

            <div className="overflow-hidden rounded-lg bg-white shadow">
                <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <h3 className="font-semibold text-slate-800">Student Records</h3>
                        <span className="text-sm text-slate-500">{filteredStudents.length} of {students.length} student{students.length === 1 ? '' : 's'}</span>
                    </div>
                    <input
                        type="search"
                        value={studentSearch}
                        onChange={(event) => setStudentSearch(event.target.value)}
                        placeholder="Search by name, matric number, department…"
                        aria-label="Search student records"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 sm:max-w-md"
                    />
                </div>
                {loading ? <p className="px-4 py-8 text-center text-slate-500">Loading students…</p> : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-slate-50 text-xs uppercase text-slate-600">
                                <tr>
                                    <th className="px-4 py-3">Matric No.</th>
                                    <th className="px-4 py-3">Name</th>
                                    <th className="px-4 py-3">Department</th>
                                    <th className="px-4 py-3">Programme</th>
                                    <th className="px-4 py-3">Level</th>
                                    <th className="px-4 py-3">Status</th>
                                    {isAdmin && <th className="px-4 py-3">Account</th>}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {filteredStudents.map((student) => (
                                    <tr key={student.id} className="hover:bg-slate-50">
                                        <td className="px-4 py-3 font-medium text-slate-800">
                                            <Link to={`/students/${student.id}/results`} className="text-blue-600 hover:underline">{student.matricNumber}</Link>
                                        </td>
                                        <td className="px-4 py-3">{student.fullName}</td>
                                        <td className="px-4 py-3">{student.departmentCode}</td>
                                        <td className="px-4 py-3">{student.programmeCode}</td>
                                        <td className="px-4 py-3">{student.levelCode}</td>
                                        <td className="px-4 py-3">
                                            <span className={`rounded-full px-2 py-1 text-xs font-medium ${student.status === 'ACTIVE' ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-600'}`}>{student.status}</span>
                                        </td>
                                        {isAdmin && <td className="px-4 py-3">
                                            <button type="button" onClick={() => setStudentToUnlink(student)} className="rounded-md border border-amber-300 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-50">Unlink login</button>
                                        </td>}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        {filteredStudents.length === 0 && <p className="py-8 text-center text-slate-400">{studentSearch.trim() ? 'No students match your search.' : 'No students found.'}</p>}
                    </div>
                )}
            </div>
        </div>
    )
}

export default Students
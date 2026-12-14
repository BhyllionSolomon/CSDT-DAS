import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import api from '../services/api'

async function getMyAllocations(lecturerId) {
    const response = await api.get(`/allocations/lecturer/${lecturerId}`)
    return response.data
}

async function getRegistrationsForCourse(courseId, sessionId, semester) {
    const response = await api.get(
        `/course-registrations/course/${courseId}/session/${sessionId}/semester/${semester}`
    )
    return response.data
}

function LecturerStudents() {
    const { user } = useAuth()
    const [groups, setGroups] = useState([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState(null)
    const [activating, setActivating] = useState({})
    const [activationCodes, setActivationCodes] = useState({})
    const [activationError, setActivationError] = useState(null)

    useEffect(() => {
        async function load() {
            try {
                const allocations = await getMyAllocations(user.id)
                const withStudents = await Promise.all(
                    allocations.map(async (a) => {
                        const students = await getRegistrationsForCourse(
                            a.courseId, a.academicSessionId, a.semester
                        )
                        return { ...a, students }
                    })
                )
                setGroups(withStudents)
            } catch (err) {
                setError(err.response?.data?.message || err.message)
            } finally {
                setLoading(false)
            }
        }
        load()
    }, [user.id])

    async function activateStudent(student) {
        setActivationError(null)
        setActivating((current) => ({ ...current, [student.id]: true }))
        try {
            const response = await api.post('/clearance/lecturer/activate/' + student.id)
            setActivationCodes((current) => ({ ...current, [student.id]: response.data.registrationCode }))
        } catch (err) {
            setActivationError(err.response?.data?.message || err.message)
        } finally {
            setActivating((current) => ({ ...current, [student.id]: false }))
        }
    }

    if (loading) return <p className="text-slate-500">Loading…</p>
    if (error) return <p className="text-red-600">{error}</p>

    return (
        <div>
            <h2 className="text-2xl font-bold text-slate-800 mb-2">My Students</h2>
            <p className="text-sm theme-text-muted mb-4">Activate full CSDT-DAS access for students registered in courses assigned to you. Confirm their payment evidence before activating.</p>
            {activationError && <div className="mb-4 rounded-lg bg-red-50 text-red-700 px-4 py-3 text-sm">{activationError}</div>}

            {groups.length === 0 && (
                <p className="text-slate-500">You have no assigned courses yet.</p>
            )}

            {groups.map((g) => (
                <div key={g.id} className="bg-white rounded-lg shadow overflow-hidden mb-6">
                    <div className="bg-slate-800 text-white px-4 py-2 text-sm font-semibold">
                        {g.courseCode} — {g.courseTitle} ({g.students.length} students)
                    </div>
                    <table className="w-full text-sm text-left">
                        <thead className="bg-slate-50 text-slate-600 uppercase text-xs">
                        <tr>
                            <th className="px-4 py-2">Matric No.</th>
                            <th className="px-4 py-2">Name</th>
                            <th className="px-4 py-2">Full activation</th>
                        </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                        {g.students.map((s) => (
                            <tr key={s.id}>
                                <td className="px-4 py-2 font-medium">{s.matricNumber}</td>
                                <td className="px-4 py-2">{s.studentName}</td>
                                <td className="px-4 py-2">
                                    {activationCodes[s.id] ? <span className="text-green-700 font-semibold text-xs">Activated · {activationCodes[s.id]}</span> : <button type="button" disabled={!!activating[s.id]} onClick={() => activateStudent(s)} className="accent-gradient text-white rounded-lg px-3 py-1.5 text-xs font-medium disabled:opacity-50">{activating[s.id] ? "Activating…" : "Activate full access"}</button>}
                                </td>
                            </tr>
                        ))}
                        </tbody>
                    </table>
                </div>
            ))}
        </div>
    )
}

export default LecturerStudents
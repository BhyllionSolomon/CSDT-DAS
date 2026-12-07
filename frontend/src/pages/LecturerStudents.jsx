import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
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
    const [query, setQuery] = useState('')
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState(null)

    useEffect(() => {
        let active = true
        async function load() {
            setLoading(true)
            setError(null)
            try {
                const allocations = await getMyAllocations(user.id)
                const withStudents = await Promise.all(
                    allocations.map(async (allocation) => {
                        const students = await getRegistrationsForCourse(
                            allocation.courseId, allocation.academicSessionId, allocation.semester
                        )
                        return { ...allocation, students: Array.isArray(students) ? students : [] }
                    })
                )
                withStudents.sort((a, b) =>
                    String(b.academicSessionName).localeCompare(String(a.academicSessionName))
                    || String(a.semester).localeCompare(String(b.semester))
                    || String(a.courseCode).localeCompare(String(b.courseCode))
                )
                if (active) setGroups(withStudents)
            } catch (err) {
                if (active) setError(err.response?.data?.message || err.message || 'Unable to load your course class lists.')
            } finally {
                if (active) setLoading(false)
            }
        }
        if (user?.id) load()
        else setLoading(false)
        return () => { active = false }
    }, [user?.id])

    const totalEnrolments = groups.reduce((sum, group) => sum + group.students.length, 0)
    const uniqueStudents = new Set(groups.flatMap(group => group.students.map(student => student.studentId))).size
    const filteredGroups = useMemo(() => {
        const term = query.trim().toLowerCase()
        if (!term) return groups
        return groups.map(group => ({
            ...group,
            students: group.students.filter(student =>
                [student.studentName, student.matricNumber, group.courseCode, group.courseTitle,
                    group.academicSessionName, group.semester]
                    .some(value => String(value || '').toLowerCase().includes(term))
            ),
        })).filter(group =>
            [group.courseCode, group.courseTitle, group.academicSessionName, group.semester]
                .some(value => String(value || '').toLowerCase().includes(term))
            || group.students.length > 0
        )
    }, [groups, query])

    if (loading) return <p className="theme-text-muted">Loading your course class lists…</p>

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h2 className="text-2xl font-bold">My Courses & Students</h2>
                    <p className="theme-text-muted text-sm mt-1">
                        Every course allocated to your lecturer account and the students registered for it.
                    </p>
                </div>
                <Link to="/my-courses" className="text-sm font-semibold" style={{ color: 'var(--accent)' }}>
                    View course allocations →
                </Link>
            </div>

            {error && <div className="card p-4 text-sm text-red-600">{error}</div>}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="card p-4">
                    <p className="text-xs theme-text-muted">Allocated course offerings</p>
                    <p className="text-2xl font-bold mt-1">{groups.length}</p>
                </div>
                <div className="card p-4">
                    <p className="text-xs theme-text-muted">Course registrations</p>
                    <p className="text-2xl font-bold mt-1">{totalEnrolments}</p>
                </div>
                <div className="card p-4">
                    <p className="text-xs theme-text-muted">Unique students</p>
                    <p className="text-2xl font-bold mt-1">{uniqueStudents}</p>
                </div>
            </div>

            <div className="card p-3">
                <label htmlFor="lecturer-class-search" className="block text-sm font-medium mb-2">
                    Search courses or students
                </label>
                <input
                    id="lecturer-class-search"
                    value={query}
                    onChange={event => setQuery(event.target.value)}
                    placeholder="Course code, course title, student name or matric number…"
                    className="w-full border theme-border rounded-lg px-3 py-2 text-sm"
                />
            </div>

            {groups.length === 0 && !error && (
                <div className="card p-6">
                    <p className="font-semibold">No course allocations found.</p>
                    <p className="text-sm theme-text-muted mt-1">Courses allocated or claimed under your lecturer account will appear here.</p>
                </div>
            )}

            {groups.length > 0 && filteredGroups.length === 0 && (
                <div className="card p-6 text-sm theme-text-muted">No courses or students match your search.</div>
            )}

            <div className="space-y-4">
                {filteredGroups.map(group => (
                    <section key={group.id} className="card overflow-hidden">
                        <div className="px-4 py-3 theme-sidebar text-white">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <p className="font-bold">{group.courseCode} — {group.courseTitle}</p>
                                    <p className="text-xs text-white/70 mt-1">
                                        {group.academicSessionName} · {group.semester} semester
                                        {group.levelName ? ` · ${group.levelName}` : ''}
                                    </p>
                                </div>
                                <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
                                    {group.students.length} {group.students.length === 1 ? 'student' : 'students'}
                                </span>
                            </div>
                        </div>
                        {group.students.length === 0 ? (
                            <p className="p-4 text-sm theme-text-muted">No students have registered for this course offering yet.</p>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm text-left">
                                    <thead style={{ backgroundColor: 'var(--surface-soft)' }} className="theme-text-muted text-xs uppercase">
                                        <tr>
                                            <th className="px-4 py-3">S/N</th>
                                            <th className="px-4 py-3">Matriculation number</th>
                                            <th className="px-4 py-3">Student name</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y theme-border">
                                        {group.students.map((student, index) => (
                                            <tr key={student.id || student.studentId || student.matricNumber}>
                                                <td className="px-4 py-3 theme-text-muted">{index + 1}</td>
                                                <td className="px-4 py-3 font-medium">{student.matricNumber}</td>
                                                <td className="px-4 py-3">{student.studentName}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </section>
                ))}
            </div>
        </div>
    )
}

export default LecturerStudents

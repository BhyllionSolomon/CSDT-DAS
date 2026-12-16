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

async function getCourseConnections(courseId, sessionId, semester) {
    const response = await api.get(
        `/course-access-codes/course/${courseId}/session/${sessionId}/semester/${semester}/connections`
    )
    return response.data
}

// The existing CA sheet uses the authorised lecturer roster, which includes
// active students in the course's programme/level cohort as well as registrants.
async function getCourseCohort(courseId, sessionId, semester) {
    const response = await api.get('/ca/sheet', {
        params: { courseId, sessionId, semester },
    })
    return response.data?.students || []
}

function LecturerStudents() {
    const { user } = useAuth()
    const [groups, setGroups] = useState([])
    const [query, setQuery] = useState('')
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState(null)
    const [refreshKey, setRefreshKey] = useState(0)
    const [activatingGroupId, setActivatingGroupId] = useState(null)
    const [activationMessage, setActivationMessage] = useState('')
    const [generatedCode, setGeneratedCode] = useState(null)
    const [issuingCode, setIssuingCode] = useState(null)

    useEffect(() => {
        let active = true
        async function load(silent = false) {
            if (!silent) setLoading(true)
            setError(null)
            try {
                const allocations = await getMyAllocations(user.id)
                const withStudents = await Promise.all(
                    allocations.map(async (allocation) => {
                        const [cohort, registrations, connections] = await Promise.all([
                            getCourseCohort(allocation.courseId, allocation.academicSessionId, allocation.semester),
                            getRegistrationsForCourse(allocation.courseId, allocation.academicSessionId, allocation.semester),
                            getCourseConnections(allocation.courseId, allocation.academicSessionId, allocation.semester),
                        ])
                        const registeredIds = new Set(
                            (Array.isArray(registrations) ? registrations : [])
                                .filter(registration => String(registration.status || '').toUpperCase() === 'REGISTERED')
                                .map(registration => String(registration.studentId))
                        )
                        const connectedIds = new Set(
                            (Array.isArray(connections) ? connections : []).map(connection => String(connection.studentId))
                        )
                        const students = (Array.isArray(cohort) ? cohort : []).map(student => ({
                            studentId: student.studentId,
                            matricNumber: student.matricNumber,
                            studentName: student.fullName,
                            connectionStatus: connectedIds.has(String(student.studentId))
                                ? 'CONNECTED'
                                : 'NOT_CONNECTED',
                            registrationStatus: registeredIds.has(String(student.studentId))
                                ? 'REGISTERED'
                                : 'COHORT ONLY',
                        }))
                        return { ...allocation, students }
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
        const refreshTimer = user?.id ? window.setInterval(() => load(true), 20000) : null
        return () => {
            active = false
            if (refreshTimer) window.clearInterval(refreshTimer)
        }
    }, [user?.id, refreshKey])

    async function activateCourseCohort(group) {
        const key = String(group.id)
        setActivatingGroupId(key)
        setActivationMessage('')
        setError(null)
        try {
            const response = await api.post(
                `/course-registrations/course/${group.courseId}/session/${group.academicSessionId}/semester/${group.semester}/lecturer-activate`
            )
            setActivationMessage(`${response.data} student(s) activated for ${group.courseCode}. Access is limited to this course offering.`)
            setRefreshKey(value => value + 1)
        } catch (err) {
            setError(err.response?.data?.message || err.message || 'Unable to activate this course cohort.')
        } finally {
            setActivatingGroupId(null)
        }
    }

    async function issueCode(group) {
        setIssuingCode(String(group.id)); setError(null); setGeneratedCode(null)
        try {
            const url = '/course-access-codes/course/' + group.courseId + '/session/' + group.academicSessionId + '/semester/' + group.semester
            const response = await api.post(url)
            setGeneratedCode({ groupId: String(group.id), course: group.courseCode, code: response.data.code, message: response.data.message })
        } catch (err) { setError(err.response?.data?.message || err.message || 'Unable to generate course code.') }
        finally { setIssuingCode(null) }
    }

    const totalCohortPlaces = groups.reduce((sum, group) => sum + group.students.length, 0)
    const totalRegistrations = groups.reduce(
        (sum, group) => sum + group.students.filter(student => student.registrationStatus === 'REGISTERED').length, 0
    )
    const uniqueStudents = new Set(groups.flatMap(group => group.students.map(student => student.studentId))).size
    const filteredGroups = useMemo(() => {
        const term = query.trim().toLowerCase()
        if (!term) return groups
        return groups.map(group => ({
            ...group,
            students: group.students.filter(student =>
                [student.studentName, student.matricNumber, student.registrationStatus, student.connectionStatus, group.courseCode, group.courseTitle,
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
                        See which students are registered and which have successfully joined each course using the lecturer's access code.
                    </p>
                </div>
                <Link to="/my-courses" className="text-sm font-semibold" style={{ color: 'var(--accent)' }}>
                    View course allocations →
                </Link>
            </div>

            {error && <div className="card p-4 text-sm text-red-600">{error}</div>}
            {generatedCode && <div className="card p-4 space-y-2"><p className="font-semibold">{generatedCode.course} shared course access code</p><p className="text-sm theme-text-muted">{generatedCode.message}</p><div className="flex items-center gap-3"><code className="text-xl font-bold">{generatedCode.code}</code><button type="button" className="rounded-lg border theme-border px-3 py-2 text-sm" onClick={() => navigator.clipboard?.writeText(generatedCode.code)}>Copy code</button></div><p className="text-xs theme-text-muted">Send this same code to all eligible students taking this course.</p></div>}

            <div className="lecturer-students-workspace"><div className="lecturer-students-tools"><div className="grid grid-cols-1 gap-3">
                <div className="card p-3">
                    <p className="text-xs theme-text-muted">Allocated course offerings</p>
                    <p className="text-xl font-bold mt-1">{groups.length}</p>
                </div>
                <div className="card p-3">
                    <p className="text-xs theme-text-muted">Students in course cohorts</p>
                    <p className="text-xl font-bold mt-1">{totalCohortPlaces}</p>
                </div>
                <div className="card p-3">
                    <p className="text-xs theme-text-muted">Confirmed course registrations</p>
                    <p className="text-xl font-bold mt-1">{totalRegistrations}</p>
                </div>
            </div>



            </div><main className="lecturer-students-roster min-w-0 space-y-4">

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
                                    <div className="flex flex-wrap items-center gap-2">
                                        <p className="font-bold">{group.courseCode} — {group.courseTitle}</p>
                                        <button
                                            type="button"
                                            onClick={() => activateCourseCohort(group)}
                                            disabled={activatingGroupId === String(group.id) || group.students.length === 0}
                                            className="rounded-lg bg-white/15 hover:bg-white/25 disabled:opacity-50 px-3 py-1 text-xs font-semibold"
                                            title="Activate the eligible student cohort for this course only"
                                        >
                                            {activatingGroupId === String(group.id) ? 'Activating…' : 'Activate students'}
                                        </button>
                                        <button type="button" onClick={() => issueCode(group)} disabled={issuingCode === String(group.id)} className="rounded-lg bg-white/15 px-3 py-1 text-xs font-semibold disabled:opacity-50">{issuingCode === String(group.id) ? 'Generating…' : 'Generate course code'}</button>
                                    </div>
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
                        {generatedCode?.groupId === String(group.id) && (
                            <div className="px-4 py-3 border-b theme-border" style={{ backgroundColor: 'var(--surface-soft)' }}>
                                <p className="font-semibold">{generatedCode.course} shared course access code</p>
                                <p className="text-sm theme-text-muted mt-1">{generatedCode.message}</p>
                                <div className="flex flex-wrap items-center gap-3 mt-2">
                                    <code className="text-xl font-bold tracking-wide">{generatedCode.code}</code>
                                    <button type="button" className="rounded-lg border theme-border px-3 py-2 text-sm font-semibold" onClick={() => navigator.clipboard?.writeText(generatedCode.code)}>Copy code</button>
                                </div>
                                <p className="text-xs theme-text-muted mt-1">Send this same code to all eligible students taking this course.</p>
                            </div>
                        )}
                        {activationMessage.includes(group.courseCode) && (
                            <p className="px-4 py-2 text-sm text-green-700 bg-green-50">{activationMessage}</p>
                        )}
                        {group.students.length === 0 ? (
                            <p className="p-4 text-sm theme-text-muted">No students are currently listed in this course cohort.</p>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm text-left">
                                    <thead style={{ backgroundColor: 'var(--surface-soft)' }} className="theme-text-muted text-xs uppercase">
                                        <tr>
                                            <th className="px-4 py-3">S/N</th>
                                            <th className="px-4 py-3">Matriculation number</th>
                                            <th className="px-4 py-3">Student name</th>
                                            <th className="px-4 py-3">Registration status</th>
                                            <th className="px-4 py-3">Course connection</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y theme-border">
                                        {group.students.map((student, index) => (
                                            <tr key={student.studentId || student.matricNumber}>
                                                <td className="px-4 py-3 theme-text-muted">{index + 1}</td>
                                                <td className="px-4 py-3 font-medium">{student.matricNumber}</td>
                                                <td className="px-4 py-3">{student.studentName}</td>
                                                <td className="px-4 py-3">
                                                    <span className={student.registrationStatus === 'REGISTERED'
                                                        ? 'inline-flex items-center rounded-full bg-green-100 px-2.5 py-1 text-xs font-semibold text-green-800'
                                                        : 'inline-flex items-center rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800'}>
                                                        {student.registrationStatus === 'REGISTERED' ? 'Registered' : 'Not registered'}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3">
                                                    <span className={student.connectionStatus === 'CONNECTED'
                                                        ? 'inline-flex items-center gap-1 rounded-full bg-green-100 px-2.5 py-1 text-xs font-semibold text-green-800'
                                                        : 'inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800'}>
                                                        <span aria-hidden="true">{student.connectionStatus === 'CONNECTED' ? '●' : '○'}</span>
                                                        {student.connectionStatus === 'CONNECTED' ? 'Connected' : 'Not yet connected'}
                                                    </span>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </section>
                ))}
            </div>
            </main></div>
        </div>
    )
}

export default LecturerStudents

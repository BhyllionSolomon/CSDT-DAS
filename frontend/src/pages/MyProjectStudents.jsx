import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { getMyStudents } from '../services/projectService'
import ProjectStudentChat from '../components/ProjectStudentChat'
import ProjectGroupChat from '../components/ProjectGroupChat'

const msg = (err) => err.response?.data?.message || err.message

function MyProjectStudents() {
    const [searchParams] = useSearchParams()
    const [chatTarget, setChatTarget] = useState(null)
    const [showGroup, setShowGroup] = useState(false)
    const [rows, setRows] = useState([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState(null)

    useEffect(() => {
        const studentUserId = Number(searchParams.get('openMessagesFor'))
        const sessionId = Number(searchParams.get('sessionId'))
        if (studentUserId && sessionId) setChatTarget({ studentUserId, sessionId })
    }, [searchParams])

    useEffect(() => {
        getMyStudents().then(setRows).catch((e) => setError(msg(e))).finally(() => setLoading(false))
    }, [])

    if (loading) return <p className="theme-text-muted">Loading…</p>

    return (
        <div className="max-w-4xl">
            <h2 className="text-2xl font-bold mb-2">My Project Students</h2>
            <p className="theme-text-muted text-sm mb-4">The final-year students assigned to you for project supervision this session.</p>\n            {rows.length > 0 && <button onClick={() => setShowGroup(true)} className="accent-gradient text-white rounded-lg px-4 py-2 text-sm font-semibold mb-5">Open Group Discussion · {rows.length} students</button>}

            {error && <div className="mb-4 px-4 py-3 rounded-lg bg-red-50 text-red-700 text-sm">{error}</div>}

            {rows.length === 0 ? (
                <div className="card p-6 text-sm theme-text-muted">No student has been assigned to you yet. The H.O.D assigns supervisors once, at the start of the project year.</div>
            ) : (
                <div className="card overflow-hidden">
                    <div className="theme-sidebar text-white px-4 py-2 text-sm font-semibold">Your supervision list · {rows[0].sessionName} · {rows.length} student(s)</div>
                    <table className="w-full text-sm text-left">
                        <thead style={{ backgroundColor: 'var(--surface-soft)' }} className="theme-text-muted uppercase text-xs">
                        <tr>
                            <th className="px-4 py-2">Student name</th>
                            <th className="px-4 py-2">Matric number</th>
                            <th className="px-4 py-2">Programme</th>
                        </tr>
                        </thead>
                        <tbody className="divide-y theme-border">
                        {rows.map((r) => (
                            <tr key={r.studentId}>
                                <td className="px-4 py-2 font-medium">{r.fullName}</td>
                                <td className="px-4 py-2">{r.matricNumber}</td>
                                <td className="px-4 py-2">{r.programme}</td>
                            </tr>
                        ))}
                        </tbody>
                    </table>
                </div>
            )}
            {showGroup && rows[0]?.sessionId && <ProjectGroupChat sessionId={rows[0].sessionId} onClose={() => setShowGroup(false)} />}\n            {chatTarget && <ProjectStudentChat sessionId={chatTarget.sessionId} studentUserId={chatTarget.studentUserId} onClose={() => setChatTarget(null)} />}
        </div>
    )
}

export default MyProjectStudents

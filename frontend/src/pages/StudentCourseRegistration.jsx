import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { getAllSessions } from '../services/sessionService'
import { currentSessionOf } from '../utils/registrationHelpers'
import api from '../services/api'
import RegistrationPlanner from '../components/RegistrationPlanner'

function StudentCourseRegistration() {
    const { user } = useAuth()
    const [sessions, setSessions] = useState([])
    const [sessionId, setSessionId] = useState('')
    const [semester, setSemester] = useState('FIRST')
    const [registeredNow, setRegisteredNow] = useState(false)
    const [joinCode, setJoinCode] = useState('')
    const [joinMessage, setJoinMessage] = useState('')
    const [joining, setJoining] = useState(false)

    useEffect(() => {
        getAllSessions().then((s) => {
            setSessions(s)
            const current = currentSessionOf(s)
            if (current) setSessionId(String(current.id))
        })
    }, [])

    async function joinCourse(event) {
        event.preventDefault(); setJoining(true); setJoinMessage('')
        try { const response = await api.post('/course-access-codes/redeem', { code: joinCode }); setJoinMessage(response.data.message || 'Course joined successfully.'); setJoinCode('') }
        catch (err) { setJoinMessage(err.response?.data?.message || err.message || 'Unable to join course.') }
        finally { setJoining(false) }
    }

    if (!user.studentId) {
        return (
            <div className="card p-6 max-w-xl">
                <h2 className="text-xl font-bold mb-2">Course Registration</h2>
                <p className="text-sm theme-text-muted">
                    Your account isn't linked to a student record yet. If you have just been added to the department's roster,
                    sign up with your matric number. Otherwise contact your Level Adviser or the H.O.D.
                </p>
            </div>
        )
    }

    return (
        <div className="max-w-3xl">
            <h2 className="text-2xl font-bold mb-1">Course Registration</h2>
            <p className="theme-text-muted text-sm mb-6">{user.fullName} · {user.programmeName} · {user.levelName}</p>
            <form onSubmit={joinCourse} className="card p-4 mb-6 space-y-3"><div><h3 className="font-semibold">Join a course with lecturer code</h3><p className="text-sm theme-text-muted">Enter the shared code sent by your lecturer. Each course has its own code.</p></div><div className="flex flex-wrap gap-2"><input value={joinCode} onChange={e => setJoinCode(e.target.value)} placeholder="Enter course access code" className="flex-1 min-w-0 border theme-border rounded-lg px-3 py-2 text-sm" /><button disabled={joining || !joinCode.trim()} className="rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50" style={{background:"var(--accent)"}}>{joining ? "Joining…" : "Join course"}</button></div>{joinMessage && <p className="text-sm">{joinMessage}</p>}</form>

            {registeredNow && (
                <div className="mb-4 px-4 py-3 rounded-lg bg-green-50 text-green-700 text-sm">
                    Next, open <Link to="/my-registration" className="underline font-medium">Registration &amp; Payment</Link> to check for the code issued by your Level Adviser.
                </div>
            )}

            <div className="card p-4 mb-6 flex gap-4 flex-wrap">
                <div>
                    <label className="block text-sm font-medium mb-1">Session</label>
                    <select value={sessionId} onChange={(e) => setSessionId(e.target.value)} className="border theme-border rounded-lg px-3 py-2 text-sm">
                        {sessions.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                </div>
                <div>
                    <label className="block text-sm font-medium mb-1">Semester</label>
                    <select value={semester} onChange={(e) => setSemester(e.target.value)} className="border theme-border rounded-lg px-3 py-2 text-sm">
                        <option value="FIRST">First</option>
                        <option value="SECOND">Second</option>
                    </select>
                </div>
            </div>

            <RegistrationPlanner studentId={user.studentId} sessionId={sessionId} semester={semester}
                                 onRegistered={() => setRegisteredNow(true)} />
        </div>
    )
}

export default StudentCourseRegistration
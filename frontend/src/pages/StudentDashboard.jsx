import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

function StudentDashboard() {
    const { user } = useAuth()

    if (!user.studentId) {
        return (
            <div>
                <h2 className="text-2xl font-bold mb-2" style={{ color: "var(--text)" }}>Welcome, {user.fullName}</h2>
                <div className="bg-amber-50 border border-amber-300 rounded-lg p-4 text-sm text-amber-800">
                    Your account isn't linked to a student record yet. If you've just been
                    added to the department's roster, try signing up again with your matric
                    number, or contact your Level Adviser.
                </div>
            </div>
        )
    }

    const links = [
        { label: 'Application Activation', to: '/student-activation', desc: 'Manage full CSDT-DAS and separate FYP access' },
        { label: 'Register Courses', to: '/register-courses', desc: 'Carry-overs first, then this semester' },
        { label: 'My Results', to: `/students/${user.studentId}/results`, desc: 'Scores, CGPA, academic history' },
        { label: 'Class Materials & Online Classes', to: '/student-learning', desc: 'View lecturer notes, slides and live classes' },
    ]

    return (
        <div>
            <h2 className="text-2xl font-bold mb-1" style={{ color: "var(--text)" }}>Welcome, {user.fullName}</h2>
            <p className="text-sm mb-6 font-medium" style={{ color: "var(--text-muted)" }}>{user.matricNumber}</p>

            <div className="grid grid-cols-2 gap-4">
                {links.map((l) => (
                    <Link
                        key={l.to}
                        to={l.to}
                        className="bg-white rounded-lg shadow p-6 hover:shadow-md transition-shadow"
                    >
                        <p className="font-semibold" style={{ color: "var(--text)" }}>{l.label}</p>
                        <p className="text-sm" style={{ color: "var(--text-muted)" }}>{l.desc}</p>
                    </Link>
                ))}
            </div>
        </div>
    )
}

export default StudentDashboard
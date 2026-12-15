import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

const LAB_ROLES = ['LAB_OFFICER', 'TECHNICAL_STAFF']
const LAB_PATHS = ['/', '/my-account']

function ProtectedRoute({ children }) {
    const { user, authReady } = useAuth()
    const location = useLocation()

    if (!authReady) return <div className="min-h-screen flex items-center justify-center text-sm" style={{color:'var(--text-muted)'}}>Restoring your secure CSDT-DAS session…</div>
    if (!user) return <Navigate to="/login" replace />

    if (LAB_ROLES.includes(user.role) && !LAB_PATHS.includes(location.pathname)) {
        return <Navigate to="/" replace />
    }

    return children
}

export default ProtectedRoute
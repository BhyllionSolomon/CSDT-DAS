import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import Logo from './Logo'

const LAB_ROLES = ['LAB_OFFICER', 'TECHNICAL_STAFF']
const LAB_PATHS = ['/', '/my-account']

function SessionStartup() {
    return (
        <main className="csdt-startup-screen" role="status" aria-label="CSDT-DAS is starting">
            <style>{`
                .csdt-startup-screen {
                    min-height: 100dvh;
                    display: grid;
                    place-items: center;
                    overflow: hidden;
                    background: var(--bg-gradient), var(--bg);
                }
                .csdt-startup-mark {
                    position: relative;
                    display: grid;
                    place-items: center;
                    width: 104px;
                    height: 104px;
                }
                .csdt-startup-mark:before,
                .csdt-startup-mark:after {
                    content: '';
                    position: absolute;
                    inset: 0;
                    border-radius: 30px;
                    border: 2px solid transparent;
                    border-top-color: var(--jelly-blue, var(--accent));
                    border-right-color: var(--jelly-orange, var(--accent-2));
                    animation: csdt-startup-orbit 1.35s linear infinite;
                }
                .csdt-startup-mark:after {
                    inset: 8px;
                    border-top-color: var(--accent-2);
                    border-right-color: transparent;
                    border-bottom-color: var(--accent);
                    animation-direction: reverse;
                    animation-duration: 1.9s;
                }
                .csdt-startup-logo {
                    width: 58px;
                    height: 58px;
                    filter: drop-shadow(0 8px 20px rgba(32, 217, 255, .2));
                    animation: csdt-startup-breathe 1.8s ease-in-out infinite;
                }
                .csdt-startup-title {
                    margin-top: 22px;
                    font-size: 15px;
                    font-weight: 800;
                    letter-spacing: .22em;
                    color: var(--text);
                }
                .csdt-startup-line {
                    width: 116px;
                    height: 3px;
                    margin-top: 18px;
                    overflow: hidden;
                    border-radius: 999px;
                    background: var(--surface-soft);
                }
                .csdt-startup-line:after {
                    content: '';
                    display: block;
                    width: 42%;
                    height: 100%;
                    border-radius: inherit;
                    background: linear-gradient(90deg, var(--jelly-blue, var(--accent)), var(--jelly-orange, var(--accent-2)));
                    animation: csdt-startup-progress 1.25s ease-in-out infinite;
                }
                @keyframes csdt-startup-orbit {
                    to { transform: rotate(360deg); }
                }
                @keyframes csdt-startup-breathe {
                    0%, 100% { transform: scale(.94); opacity: .88; }
                    50% { transform: scale(1.04); opacity: 1; }
                }
                @keyframes csdt-startup-progress {
                    from { transform: translateX(-110%); }
                    to { transform: translateX(250%); }
                }
                @media (prefers-reduced-motion: reduce) {
                    .csdt-startup-mark:before, .csdt-startup-mark:after,
                    .csdt-startup-logo, .csdt-startup-line:after { animation-duration: 3s; }
                }
            `}</style>
            <div className="flex flex-col items-center">
                <div className="csdt-startup-mark">
                    <Logo className="csdt-startup-logo" />
                </div>
                <div className="csdt-startup-title">CSDT-DAS</div>
                <div className="csdt-startup-line" aria-hidden="true" />
            </div>
        </main>
    )
}

function ProtectedRoute({ children }) {
    const { user, authReady } = useAuth()
    const location = useLocation()

    if (!authReady) return <SessionStartup />
    if (!user) return <Navigate to="/login" replace />

    if (LAB_ROLES.includes(user.role) && !LAB_PATHS.includes(location.pathname)) {
        return <Navigate to="/" replace />
    }

    return children
}

export default ProtectedRoute

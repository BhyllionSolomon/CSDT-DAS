import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { requestPasswordReset, confirmPasswordReset } from '../services/authService'

function Login() {
    const { login } = useAuth()
    const navigate = useNavigate()

    const [username, setUsername] = useState('')
    const [password, setPassword] = useState('')
    const [error, setError] = useState(null)
    const [submitting, setSubmitting] = useState(false)
    const [recoveryOpen, setRecoveryOpen] = useState(false)
    const [recoveryStep, setRecoveryStep] = useState(1)
    const [recoveryId, setRecoveryId] = useState('')
    const [recoveryCode, setRecoveryCode] = useState('')
    const [newPassword, setNewPassword] = useState('')
    const [confirmNewPassword, setConfirmNewPassword] = useState('')
    const [recoveryMessage, setRecoveryMessage] = useState('')
    const [recoveryError, setRecoveryError] = useState('')
    const [recoveryBusy, setRecoveryBusy] = useState(false)

    async function sendRecoveryCode(e) {
        e.preventDefault()
        setRecoveryError(''); setRecoveryMessage(''); setRecoveryBusy(true)
        try {
            await requestPasswordReset(recoveryId.trim())
            setRecoveryStep(2)
            setRecoveryMessage('If the account is active, a 6-digit code has been sent to the email address saved on the account. Check your inbox and spam folder.')
        } catch (err) {
            setRecoveryError(err.response?.data?.message || 'We could not send the code. Please try again.')
        } finally { setRecoveryBusy(false) }
    }

    async function finishRecovery(e) {
        e.preventDefault()
        setRecoveryError(''); setRecoveryMessage('')
        if (newPassword !== confirmNewPassword) {
            setRecoveryError('The two passwords do not match. Please check and try again.')
            return
        }
        setRecoveryBusy(true)
        try {
            await confirmPasswordReset(recoveryId.trim(), recoveryCode.trim(), newPassword)
            setRecoveryMessage('Your password has been reset. You can now sign in with your new password.')
            setRecoveryStep(3)
        } catch (err) {
            setRecoveryError(err.response?.data?.message || 'The code could not be verified. Request a new code and try again.')
        } finally { setRecoveryBusy(false) }
    }

    async function handleSubmit(e) {
        e.preventDefault()
        setError(null)
        setSubmitting(true)

        try {
            await login(username, password)
            navigate('/')
        } catch (err) {
            setError(err.response?.data?.message || 'Invalid username or password.')
        } finally {
            setSubmitting(false)
        }
    }

    return (
        <div className="min-h-screen bg-slate-900 flex items-center justify-center">
            <div className="bg-white rounded-lg shadow-xl p-8 w-full max-w-sm">
                <h1 className="text-2xl font-bold text-slate-800 mb-1">CSDT-DAS</h1>
                <p className="text-slate-500 text-sm mb-6">Sign in to continue</p>

                {error && (
                    <div className="mb-4 px-4 py-3 rounded-md bg-red-50 text-red-700 text-sm">
                        {error}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">
                            Email address, username or matric number
                        </label>
                        <input
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            placeholder="Enter your email, username or matric number"
                            autoComplete="username"
                            required
                            className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm"
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">
                            Password
                        </label>
                        <input
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                            className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm"
                        />
                    </div>

                    <button
                        type="submit"
                        disabled={submitting}
                        className="w-full bg-blue-600 text-white rounded-md py-2 text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
                    >
                        {submitting ? 'Signing in…' : 'Sign In'}
                    </button>
                </form>

                <div className="mt-4 text-center">
                    <button type="button" onClick={() => { setRecoveryOpen(!recoveryOpen); setRecoveryStep(1); setRecoveryError(''); setRecoveryMessage('') }}
                            className="text-sm font-medium text-blue-700 hover:underline">
                        Forgot password?
                    </button>
                </div>

                {recoveryOpen && (
                    <div className="mt-5 border-t border-slate-200 pt-4">
                        <h2 className="font-semibold text-slate-800 mb-1">Reset your password</h2>
                        <p className="text-xs text-slate-500 mb-3">Enter your CSDT-DAS username, staff email, or student matric number. The code goes to the email address saved on your account.</p>
                        {recoveryError && <div className="mb-3 rounded-md bg-red-50 text-red-700 px-3 py-2 text-xs">{recoveryError}</div>}
                        {recoveryMessage && <div className="mb-3 rounded-md bg-green-50 text-green-700 px-3 py-2 text-xs">{recoveryMessage}</div>}
                        {recoveryStep === 1 && (
                            <form onSubmit={sendRecoveryCode} className="space-y-3">
                                <input value={recoveryId} onChange={(e) => setRecoveryId(e.target.value)} required placeholder="Username, staff email or matric number"
                                       className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm" />
                                <button disabled={recoveryBusy} className="w-full bg-slate-800 text-white rounded-md py-2 text-sm disabled:opacity-50">
                                    {recoveryBusy ? 'Sending…' : 'Send verification code'}
                                </button>
                            </form>
                        )}
                        {recoveryStep === 2 && (
                            <form onSubmit={finishRecovery} className="space-y-3">
                                <input value={recoveryCode} onChange={(e) => setRecoveryCode(e.target.value)} required inputMode="numeric" maxLength={6} placeholder="6-digit verification code"
                                       className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm" />
                                <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={8} autoComplete="new-password" placeholder="New password (at least 8 characters)"
                                       className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm" />
                                <input type="password" value={confirmNewPassword} onChange={(e) => setConfirmNewPassword(e.target.value)} required minLength={8} autoComplete="new-password" placeholder="Confirm new password"
                                       className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm" />
                                <button disabled={recoveryBusy} className="w-full bg-slate-800 text-white rounded-md py-2 text-sm disabled:opacity-50">
                                    {recoveryBusy ? 'Updating…' : 'Set new password'}
                                </button>
                                <button type="button" onClick={() => { setRecoveryStep(1); setRecoveryMessage(''); setRecoveryError('') }} className="w-full text-xs text-slate-600 hover:underline">
                                    Request another code
                                </button>
                            </form>
                        )}
                        {recoveryStep === 3 && (
                            <button type="button" onClick={() => { setRecoveryOpen(false); setPassword(''); setRecoveryCode(''); setNewPassword(''); setConfirmNewPassword(''); setRecoveryId(''); setRecoveryStep(1) }}
                                    className="w-full bg-blue-600 text-white rounded-md py-2 text-sm">Return to sign in</button>
                        )}
                    </div>
                )}
            </div>
        </div>
    )
}

export default Login
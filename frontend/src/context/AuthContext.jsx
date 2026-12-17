import { createContext, useContext, useEffect, useState } from 'react'
import { login as loginRequest, signup as signupRequest, getCurrentUser, refreshSession, endSession } from '../services/authService'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
    const [authReady, setAuthReady] = useState(false)
    const [user, setUser] = useState(() => {
        const stored = sessionStorage.getItem('csdtdas_user')
        return stored ? JSON.parse(stored) : null
    })

    useEffect(() => {
        let active = true
        async function restore() {
            try {
                let token = sessionStorage.getItem('csdtdas_token')
                if (!token) {
                    const session = await refreshSession()
                    token = session.token
                    sessionStorage.setItem('csdtdas_token', token)
                }
                const profile = await getCurrentUser()
                if (!active) return
                sessionStorage.setItem('csdtdas_user', JSON.stringify(profile))
                setUser(profile)
            } catch {
                if (!active) return
                sessionStorage.removeItem('csdtdas_token')
                sessionStorage.removeItem('csdtdas_user')
                setUser(null)
            } finally { if (active) setAuthReady(true) }
        }
        restore()
        return () => { active = false }
    }, [])

    async function afterAuth(data) {
        sessionStorage.setItem('csdtdas_token', data.token)
        const profile = await getCurrentUser()
        sessionStorage.setItem('csdtdas_user', JSON.stringify(profile))
        setUser(profile)
    }

    async function login(username, password) {
        await afterAuth(await loginRequest(username, password))
    }

    // Staff accounts wait for the H.O.D. Students complete registration with one activation code
    // and are signed in immediately.
    async function signup(idNumber, fullName, email, username, password, activationCode) {
        const result = await signupRequest(idNumber, fullName, email, username, password, activationCode)
        if (result.pendingApproval) return result
        await afterAuth(result.login)
        return result
    }

    // Reloads the signed-in person's details. A new token is passed when the username changed.
    async function refreshUser(newToken) {
        if (newToken) sessionStorage.setItem('csdtdas_token', newToken)
        const profile = await getCurrentUser()
        sessionStorage.setItem('csdtdas_user', JSON.stringify(profile))
        setUser(profile)
    }

    function logout() {
        endSession().catch(() => {})
        sessionStorage.removeItem('csdtdas_token')
        sessionStorage.removeItem('csdtdas_user')
        setUser(null)
    }

    // Keeps the saved profile fresh, so a change made elsewhere (a linked student record,
    // a new role) shows up when the page opens or the browser tab regains focus.
    useEffect(() => {
        if (!user || !sessionStorage.getItem('csdtdas_token')) return undefined

        let cancelled = false

        function refresh() {
            getCurrentUser()
                .then((profile) => {
                    if (cancelled) return
                    sessionStorage.setItem('csdtdas_user', JSON.stringify(profile))
                    setUser(profile)
                })
                .catch(() => {})
        }

        refresh()
        window.addEventListener('focus', refresh)

        return () => {
            cancelled = true
            window.removeEventListener('focus', refresh)
        }
    }, [user?.username])

    return (
        <AuthContext.Provider value={{ user, login, signup, logout, refreshUser, authReady }}>
            {children}
        </AuthContext.Provider>
    )
}

export function useAuth() {
    return useContext(AuthContext)
}
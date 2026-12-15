import api from './api'

export async function refreshSession() {\n    return (await api.post('/auth/refresh')).data\n}\n\nexport async function endSession() {\n    return api.post('/auth/logout')\n}\n\nexport async function login(username, password) {
    return (await api.post('/auth/login', { username, password })).data
}

export async function signup(idNumber, fullName, email, username, password, activationCode) {
    return (await api.post('/auth/signup', { idNumber, fullName, email, username, password, activationCode })).data
}

// Students: the 6-digit code emailed during sign-up.
export async function verifySignup(idNumber, code) {
    return (await api.post('/auth/signup/verify', { idNumber, code })).data
}

export async function resendSignupCode(idNumber) {
    return (await api.post('/auth/signup/resend', { idNumber })).data
}

export async function getCurrentUser() {
    return (await api.get('/auth/me')).data
}

// Forgotten password: a code is emailed to the address on the account.
export async function requestPasswordReset(identifier) {
    return (await api.post('/auth/forgot-password/request', { identifier })).data
}

export async function confirmPasswordReset(identifier, code, newPassword) {
    return (await api.post('/auth/forgot-password/confirm', { identifier, code, newPassword })).data
}

// My Account (signed in)
export async function getProfile() {
    return (await api.get('/account/profile')).data
}

export async function requestChange(purpose, newValue, currentPassword) {
    return (await api.post('/account/request-change', { purpose, newValue, currentPassword })).data
}

export async function confirmChange(purpose, code, newPassword) {
    return (await api.post('/account/confirm-change', { purpose, code, newPassword })).data
}
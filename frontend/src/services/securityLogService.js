import api from './api'

export async function getSecurityLog() {
    return (await api.get('/security-log')).data
}

export async function getDatabaseChanges() {
    return (await api.get('/security-log/database-changes')).data
}

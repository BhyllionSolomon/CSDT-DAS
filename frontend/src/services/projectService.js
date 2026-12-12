import api from './api'

export async function getStaff() {
    return (await api.get('/projects/staff')).data
}
export async function saveStaff(rows) {
    return (await api.put('/projects/staff', rows)).data
}
export async function getProposal(sessionId) {
    return (await api.get('/projects/proposal', { params: sessionId ? { sessionId } : {} })).data
}
export async function confirmAllocation(sessionId, assignments) {
    return (await api.post('/projects/confirm', { sessionId, assignments })).data
}
export async function getAssignments(sessionId) {
    return (await api.get('/projects/assignments', { params: sessionId ? { sessionId } : {} })).data
}
export async function getAllAssignments() {
    return (await api.get('/projects/assignments/all')).data
}
export async function searchAssignments(query) {
    return (await api.get('/projects/assignments/search', { params: { q: query } })).data
}
export async function searchUnassignedStudents(sessionId, query) {
    return (await api.get('/projects/unassigned-students', { params: { sessionId, q: query } })).data
}
export async function assignUnassignedStudent(sessionId, studentId, supervisorId) {
    return (await api.post('/projects/unassigned-students/assign', { sessionId, studentId, supervisorId })).data
}
export async function reassignAssignment(id, supervisorId) {
    await api.put(`/projects/assignments/${id}/reassign`, { supervisorId })
}
export async function removeAssignment(id) {
    await api.delete(`/projects/assignments/${id}`)
}
export async function createDraft(sessionId) {
    return (await api.post('/projects/drafts', null, { params: sessionId ? { sessionId } : {} })).data
}
export async function getDraft(id) {
    return (await api.get(`/projects/drafts/${id}`)).data
}
export async function getLatestDraft(sessionId) {
    return (await api.get('/projects/drafts/latest', { params: sessionId ? { sessionId } : {} })).data
}
export async function moveDraftItem(draftId, itemId, supervisorId, note = '') {
    return (await api.patch(`/projects/drafts/${draftId}/items/${itemId}`, { supervisorId, note })).data
}
export async function publishDraft(id) {
    return (await api.post(`/projects/drafts/${id}/publish`)).data
}
export async function getPublicSchedule(sessionId) {
    return (await api.get('/projects/public-schedule', { params: sessionId ? { sessionId } : {} })).data
}
export async function getMyStudents() {
    return (await api.get('/projects/my-students')).data
}
export async function getMySupervisor() {
    return (await api.get('/academic-sessions/project-supervisor/mine')).data
}

import api from './api'

const data = (promise) => promise.then((r) => r.data)

export const getCases = (sessionId, all) => data(api.get('/project-suite/cases', { params: { ...(sessionId ? { sessionId } : {}), all } }))
export const getAlerts = (sessionId) => data(api.get('/project-suite/alerts', { params: sessionId ? { sessionId } : {} }))
export const getCase = (id) => data(api.get(`/project-suite/cases/${id}`))
export const saveStage = (id, body) => data(api.put(`/project-suite/cases/${id}/stage`, body))
export const addMeeting = (id, body) => data(api.post(`/project-suite/cases/${id}/meetings`, body))
export const deleteMeeting = (id) => data(api.delete(`/project-suite/meetings/${id}`))
export const saveAssessment = (id, body) => data(api.put(`/project-suite/cases/${id}/assessment`, body))
export const schedulePresentation = (id, body) => data(api.post(`/project-suite/cases/${id}/presentations`, body))
export const setOutcome = (presentationId, body) => data(api.put(`/project-suite/presentations/${presentationId}/outcome`, body))
export const addFeedback = (presentationId, body) => data(api.post(`/project-suite/presentations/${presentationId}/feedback`, body))
export const getPrepPresentationAssessments = (id) => data(api.get(`/project-suite/cases/${id}/prep-presentations`))
export const savePrepPresentationAssessment = (id, body) => data(api.post(`/project-suite/cases/${id}/prep-presentations`, body))

export const getMyProject = () => data(api.get('/project-suite/mine'))
export const getMyStudentProjectThread = (sessionId) => data(api.get('/project-suite/student-messages/mine', { params: { sessionId } }))
export const getStudentProjectThread = (sessionId, studentUserId) => data(api.get(`/project-suite/student-messages/${studentUserId}`, { params: { sessionId } }))
export const editStudentProjectMessage = (messageId, content) => data(api.put(`/project-suite/student-messages/messages/${messageId}`, { content }))
export const sendStudentProjectMessage = ({ sessionId, studentUserId, content, file }) => {
    const body = new FormData()
    body.append('sessionId', sessionId)
    if (studentUserId) body.append('studentUserId', studentUserId)
    if (content) body.append('content', content)
    if (file) body.append('file', file)
    return data(api.post('/project-suite/student-messages', body))
}
export const editProjectGroupMessage = (messageId, content) => data(api.put(`/project-suite/group/messages/${messageId}`, { content }))
export const downloadStudentProjectAttachment = (messageId) => api.get(`/project-suite/student-messages/messages/${messageId}/attachment`, { responseType: 'blob' })
export const getCoordinatorAccess = () => data(api.get('/project-suite/coordinator-access'))
export const getCoordinatorDashboard = (sessionId) => data(api.get('/project-suite/coordinator-dashboard', { params: { sessionId } }))
export const getCoordinatorInbox = () => data(api.get('/project-suite/messages/inbox'))
export const getUnreadCoordinatorMessages = () => data(api.get('/project-suite/messages/unread'))
export const getUnreadStudentProjectMessages = () => data(api.get('/project-suite/student-messages/unread'))
export const getCoordinatorConversation = (sessionId, supervisorId) => data(api.get('/project-suite/messages', { params: { sessionId, ...(supervisorId ? { supervisorId } : {}) } }))
export const sendCoordinatorMessage = (body) => data(api.post('/project-suite/messages', body))
export const editCoordinatorMessage = (messageId, content) => data(api.put(`/project-suite/messages/${messageId}`, { content }))
export const getCoordinatorStudentRating = (supervisionId) => data(api.get(`/project-suite/coordinator-ratings/${supervisionId}`))
export const saveCoordinatorStudentRating = (supervisionId, body) => data(api.put(`/project-suite/coordinator-ratings/${supervisionId}`, body))
export const getSurveyState = () => data(api.get('/project-survey/state'))
export const submitSurvey = (body) => data(api.post('/project-survey/submit', body))
export const setSurveyWindow = (sessionId, open) => data(api.put('/project-survey/window', { sessionId, open }))
export const getSurveyResults = (sessionId) => data(api.get('/project-survey/results', { params: sessionId ? { sessionId } : {} }))

export const STATUS_LABEL = { NOT_STARTED: 'Not started', IN_PROGRESS: 'In progress', SUBMITTED: 'Submitted', APPROVED: 'Approved' }
export const STATUS_COLOR = { NOT_STARTED: '#94a3b8', IN_PROGRESS: '#3b82f6', SUBMITTED: '#f59e0b', APPROVED: '#16a34a' }
export const OUTCOME_LABEL = { NONE: 'Not scheduled', PENDING: 'Scheduled', PASSED: 'Passed', CORRECTIONS_REQUIRED: 'Corrections required', REPRESENT: 'Re-present' }
export const OUTCOME_TONE = {
    NONE: 'bg-slate-200 text-slate-600', PENDING: 'bg-blue-100 text-blue-700', PASSED: 'bg-green-100 text-green-700',
    CORRECTIONS_REQUIRED: 'bg-amber-100 text-amber-700', REPRESENT: 'bg-red-100 text-red-700',
}
export const dateTime = (v) => (v ? new Date(v).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '')
export const day = (v) => (v ? new Date(v).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '')
export const errorOf = (err) => err.response?.data?.message || err.message
export const getProjectGroup = (sessionId) => data(api.get('/project-suite/group', { params: { sessionId } }))
export const sendProjectGroupMessage = (sessionId, content, file) => {
    const body = new FormData()
    body.append('sessionId', sessionId)
    if (content) body.append('content', content)
    if (file) body.append('file', file)
    return data(api.post('/project-suite/group', body))
}
export const downloadProjectGroupAttachment = (messageId) => api.get(`/project-suite/group/messages/${messageId}/attachment`, { responseType: 'blob' })

export const createProjectMeetingToken = (sessionId, mode, supervisorId, invitationCode) => invitationCode
    ? data(api.post('/project-meetings/join', { invitationCode, mode }))
    : data(api.post('/project-meetings/token', { sessionId, mode, ...(supervisorId ? { supervisorId } : {}) }))
export const createMeetingInvitation = (sessionId, mode = 'VIDEO') => data(api.post('/project-meetings/invite', { sessionId, mode }))

export const getProjectMeetingStatus = () => data(api.get('/project-meetings/status'))

export const issueProjectCoSupervisionInvitation = (matricNumber, sessionId) => data(api.post('/project-co-supervision/invitations', { matricNumber, sessionId }))
export const getMyCoSupervisedStudents = (sessionId) => data(api.get('/project-co-supervision/mine', { params: { sessionId } }))
export const redeemProjectCoSupervisionInvitation = (code) => data(api.post('/project-co-supervision/redeem', { code }))
export const getMyCoSupervisors = () => data(api.get('/project-co-supervision/mine/student'))

export const muteProjectMeetingParticipant = (sessionId, supervisorId, identity, trackSid) => data(api.post('/project-meetings/mute', { sessionId, ...(supervisorId ? { supervisorId } : {}), identity, trackSid }))

export const getCoSupervisionGroup = (relationshipId) => data(api.get('/project-co-supervision/group', { params: { relationshipId } }))
export const sendCoSupervisionGroupMessage = (relationshipId, content, file) => {
 const body = new FormData(); body.append('relationshipId', relationshipId)
 if (content) body.append('content', content); if (file) body.append('file', file)
 return data(api.post('/project-co-supervision/group', body))
}
export const editCoSupervisionGroupMessage = (id, content) => data(api.put(`/project-co-supervision/group/messages/${id}`, { content }))
export const downloadCoSupervisionGroupAttachment = (id) => api.get(`/project-co-supervision/group/messages/${id}/attachment`, { responseType: 'blob' })

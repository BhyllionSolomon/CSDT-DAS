import {
    LayoutDashboard, GraduationCap, BookOpen, Users, UserCog, ClipboardCheck,
    FileSpreadsheet, Video, FlaskConical, Activity, Award, Bell,
} from 'lucide-react'

export const LAB_ROLES = ['LAB_OFFICER', 'TECHNICAL_STAFF']

const performance = { to: '/analytics/performance', label: 'Performance' }
const notices = { label: 'Notices', items: [{ to: '/notices', label: 'Notice Board' }] }

export const hodGroups = [
    notices,
    { label: 'Department', items: [
            { to: '/manage-programmes', label: 'Manage Programmes' },
            { to: '/programme-overview', label: 'Programme Overview' },
            { to: '/sessions', label: 'Academic Sessions' },
            { to: '/start-session', label: 'Start New Session' },
            { to: '/cohort-guide', label: 'Cohort Guide' },
            { to: '/timetable-admin', label: 'Timetable' },
            { to: '/students-per-session', label: 'Students Per Session' },
            { to: '/home-slides', label: 'Home Page Images' },
            { to: '/security-log', label: 'System Activity Log' },
            { to: '/system-check', label: 'System Check' },
        ] },
    { label: 'Reports', items: [
            { to: '/reports', label: 'Broadsheet & Lists' },
            { to: '/student-report', label: 'Student Result' },
        ] },
    { label: 'Analytics', items: [
            performance,
            { to: '/lecturer-performance', label: 'Lecturer Performance' },
            { to: '/feedback-admin', label: 'Lecturer Feedback' },
            { to: '/attendance', label: 'Attendance' },
            { to: '/continuous-assessment', label: 'Continuous Assessment' },
            { to: '/carryover-monitor', label: 'Carry-Over Monitor' },
        ] },
    { label: 'Students', items: [
            { to: '/students', label: 'All Students' },
            { to: '/adviser-monitoring', label: 'Carry-Over & Registration Challenges' },
            { to: '/lecturer-students', label: 'My Courses & Students' },
            { to: '/graduates', label: 'Graduates' },
            { to: '/bulk-upload-students', label: 'Bulk Upload Students' },
            { to: '/registration-approvals', label: 'Registration Approvals' },
            { to: '/register-courses', label: 'Register in Person' },
            { to: '/registration-status', label: 'Registration Status' },
            { to: '/activation-codes', label: 'Activation Codes' },
            { to: '/final-year-project-access-review', label: 'Final Year Project Registration Review' },
        ] },
    { label: 'Courses', items: [
            { to: '/curriculum', label: 'Curriculum by Level' },
            { to: '/courses', label: 'All Courses' },
            { to: '/create-course', label: 'Create Course' },
            { to: '/bulk-upload-courses', label: 'Bulk Upload Courses' },
            { to: '/course-catalogue-import', label: 'Course Catalogue Import' },
            { to: '/set-unit-requirements', label: 'Set Required Units' },
        ] },
    { label: 'Lecturers', items: [
            { to: '/course-allocations', label: 'Course Allocations' },
            { to: '/bulk-upload-allocation', label: 'Bulk Upload Allocation' },
            { to: '/users', label: 'Manage Lecturers' },
            { to: '/teaching', label: 'Teaching Activity' },
        ] },
    { label: 'Level Advisers', items: [
            { to: '/advisers', label: 'Manage Advisers' },
            { to: '/final-year-project-access-review', label: 'Final Year Project Registration Review' },
        ] },
    { label: 'COMMUNICATION', items: [
            { to: '/online-meeting', label: 'Online Communication' },
        ] },
    { label: 'Final-Year Projects', items: [
            { to: '/project-coordinator', label: 'Project Coordinator Dashboard / Messages' },
            { to: '/final-year-project-supervision', label: 'Supervision Hours & Performance' },
            { to: '/final-year-projects', label: 'Assign Supervisors' },
            { to: '/supervisor-export', label: 'Allocation to Word' },
            { to: '/project-cases', label: 'All Project Cases' },
            { to: '/project-alerts', label: 'Project Alerts' },
            { to: '/project-survey-admin', label: 'Integrity Form Results' },
        ] },
    { label: 'Results', items: [
            { to: '/enter-result', label: 'Enter Result' },
            { to: '/bulk-enter-results', label: 'Bulk Enter Results' },
            { to: '/upload-results-csv', label: 'Upload Results' },
        ] },
    { label: 'Exams', items: [
            { to: '/verification', label: 'Result Verification' },
            { to: '/examination-management', label: 'Exam Papers & Vetting' },
            { to: '/exam-operations', label: 'Timetable, Dispatch & Marking' },
        ] },
    { label: 'Laboratory', items: [
            { to: '/lab-staff', label: 'Manage Lab Staff' },
            { to: '/lab-manual-workflow', label: 'Manual Approval & Dispatch' },
            { to: '/lab-assets', label: 'Equipment & Assets' },
            { to: '/lab-manuals', label: 'Manual Sales & Stock' },
            { to: '/lab-finance', label: 'Manual Finance' },
        ] },
]

export const lecturerGroups = [
    notices,
    { label: 'Courses', items: [
            { to: '/', label: 'My Courses' },
            { to: '/claim-courses', label: 'Claim Course' },
            { to: '/course-catalogue-import', label: 'Course Catalogue (Read-only)' },
        ] },
    { label: 'COMMUNICATION', items: [
            { to: '/online-meeting', label: 'Online Communication' },
        ] },
    { label: 'Teaching', items: [
            { to: '/teaching', label: 'Materials & Online Classes' },
            { to: '/lab-manual-workflow', label: 'Upload Lab Manual' },
            { to: '/my-timetable', label: 'My Timetable Choices' },
            { to: '/timetable', label: 'Department Timetable' },
            { to: '/project-coordinator', label: 'Project Coordinator / Messages' },
            { to: '/final-year-project-supervision', label: 'Supervision Hours & Performance' },
            { to: '/project-cases', label: 'My Project Students' },
            { to: '/activation-codes', label: 'FYP Account Creation Codes' },
            { to: '/my-project-students', label: 'FYP Module Activation Codes' },
            { to: '/project-alerts', label: 'Project Alerts' },
            { to: '/supervisor-export', label: 'Project Allocation (Word)' },
            { to: '/my-feedback', label: 'My Feedback' },
            { to: '/lecturer-performance', label: 'My Performance' },
        ] },
    { label: 'Students', items: [
            { to: '/lecturer-students', label: 'My Courses & Students' },
            { to: '/registration-status', label: 'Student Registration & Full Activation' },
        ] },
    { label: 'Attendance', items: [
            { to: '/attendance', label: 'Take Attendance' },
        ] },
    { label: 'Continuous Assessment', items: [
            { to: '/continuous-assessment', label: 'Assignments, Submissions & C.A.' },
        ] },
    { label: 'Exam Scoresheet', items: [
            { to: '/exam-scoresheet', label: 'Enter Exam Scores' },
            { to: '/examination-management', label: 'Question Paper Submission' },
        ] },
    { label: 'Exams', items: [
            { to: '/exam-operations', label: 'Examination Operations' },
        ] },
]

export const adviserGroups = [
    notices,
    { label: 'Programme', items: [{ to: '/', label: 'My Programme' }] },
    { label: 'Reports', items: [
            { to: '/reports', label: 'Broadsheet & Lists' },
            { to: '/student-report', label: 'Student Result' },
        ] },
    { label: 'Analytics', items: [
            performance,
            { to: '/carryover-monitor', label: 'Carry-Over Monitor' },
        ] },
    { label: 'Students', items: [
            { to: '/adviser-monitoring', label: 'Student Academic Monitoring' },
            { to: '/final-year-project-access-review', label: 'Final Year Project Registration Review' },
            { to: '/register-courses', label: 'Register in Person' },
            { to: '/registration-status', label: 'Registration Status' },
            { to: '/lecturer-students', label: 'My Courses & Students' },
            { to: '/activation-codes', label: 'Activation Codes' },
        ] },
    { label: 'Results', items: [{ to: '/verification', label: 'Result Verification' }] },
    { label: 'Courses', items: [
            { to: '/my-courses', label: 'My Courses' },
            { to: '/claim-courses', label: 'Claim Course' },
            { to: '/course-catalogue-import', label: 'Course Catalogue (Read-only)' },
        ] },
    { label: 'Teaching', items: [
            { to: '/teaching', label: 'Materials & Online Classes' },
            { to: '/my-timetable', label: 'My Timetable Choices' },
            { to: '/timetable', label: 'Department Timetable' },
            { to: '/project-coordinator', label: 'Project Coordinator / Messages' },
            { to: '/final-year-project-supervision', label: 'Supervision Hours & Performance' },
            { to: '/project-cases', label: 'My Project Students' },
            { to: '/project-alerts', label: 'Project Alerts' },
            { to: '/supervisor-export', label: 'Project Allocation (Word)' },
            { to: '/my-feedback', label: 'My Feedback' },
            { to: '/lecturer-performance', label: 'My Performance' },
        ] },
    { label: 'Attendance', items: [
            { to: '/attendance', label: 'Take Attendance' },
        ] },
    { label: 'Continuous Assessment', items: [
            { to: '/continuous-assessment', label: 'Record C.A. Scores' },
        ] },
    { label: 'Exam Scoresheet', items: [
            { to: '/exam-scoresheet', label: 'Enter Exam Scores' },
        ] },
    { label: 'Exams', items: [
            { to: '/exam-operations', label: 'Examination Operations' },
        ] },
]

export const studentGroups = [
    notices,
    { label: 'COMMUNICATION', items: [
            { to: '/online-meeting', label: 'Online Communication' },
        ] },
    { label: 'Academics', items: [
            { to: '/register-courses', label: 'Course Registration' },
            { to: '/my-registration', label: 'Registration & Payment' },
            { to: '/student-activation', label: 'Application Activation' },
            { to: '/timetable', label: 'Teaching Timetable' },
            { to: '/my-exam-timetable', label: 'My Examination Timetable' },
            { to: '/my-carryovers', label: 'Carry-Over Courses' },
            { to: '/my-adviser', label: 'My Level Adviser' },
            { to: '/my-project-supervisor', label: 'My Project Supervisor' },
            { to: '/my-project', label: 'My Project' },
            { to: '/project-peer-messages', label: 'Project Peer Messages' },
            { to: '/final-year-project-registration', label: 'Final Year Project Registration' },
            { to: '/final-year-project-journal', label: 'Project Journal & Study Time' },
            { to: '/project-survey', label: 'Project Integrity Form' },
            { to: '/rate-lecturers', label: 'Rate My Lecturers' },
        ] },
    { label: 'Learning', items: [
            { to: '/my-learning', label: 'Learning & Get Lab Manual', gated: true },
        ] },
    { label: 'Attendance', items: [
            { to: '/my-attendance', label: 'My Attendance' },
        ] },
    { label: 'Continuous Assessment', items: [
            { to: '/my-ca', label: 'Assignments & My C.A. Scores' },
        ] },
    { label: 'My Results', items: [
            { to: '/my-progress', label: 'My Progress', gated: true },
            { to: '/upload-my-results', label: 'Upload & Analyse Results', gated: true },
        ] },
]

export const labGroups = [
    notices,
    { label: 'Laboratory', items: [
            { to: '/', label: 'Lab Home' },
            { to: '/lab-manual-workflow', label: 'Incoming Course Manuals' },
            { to: '/exam-operations', label: 'Assigned Exam Dispatch' },
            { to: '/lab-assets', label: 'Equipment & Assets' },
            { to: '/lab-manuals', label: 'Manual Sales & Stock' },
            { to: '/lab-finance', label: 'Manual Finance' },
        ] },
]

export const technicalGroups = [
    notices,
    { label: 'Laboratory', items: [
            { to: '/', label: 'Lab Home' },
            { to: '/lab-manual-workflow', label: 'Incoming Course Manuals' },
            { to: '/exam-operations', label: 'Assigned Exam Dispatch' },
            { to: '/lab-assets', label: 'Equipment & Assets' },
            { to: '/lab-manuals', label: 'Manual Sales & Stock' },
        ] },
]

export function getGroupsForRoles(roles = []) {
    const assigned = [...new Set((Array.isArray(roles) ? roles : [roles]).filter(Boolean))]
    const selected = assigned.flatMap((role) => {
        switch (role) {
        case 'HOD':
        case 'ADMIN': return hodGroups
        case 'STUDENT': return studentGroups
        case 'LECTURER':
        case 'ADJUNCT': return lecturerGroups
        case 'LEVEL_ADVISER': return adviserGroups
        case 'LAB_OFFICER': return labGroups
        case 'TECHNICAL_STAFF': return technicalGroups
        default: return []
        }
    })
    const merged = new Map()
    selected.flat().forEach((group) => {
        if (!merged.has(group.label)) merged.set(group.label, { label: group.label, items: [] })
        const target = merged.get(group.label)
        group.items.forEach((item) => { if (!target.items.some(existing => existing.to === item.to)) target.items.push(item) })
    })
    const groups = [...merged.values()]
    // Every authenticated role, including laboratory and technical staff, can access the shared meeting area.
    if (!groups.some(group => group.label === 'COMMUNICATION')) {
        groups.push({ label: 'COMMUNICATION', items: [{ to: '/online-meeting', label: 'Online Communication' }] })
    }
    return groups
}

export function getGroupsForRole(role) { return getGroupsForRoles([role]) }

export const GROUP_ICONS = {
    'Notices': Bell, 'Department': LayoutDashboard, 'Reports': FileSpreadsheet,
    'Analytics': Activity, 'Students': GraduationCap, 'Courses': BookOpen,
    'Lecturers': Users, 'Level Advisers': UserCog, 'Final-Year Projects': Award,
    'Results': ClipboardCheck, 'Exams': FileSpreadsheet, 'Teaching': Video,
    'Learning': Video, 'Attendance': ClipboardCheck, 'Continuous Assessment': ClipboardCheck,
    'Exam Scoresheet': FileSpreadsheet, 'Programme': BookOpen, 'Academics': GraduationCap,
    'My Results': FileSpreadsheet, 'Laboratory': FlaskConical, 'COMMUNICATION': Video,
}

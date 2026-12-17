import { useAuth } from '../context/AuthContext'
import TodayPanel from '../components/TodayPanel'
import NoticeStrip from '../components/NoticeStrip'
import Dashboard from './Dashboard'
import AdviserDashboard from './AdviserDashboard'
import LecturerDashboard from './LecturerDashboard'
import StudentDashboard from './StudentDashboard'
import LabDashboard from './LabDashboard'

function RoleDashboard() {
    const { user } = useAuth()

    const roles = user?.roles?.length ? user.roles : [user?.role]
    const has = (...values) => values.some(value => roles.includes(value))
    let page
    if (has('HOD', 'ADMIN')) page = <Dashboard />
    else if (has('LECTURER', 'ADJUNCT')) page = <LecturerDashboard />
    else if (has('LEVEL_ADVISER')) page = <AdviserDashboard />
    else if (has('STUDENT')) page = <StudentDashboard />
    else if (has('LAB_OFFICER', 'TECHNICAL_STAFF')) page = <LabDashboard />
    else page = <Dashboard />


    return (
        <>
            <TodayPanel />
            <NoticeStrip />
            {page}
        </>
    )
}

export default RoleDashboard
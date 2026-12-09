import { useAuth } from '../context/AuthContext'
import { CalendarDays, GraduationCap, ShieldCheck } from 'lucide-react'
import ProgrammeOverview from './ProgrammeOverview'
import PushNotificationSettings from '../components/PushNotificationSettings'

function AdviserDashboard() {
    const { user } = useAuth()

    return (
        <div className="space-y-6">
            <section className="csdt-role-welcome relative overflow-hidden rounded-3xl p-6 sm:p-8">
                <div className="relative z-10 max-w-2xl">
                    <div className="csdt-welcome-eyebrow mb-4 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold tracking-wide">
                        <ShieldCheck size={14} /> LEVEL ADVISER WORKSPACE
                    </div>
                    <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                        Welcome, {user.fullName}
                    </h1>
                    <p className="csdt-welcome-description mt-2 text-sm sm:text-base">
                        Monitor academic progress and student records for {user.programmeName}.
                    </p>
                    <div className="mt-6 flex flex-wrap gap-3">
                        <div className="csdt-welcome-chip inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm">
                            <GraduationCap size={17} />
                            <span>{user.programmeName}</span>
                        </div>
                        <div className="csdt-welcome-chip inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm">
                            <CalendarDays size={17} />
                            <span>2026/2027 Academic Session</span>
                        </div>
                    </div>
                </div>
            </section>
            <PushNotificationSettings />
            <ProgrammeOverview lockedProgrammeId={user.programmeId} />
        </div>
    )
}

export default AdviserDashboard

import { useAuth } from '../context/AuthContext'
import { CalendarDays, GraduationCap, ShieldCheck } from 'lucide-react'
import ProgrammeOverview from './ProgrammeOverview'
import PushNotificationSettings from '../components/PushNotificationSettings'

function AdviserDashboard() {
    const { user } = useAuth()

    return (
        <div className="space-y-6">
            <section className="relative overflow-hidden rounded-3xl accent-gradient p-6 text-white shadow-xl sm:p-8">
                <div className="pointer-events-none absolute -right-12 -top-16 h-56 w-56 rounded-full bg-white/10" />
                <div className="pointer-events-none absolute -bottom-24 right-28 h-64 w-64 rounded-full bg-cyan-300/10" />
                <div className="relative z-10 max-w-2xl">
                    <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-semibold tracking-wide text-white/90">
                        <ShieldCheck size={14} /> LEVEL ADVISER WORKSPACE
                    </div>
                    <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                        Welcome, {user.fullName}
                    </h1>
                    <p className="mt-2 text-sm text-white/85 sm:text-base">
                        Monitor academic progress and student records for {user.programmeName}.
                    </p>
                    <div className="mt-6 flex flex-wrap gap-3">
                        <div className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-sm">
                            <GraduationCap size={17} />
                            <span>{user.programmeName}</span>
                        </div>
                        <div className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-sm">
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

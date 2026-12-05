import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { BookOpen, CheckCircle2, GraduationCap, Plus, SearchCheck, Users, XCircle } from 'lucide-react'
import { getAllStudents } from '../services/studentService'
import { calculateFullHistory } from '../services/resultService'
import api from '../services/api'

async function getAllProgrammes() {
    const response = await api.get('/programmes')
    return response.data
}

const LEVELS = ['100', '200', '300', '400']
const PROGRAMME_STYLES = [
    'from-blue-600 to-indigo-600',
    'from-violet-600 to-fuchsia-600',
    'from-emerald-600 to-teal-600',
    'from-orange-500 to-rose-600',
    'from-cyan-600 to-sky-600',
    'from-amber-500 to-orange-600',
]

function ProgrammeOverview({ lockedProgrammeId }) {
    const [programmes, setProgrammes] = useState([])
    const [students, setStudents] = useState([])
    const [programmeId, setProgrammeId] = useState(lockedProgrammeId ? String(lockedProgrammeId) : '')
    const [level, setLevel] = useState('100')
    const [standing, setStanding] = useState(null)
    const [checking, setChecking] = useState(false)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState(null)

    useEffect(() => {
        Promise.all([getAllProgrammes(), getAllStudents()])
            .then(([p, s]) => {
                setProgrammes(p)
                setStudents(s)
                if (lockedProgrammeId) setProgrammeId(String(lockedProgrammeId))
            })
            .catch((err) => setError(err.message || 'Unable to load programme information.'))
            .finally(() => setLoading(false))
    }, [lockedProgrammeId])

    const visibleProgrammes = useMemo(
        () => lockedProgrammeId
            ? programmes.filter((p) => String(p.id) === String(lockedProgrammeId))
            : programmes,
        [programmes, lockedProgrammeId]
    )

    const filteredStudents = students.filter(
        (s) => String(s.programmeId) === String(programmeId) && String(s.levelCode).replace(/\\D/g, '') === level
    )

    async function handleCheckStanding() {
        setError(null)
        setChecking(true)
        setStanding(null)
        const goodStanding = []
        const notGoodStanding = []
        const noResults = []

        try {
            for (const student of filteredStudents) {
                try {
                    const history = await calculateFullHistory(student.id)
                    const last = history[history.length - 1]
                    if (last?.remark?.startsWith('GS')) {
                        goodStanding.push({ student, remark: last.remark, cgpa: last.currentCumulative?.cgpa })
                    } else if (last) {
                        notGoodStanding.push({ student, remark: last.remark, cgpa: last.currentCumulative?.cgpa })
                    } else {
                        noResults.push(student)
                    }
                } catch {
                    noResults.push(student)
                }
            }
            setStanding({ goodStanding, notGoodStanding, noResults })
        } finally {
            setChecking(false)
        }
    }

    if (loading) {
        return <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 shadow-sm">Loading programme overview…</div>
    }

    return (
        <section className="space-y-5">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <div className="mb-2 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-indigo-600">
                        <span className="h-2 w-2 rounded-full bg-indigo-500" /> Academic monitoring
                    </div>
                    <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">Programme Overview</h2>
                    <p className="mt-1 max-w-2xl text-sm text-slate-500">
                        Monitor student numbers and academic standing by programme and level.
                    </p>
                </div>
                <div className="inline-flex w-fit items-center gap-2 rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-600">
                    <Users size={15} /> {students.length} students loaded
                </div>
            </div>

            {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                    {error}
                </div>
            )}

            {!lockedProgrammeId && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {visibleProgrammes.map((p, index) => {
                        const selected = String(programmeId) === String(p.id)
                        const palette = PROGRAMME_STYLES[index % PROGRAMME_STYLES.length]
                        const count = students.filter((s) => String(s.programmeId) === String(p.id)).length
                        return (
                            <button
                                key={p.id}
                                type="button"
                                onClick={() => { setProgrammeId(String(p.id)); setStanding(null) }}
                                className={`group relative overflow-hidden rounded-2xl border p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:ring-offset-2 ${
                                    selected ? 'border-indigo-500 bg-indigo-50 ring-2 ring-indigo-100' : 'border-slate-200 bg-white hover:border-slate-300'
                                }`}
                            >
                                <div className={`mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br ${palette} text-white shadow-md`}>
                                    <BookOpen size={20} />
                                </div>
                                <div className="flex items-end justify-between gap-2">
                                    <div>
                                        <p className="font-bold text-slate-800">{p.name}</p>
                                        <p className="mt-1 text-xs text-slate-500">{count} registered student{count === 1 ? '' : 's'}</p>
                                    </div>
                                    <span className={`rounded-full px-3 py-1 text-xs font-bold ${selected ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                                        {selected ? 'Selected' : 'View'}
                                    </span>
                                </div>
                            </button>
                        )
                    })}
                </div>
            )}

            {programmeId && (
                <>
                    {lockedProgrammeId && (
                        <div className="inline-flex items-center gap-2 rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-3 text-sm font-semibold text-indigo-800">
                            <GraduationCap size={18} /> {visibleProgrammes[0]?.name || 'Assigned programme'}
                        </div>
                    )}
                    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                        <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                                <h3 className="font-bold text-slate-900">Select student level</h3>
                                <p className="text-xs text-slate-500">Choose a level to view its student population.</p>
                            </div>
                            <span className="text-sm font-semibold text-slate-600">{filteredStudents.length} students in view</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                            {LEVELS.map((l, index) => {
                                const count = students.filter((s) =>
                                    String(s.programmeId) === String(programmeId) &&
                                    String(s.levelCode).replace(/\\D/g, '') === l
                                ).length
                                const active = level === l
                                const colors = [
                                    'from-blue-600 to-cyan-500',
                                    'from-violet-600 to-purple-500',
                                    'from-emerald-600 to-teal-500',
                                    'from-orange-500 to-rose-500',
                                ]
                                return (
                                    <button
                                        key={l}
                                        type="button"
                                        onClick={() => { setLevel(l); setStanding(null) }}
                                        className={`rounded-xl border p-3 text-left transition sm:p-4 ${
                                            active ? 'border-transparent bg-gradient-to-br text-white shadow-lg ' + colors[index] : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-white hover:shadow-sm'
                                        }`}
                                    >
                                        <span className={`block text-xs font-semibold ${active ? 'text-white/80' : 'text-slate-500'}`}>{l} Level</span>
                                        <span className="mt-1 block text-2xl font-extrabold tabular-nums">{count}</span>
                                        <span className={`mt-1 block text-[11px] ${active ? 'text-white/80' : 'text-slate-500'}`}>students</span>
                                    </button>
                                )
                            })}
                        </div>
                    </div>

                    <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
                        <div>
                            <p className="font-bold text-slate-800">{visibleProgrammes.find((p) => String(p.id) === String(programmeId))?.name || 'Programme'} · {level} Level</p>
                            <p className="text-sm text-slate-500">{filteredStudents.length} student(s) available for monitoring</p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {level === '400' && (
                                <Link
                                    to={`/students?programmeId=${encodeURIComponent(programmeId)}&levelCode=400`}
                                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700"
                                >
                                    <Plus size={16} /> Add 400 Level Student
                                </Link>
                            )}
                            <button
                                type="button"
                                onClick={handleCheckStanding}
                                disabled={checking || filteredStudents.length === 0}
                                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                <SearchCheck size={17} /> {checking ? 'Checking…' : 'Check Academic Standing'}
                            </button>
                        </div>
                    </div>

                    {standing && (
                        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                            <StandingCard title="Good Standing" count={standing.goodStanding.length} tone="emerald" icon={CheckCircle2}>
                                {standing.goodStanding.map(({ student, cgpa }) => (
                                    <StudentResult key={student.id} student={student} detail={`CGPA ${cgpa ?? 'N/A'}`} />
                                ))}
                            </StandingCard>
                            <StandingCard title="Not in Good Standing" count={standing.notGoodStanding.length} tone="rose" icon={XCircle}>
                                {standing.notGoodStanding.map(({ student, remark, cgpa }) => (
                                    <StudentResult key={student.id} student={student} detail={`CGPA ${cgpa ?? 'N/A'} · ${remark}`} />
                                ))}
                            </StandingCard>
                            <StandingCard title="No Results Yet" count={standing.noResults.length} tone="amber" icon={BookOpen}>
                                {standing.noResults.map((student) => <StudentResult key={student.id} student={student} />)}
                            </StandingCard>
                        </div>
                    )}
                </>
            )}
        </section>
    )
}

function StandingCard({ title, count, tone, icon: Icon, children }) {
    const tones = {
        emerald: 'border-emerald-200 bg-emerald-50 text-emerald-800',
        rose: 'border-rose-200 bg-rose-50 text-rose-800',
        amber: 'border-amber-200 bg-amber-50 text-amber-800',
    }
    return (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className={`flex items-center justify-between border-b px-4 py-3 ${tones[tone]}`}>
                <div className="flex items-center gap-2 text-sm font-bold"><Icon size={17} /> {title}</div>
                <span className="rounded-full bg-white/70 px-2.5 py-1 text-xs font-extrabold tabular-nums">{count}</span>
            </div>
            <ul className="divide-y divide-slate-100">
                {children}
                {count === 0 && <li className="px-4 py-5 text-center text-sm text-slate-400">No students in this category.</li>}
            </ul>
        </div>
    )
}

function StudentResult({ student, detail }) {
    return (
        <li className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
            <Link to={`/students/${student.id}/results`} className="font-semibold text-indigo-700 hover:underline">
                {student.matricNumber}
            </Link>
            {detail && <span className="text-xs text-slate-500">{detail}</span>}
        </li>
    )
}

export default ProgrammeOverview

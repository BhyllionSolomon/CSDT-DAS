import { useEffect, useMemo, useState } from 'react'
import { Download, KeyRound, Printer } from 'lucide-react'
import api from '../services/api'
import { useAuth } from '../context/AuthContext'
import { getActivationStatus, issueActivationCodes } from '../services/activationService'

const msg = (err) => err.response?.data?.message || err.message || 'Unable to complete the request.'
const field = 'border theme-border rounded-lg px-3 py-2 text-sm'
const hasRole = (user, ...roles) => (user?.roles?.length ? user.roles : [user?.role]).some(role => roles.includes(role))
const lecturerRole = user => hasRole(user, 'LECTURER', 'ADJUNCT', 'LEVEL_ADVISER')

function ActivationCodes() {
    const { user } = useAuth()
    const [mode, setMode] = useState('course')
    const [allocations, setAllocations] = useState([])
    const [selectedKey, setSelectedKey] = useState('')
    const [cohort, setCohort] = useState([])
    const [programmes, setProgrammes] = useState([])
    const [levels, setLevels] = useState([])
    const [programmeId, setProgrammeId] = useState('')
    const [levelId, setLevelId] = useState('')
    const [assignedGroups, setAssignedGroups] = useState([])
    const [status, setStatus] = useState(null)
    const [result, setResult] = useState(null)
    const [busy, setBusy] = useState(false)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState(null)

    const selected = useMemo(() => allocations.find(a => allocationKey(a) === selectedKey), [allocations, selectedKey])
    const useCourseCodes = mode === 'course'
    const useSupervisorCodes = mode === 'supervisor'
    const useAdviserCodes = mode === 'adviser'

    function allocationKey(a) {
        return [a.courseId, a.academicSessionId, a.semester].join(':')
    }

    useEffect(() => {
        let active = true
        async function load() {
            setLoading(true)
            setError(null)
            try {
                if (lecturerRole(user)) {
                    const { data } = await api.get(`/allocations/lecturer/${user.id}`)
                    if (!active) return
                    const rows = Array.isArray(data) ? data : []
                    setAllocations(rows)
                    if (rows.length) setSelectedKey(allocationKey(rows[0]))
                }
                if (hasRole(user, 'LEVEL_ADVISER', 'HOD', 'ADMIN')) {
                    const [p, l] = await Promise.all([api.get('/programmes'), api.get('/levels')])
                    if (!active) return
                    setProgrammes(p.data || [])
                    setLevels(l.data || [])
                }
                if (hasRole(user, 'LEVEL_ADVISER')) {
                    const { data } = await api.get('/advisers/my-assignments')
                    if (!active) return
                    const groups = Array.isArray(data) ? data : []
                    setAssignedGroups(groups)
                    if (groups.length === 1) {
                        setProgrammeId(String(groups[0].programmeId))
                        setLevelId(String(groups[0].levelId))
                    }
                }
            } catch (e) {
                if (active) setError(msg(e))
            } finally {
                if (active) setLoading(false)
            }
        }
        if (user?.id) load()
        else setLoading(false)
        return () => { active = false }
    }, [user?.id, user?.role, user?.roles?.join(',')])

    useEffect(() => {
        let active = true
        setStatus(null)
        setResult(null)
        setCohort([])
        setError(null)
        async function loadStatus() {
            try {
                if (useCourseCodes && selected) {
                    const params = { courseId: selected.courseId, sessionId: selected.academicSessionId, semester: selected.semester }
                    const [s, sheet] = await Promise.all([
                        api.get('/activation-codes/course/status', { params }),
                        api.get('/ca/sheet', { params: { courseId: selected.courseId, sessionId: selected.academicSessionId, semester: selected.semester } }),
                    ])
                    if (active) {
                        setStatus(s.data)
                        setCohort(sheet.data?.students || [])
                    }
                } else if (useSupervisorCodes) {
                    const { data } = await api.get('/activation-codes/mine/status')
                    if (active) setStatus(data)
                } else if (programmeId && levelId) {
                    const data = await getActivationStatus(programmeId, levelId)
                    if (active) setStatus(data)
                }
            } catch (e) {
                if (active) setError(msg(e))
            }
        }
        loadStatus()
        return () => { active = false }
    }, [mode, selectedKey, programmeId, levelId])

    async function issue(regenerate) {
        const question = regenerate
            ? 'Replace every unused activation code in this selection? Any old code handed out will stop working.'
            : 'Generate full CSDT-DAS activation codes for students in this selection who do not already have one?'
        if (!window.confirm(question)) return
        setBusy(true)
        setError(null)
        try {
            if (useCourseCodes) {
                const { data } = await api.post('/activation-codes/course/issue', {
                    courseId: selected.courseId,
                    sessionId: selected.academicSessionId,
                    semester: selected.semester,
                    regenerate,
                })
                setResult(data)
                const params = { courseId: selected.courseId, sessionId: selected.academicSessionId, semester: selected.semester }
                const { data: refreshed } = await api.get('/activation-codes/course/status', { params })
                setStatus(refreshed)
            } else if (useSupervisorCodes) {
                const { data } = await api.post('/activation-codes/mine/issue', null, { params: { regenerate } })
                setResult(data)
                const refreshed = await api.get('/activation-codes/mine/status')
                setStatus(refreshed.data)
            } else {
                setResult(await issueActivationCodes(Number(programmeId), Number(levelId), regenerate))
                setStatus(await getActivationStatus(programmeId, levelId))
            }
        } catch (e) {
            setError(msg(e))
        } finally {
            setBusy(false)
        }
    }

    function download() {
        const rows = [['Matric number', 'Full name', 'Full activation code'], ...(result?.codes || []).map(c => [c.matricNumber, c.fullName, c.code])]
        const csv = rows.map(row => row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(',')).join('\n')
        const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
        const a = document.createElement('a')
        a.href = url
        a.download = 'csdt-das-full-activation-codes.csv'
        a.click()
        URL.revokeObjectURL(url)
    }

    const programme = programmes.find(p => String(p.id) === programmeId)
    const level = levels.find(l => String(l.id) === levelId)

    if (loading) return <p className="theme-text-muted">Loading activation options…</p>

    return (
        <div className="max-w-5xl space-y-5">
            <div>
                <h2 className="text-2xl font-bold mb-2 flex items-center gap-2"><KeyRound size={22} /> Full CSDT-DAS Activation Codes</h2>
                <p className="theme-text-muted text-sm">
                    Issue full application activation codes to active students in a course you teach. This is separate from FYP project-supervisor codes.
                </p>
            </div>

            {error && <div className="px-4 py-3 rounded-lg bg-red-50 text-red-700 text-sm">{error}</div>}

            {(hasRole(user, 'LEVEL_ADVISER') && lecturerRole(user)) && (
                <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => { setMode('course'); setResult(null) }}
                        className={`rounded-lg px-4 py-2 text-sm font-medium ${mode === 'course' ? 'accent-gradient text-white' : 'border theme-border'}`}>
                        As Course Lecturer
                    </button>
                    <button type="button" onClick={() => { setMode('adviser'); setResult(null) }}
                        className={`rounded-lg px-4 py-2 text-sm font-medium ${mode === 'adviser' ? 'accent-gradient text-white' : 'border theme-border'}`}>
                        As Level Adviser
                    </button>
                    <button type="button" onClick={() => { setMode('supervisor'); setResult(null) }}
                        className={`rounded-lg px-4 py-2 text-sm font-medium ${mode === 'supervisor' ? 'accent-gradient text-white' : 'border theme-border'}`}>
                        FYP Supervisor Codes
                    </button>
                </div>
            )}

            {useCourseCodes && (
                <section className="card p-4 space-y-3">
                    <div>
                        <label className="block text-sm font-semibold mb-1">Your allocated course</label>
                        <select value={selectedKey} onChange={e => setSelectedKey(e.target.value)} className={field + ' w-full'} disabled={!allocations.length}>
                            <option value="">Choose a course…</option>
                            {allocations.map(a => (
                                <option key={allocationKey(a)} value={allocationKey(a)}>
                                    {a.courseCode} · {a.courseTitle} · {a.academicSessionName} · {a.semester}
                                </option>
                            ))}
                        </select>
                    </div>
                    {!allocations.length && <p className="text-sm text-amber-700">No courses are allocated to your lecturer account. Ask the H.O.D to confirm your course allocation.</p>}
                    {selected && <p className="text-xs theme-text-muted">Student eligibility is taken from the active programme and level cohort for this course, including students who have not completed course registration.</p>}
                </section>
            )}

            {useAdviserCodes && (
                <section className="card p-4">
                    <label className="block text-sm font-semibold mb-1">Your assigned group</label>
                    <select value={programmeId && levelId ? `${programmeId}:${levelId}` : ''} onChange={e => {
                        const [p, l] = e.target.value.split(':')
                        setProgrammeId(p || '')
                        setLevelId(l || '')
                    }} className={field}>
                        <option value="">Choose your assigned group…</option>
                        {assignedGroups.map(g => <option key={`${g.programmeId}:${g.levelId}`} value={`${g.programmeId}:${g.levelId}`}>{g.programmeName} · {g.levelName}</option>)}
                    </select>
                    {!assignedGroups.length && <p className="text-sm text-amber-700 mt-2">No adviser group is assigned to your account.</p>}
                </section>
            )}

            {useSupervisorCodes && (
                <section className="card p-4 text-sm">
                    <p className="font-semibold">Your allocated project students</p>
                    <p className="theme-text-muted">This legacy option issues account-creation codes only to students assigned to you as project supervisor.</p>
                </section>
            )}

            {status && (
                <>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        {[
                            ['Students', status.students],
                            ['Already have an account', status.withAccount],
                            ['Have an unused code', status.withUnusedCode],
                            ['Need a code', status.withoutCode],
                        ].map(([label, count]) => <div key={label} className="card p-4"><p className="text-2xl font-bold">{count}</p><p className="text-xs theme-text-muted">{label}</p></div>)}
                    </div>
                    {useCourseCodes && cohort.length > 0 && (
                        <div className="card overflow-hidden">
                            <div className="px-4 py-3 font-semibold">Course cohort · {cohort.length} students</div>
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm text-left">
                                    <thead className="theme-text-muted text-xs uppercase" style={{ backgroundColor: 'var(--surface-soft)' }}>
                                        <tr><th className="px-4 py-2">Matric number</th><th className="px-4 py-2">Student name</th><th className="px-4 py-2">Account status</th></tr>
                                    </thead>
                                    <tbody className="divide-y theme-border">
                                        {cohort.map(s => <tr key={s.studentId}><td className="px-4 py-2">{s.matricNumber}</td><td className="px-4 py-2">{s.fullName}</td><td className="px-4 py-2">{s.userId ? 'Account linked' : 'Activation required or code already issued'}</td></tr>)}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                    <div className="flex gap-3 flex-wrap">
                        <button onClick={() => issue(false)} disabled={busy || !status.withoutCode || (useCourseCodes && !selected)} className="accent-gradient text-white rounded-lg px-5 py-2 text-sm font-medium disabled:opacity-50">
                            {busy ? 'Working…' : `Generate codes for ${status.withoutCode} student(s)`}
                        </button>
                        <button onClick={() => issue(true)} disabled={busy || !status.withUnusedCode || (useCourseCodes && !selected)} className="border theme-border rounded-lg px-5 py-2 text-sm font-medium disabled:opacity-50">
                            Replace unused codes
                        </button>
                    </div>
                </>
            )}

            {result && (
                <div className="card overflow-hidden">
                    <div className="theme-sidebar text-white px-4 py-3 flex justify-between items-center gap-3 flex-wrap text-sm">
                        <span className="font-semibold">{useCourseCodes ? `${selected?.courseCode} · ${selected?.courseTitle}` : useSupervisorCodes ? 'Project supervisor allocation' : `${programme?.name} · ${level?.name}`} · {result.issued} new code(s)</span>
                        <span className="flex gap-2">
                            <button onClick={() => window.print()} className="flex items-center gap-1 bg-white/20 rounded-lg px-3 py-1"><Printer size={13} /> Print</button>
                            <button onClick={download} className="flex items-center gap-1 bg-white/20 rounded-lg px-3 py-1"><Download size={13} /> Download</button>
                        </span>
                    </div>
                    <p className="px-4 py-2 text-xs bg-amber-50 text-amber-800">Codes are displayed only once. Print or download them now and share each code privately with its student.</p>
                    {result.issued === 0 ? <p className="p-6 text-sm theme-text-muted">No new codes were needed.</p> : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm text-left">
                                <thead className="theme-text-muted uppercase text-xs" style={{ backgroundColor: 'var(--surface-soft)' }}>
                                    <tr><th className="px-4 py-2">Matric number</th><th className="px-4 py-2">Name</th><th className="px-4 py-2">Full activation code</th></tr>
                                </thead>
                                <tbody className="divide-y theme-border">
                                    {result.codes.map(c => <tr key={c.matricNumber}><td className="px-4 py-2">{c.matricNumber}</td><td className="px-4 py-2">{c.fullName}</td><td className="px-4 py-2 font-mono font-bold tracking-wider">{c.code}</td></tr>)}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            )}
        </div>
    )
}

export default ActivationCodes

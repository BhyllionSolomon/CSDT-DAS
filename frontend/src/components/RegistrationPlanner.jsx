import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getOptions } from '../services/registrationRulesService'
import { registerMultiple, createCourseForStudent } from '../services/registrationService'

const msg = (err) => err.response?.data?.message || err.message
const sum = (list) => list.reduce((t, c) => t + (c.unit || 0), 0)

function Section({ title, bar, children }) {
    return (
        <div className="card overflow-hidden mb-6">
            <div className={`${bar} text-white px-4 py-2 text-sm font-semibold`}>{title}</div>
            {children}
        </div>
    )
}

function Row({ c, checked, disabled, onChange, tag }) {
    return (
        <li className="px-4 py-2">
            <label className="flex items-center gap-3 text-sm">
                <input type="checkbox" checked={checked} disabled={disabled || c.active === false} onChange={onChange} />
                <span className="font-medium w-24">{c.code}</span>
                <span className="flex-1">{c.title}</span>
                <span className="theme-text-muted">{c.unit} unit(s) · {c.status || 'C'} · {c.level}</span>
                {tag && <span className="text-xs text-green-700 font-medium">{tag}</span>}
                {c.active === false && <span className="text-xs text-amber-700 font-medium">Inactive — not selectable</span>}
            </label>
        </li>
    )
}

function RegistrationPlanner({ studentId, sessionId, semester, staff, onRegistered }) {
    const [opt, setOpt] = useState(null)
    const [picked, setPicked] = useState({})
    const [back, setBack] = useState({})
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState(null)
    const [notice, setNotice] = useState(null)
    const [showAddCourse, setShowAddCourse] = useState(false)
    const [newCourse, setNewCourse] = useState({ code: '', title: '', unit: '2' })

    async function load() {
        setOpt(await getOptions(studentId, sessionId, semester))
    }

    useEffect(() => {
        setOpt(null); setPicked({}); setBack({}); setNotice(null); setError(null)
        if (studentId && sessionId) load().catch((e) => setError(msg(e)))
    }, [studentId, sessionId, semester])

    if (error && !opt) return <div className="px-4 py-3 rounded-lg bg-red-50 text-red-700 text-sm">{error}</div>
    if (!opt) return <p className="theme-text-muted">Loading…</p>

    const done = new Set(opt.registeredIds)
    const chosen = (list, state) => list.filter((c) => state[c.id] || done.has(c.id))

    const baseList = [...opt.carryOvers, ...chosen(opt.offered, picked)]
    const backList = chosen(opt.backlog, back)
    const base = sum(baseList)
    const extra = sum(backList)
    const ids = [...baseList, ...backList].map((c) => c.id)

    const canRegister = !opt.notice && ids.length > 0 && (opt.invoiceActivated
        || (opt.requiredUnits > 0 && base === opt.requiredUnits && extra <= opt.approvedExtra))

    async function addCourse(e) {
        e.preventDefault()
        setError(null); setNotice(null); setBusy(true)
        try {
            const created = await createCourseForStudent(studentId, {
                code: newCourse.code.trim().toUpperCase(),
                title: newCourse.title.trim(),
                creditUnit: Number(newCourse.unit),
                semester,
            })
            setNewCourse({ code: '', title: '', unit: '2' })
            setShowAddCourse(false)
            await load()
            setPicked((current) => ({ ...current, [created.id]: true }))
            setNotice(`${created.code} has been added to this student's programme and selected for registration.`)
        } catch (err) { setError(msg(err)) } finally { setBusy(false) }
    }

    async function register() {
        setError(null); setNotice(null); setBusy(true)
        try {
            await registerMultiple(studentId, Number(sessionId), semester, ids)
            setNotice('The courses are registered.')
            setPicked({}); setBack({})
            await load()
            if (onRegistered) onRegistered()
        } catch (err) { setError(msg(err)) } finally { setBusy(false) }
    }

    return (
        <div>
            {opt.invoiceActivated && (
                <div className="mb-4 px-4 py-3 rounded-lg bg-green-50 text-green-800 text-sm">
                    Invoice verified by the Level Adviser. Temporary registration mode is active: course-count, unit-total and carry-over checks are relaxed for this session. Course choices will be reviewed later.
                </div>
            )}
            {opt.notice && <div className="mb-4 px-4 py-3 rounded-lg bg-amber-50 text-amber-700 text-sm">{opt.notice}</div>}
            {error && <div className="mb-4 px-4 py-3 rounded-lg bg-red-50 text-red-700 text-sm">{error}</div>}
            {notice && <div className="mb-4 px-4 py-3 rounded-lg bg-green-50 text-green-700 text-sm">{notice}</div>}

            {opt.carryOvers.length > 0 && (
                <Section title={`Carry-over courses: failed earlier, so compulsory (${opt.carryOvers.length})`} bar="bg-amber-500">
                    <ul className="divide-y theme-border">
                        {opt.carryOvers.map((c) => <Row key={c.id} c={c} checked disabled onChange={() => {}} tag={done.has(c.id) ? 'Registered' : ''} />)}
                    </ul>
                </Section>
            )}

            <Section title={`${opt.level} compulsory and required courses`} bar="theme-sidebar">
                {opt.offered.filter(c => (c.status || 'C').toUpperCase() !== 'E').length === 0 ? (
                    <p className="p-4 text-sm theme-text-muted">No compulsory or required courses are mapped to this level and semester.</p>
                ) : (
                    <ul className="divide-y theme-border">
                        {opt.offered.filter(c => (c.status || 'C').toUpperCase() !== 'E').map((c) => (
                            <Row key={c.id} c={c} checked={done.has(c.id) || !!picked[c.id]} disabled={done.has(c.id) || c.active === false}
                                 onChange={(e) => setPicked({ ...picked, [c.id]: e.target.checked })} tag={done.has(c.id) ? 'Registered' : ''} />
                        ))}
                    </ul>
                )}
            </Section>
            <Section title={`Optional electives (${opt.offered.filter(c => (c.status || '').toUpperCase() === 'E').length})`} bar="bg-indigo-600">
                <p className="px-4 py-2 text-xs theme-text-muted">Select electives only if you want to take additional courses. Your selected credit units update below; the current maximum is required units plus 3.</p>
                {opt.offered.filter(c => (c.status || '').toUpperCase() === 'E').length === 0 ? (
                    <p className="p-4 text-sm theme-text-muted">No electives are currently mapped to this programme, level and semester.</p>
                ) : (
                    <ul className="divide-y theme-border">
                        {opt.offered.filter(c => (c.status || '').toUpperCase() === 'E').map((c) => (
                            <Row key={c.id} c={c} checked={done.has(c.id) || !!picked[c.id]} disabled={done.has(c.id) || c.active === false}
                                 onChange={(e) => setPicked({ ...picked, [c.id]: e.target.checked })} tag={done.has(c.id) ? 'Registered' : 'Elective'} />
                        ))}
                    </ul>
                )}
            </Section>

            {staff && (
                <div className="card p-4 mb-6">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                        <div>
                            <p className="font-semibold text-sm">Missing course?</p>
                            <p className="text-xs theme-text-muted">Add a course to this student's programme without leaving this page.</p>
                        </div>
                        <button type="button" onClick={() => setShowAddCourse((v) => !v)}
                                className="border theme-border rounded-lg px-3 py-2 text-sm font-medium">
                            {showAddCourse ? 'Cancel' : '+ Add New Course'}
                        </button>
                    </div>
                    {showAddCourse && (
                        <form onSubmit={addCourse} className="mt-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
                            <input required placeholder="Course code" value={newCourse.code}
                                   onChange={(e) => setNewCourse({ ...newCourse, code: e.target.value })}
                                   className="border theme-border rounded-lg px-3 py-2 text-sm" />
                            <input required placeholder="Course title" value={newCourse.title}
                                   onChange={(e) => setNewCourse({ ...newCourse, title: e.target.value })}
                                   className="border theme-border rounded-lg px-3 py-2 text-sm sm:col-span-2" />
                            <input required type="number" min="1" max="12" placeholder="Units" value={newCourse.unit}
                                   onChange={(e) => setNewCourse({ ...newCourse, unit: e.target.value })}
                                   className="border theme-border rounded-lg px-3 py-2 text-sm" />
                            <button type="submit" disabled={busy}
                                    className="sm:col-span-4 accent-gradient text-white rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50">
                                {busy ? 'Adding…' : 'Add course to programme'}
                            </button>
                        </form>
                    )}
                </div>
            )}

            {opt.directEntry && opt.backlog.length > 0 && (
                <Section title={`Lower-level courses still to clear (${opt.backlog.length})`} bar="bg-indigo-600">
                    {opt.approvedExtra > 0 ? (
                        <>
                            <p className="px-4 py-2 text-xs theme-text-muted">
                                {opt.approvedExtra} extra unit(s) are approved for this semester. You have chosen {extra}.
                            </p>
                            <ul className="divide-y theme-border">
                                {opt.backlog.map((c) => (
                                    <Row key={c.id} c={c} checked={done.has(c.id) || !!back[c.id]} disabled={done.has(c.id)}
                                         onChange={(e) => setBack({ ...back, [c.id]: e.target.checked })} tag={done.has(c.id) ? 'Registered' : ''} />
                                ))}
                            </ul>
                        </>
                    ) : (
                        <>
                            <p className="px-4 py-3 text-sm theme-text-muted">
                                You entered at {opt.entryLevel} level, so these lower-level courses are still open to you. To add them you need extra units approved by your Level Adviser.{' '}
                                {staff
                                    ? 'Grant them on the Direct Entry & Extra Units tab.'
                                    : <Link to="/my-adviser" className="font-medium" style={{ color: 'var(--accent)' }}>See who your Level Adviser is</Link>}
                            </p>
                            <ul className="divide-y theme-border opacity-60">
                                {opt.backlog.map((c) => <Row key={c.id} c={c} checked={false} disabled onChange={() => {}} />)}
                            </ul>
                        </>
                    )}
                </Section>
            )}

            <div className="card p-4 mb-4">
                <p className="font-semibold text-sm mb-3">Semester registration summary</p>
                <div className="grid grid-cols-2 gap-3">
                    <div>
                        <p className="text-2xl font-bold tabular-nums">{ids.length}</p>
                        <p className="text-xs theme-text-muted">Total courses selected</p>
                    </div>
                    <div>
                        <p className="text-2xl font-bold tabular-nums">{base + extra}</p>
                        <p className="text-xs theme-text-muted">Total credit units selected</p>
                    </div>
                </div>
            </div>

            <div className="flex items-center gap-4 flex-wrap">
                <button onClick={register} disabled={busy || !canRegister}
                        className="accent-gradient text-white rounded-lg px-5 py-2 text-sm font-medium btn-press disabled:opacity-50">
                    {busy ? 'Please wait…' : 'Register courses'}
                </button>
                <p className="text-sm theme-text-muted">
                    {opt.invoiceActivated
                        ? `${ids.length} course(s) selected. Unit and course-count limits are temporarily relaxed.`
                        : `Selected current-level courses: ${base} unit(s) · Required minimum: ${opt.requiredUnits || 'not set yet'} · Maximum with electives: ${(opt.requiredUnits || 0) + 3}${opt.approvedExtra > 0 ? ` · Extra: ${extra} of ${opt.approvedExtra}` : ''}`}
                </p>
            </div>
        </div>
    )
}

export default RegistrationPlanner
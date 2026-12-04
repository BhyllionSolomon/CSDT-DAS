import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { getMyStudents } from '../services/projectService'
import api from '../services/api'
import ProjectStudentChat from '../components/ProjectStudentChat'
import ProjectGroupChat from '../components/ProjectGroupChat'

const msg = (err) => err.response?.data?.message || err.message

function MyProjectStudents() {
    const [searchParams] = useSearchParams()
    const [chatTarget, setChatTarget] = useState(null)
    const [showGroup, setShowGroup] = useState(false)
    const [rows, setRows] = useState([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState(null)
    const [fypCodes, setFypCodes] = useState([])
    const [fypCodeSummary, setFypCodeSummary] = useState(null)
    const [issuingCodes, setIssuingCodes] = useState(false)

    useEffect(() => {
        const studentUserId = Number(searchParams.get('openMessagesFor'))
        const sessionId = Number(searchParams.get('sessionId'))
        if (studentUserId && sessionId) setChatTarget({ studentUserId, sessionId })
    }, [searchParams])

    useEffect(() => {
        getMyStudents().then(setRows).catch((e) => setError(msg(e))).finally(() => setLoading(false))
    }, [])

    async function issueFypCodes() {
        if (!window.confirm('Generate separate FYP activation codes for your allocated students who already have CSDT-DAS accounts?')) return
        setIssuingCodes(true); setError(null); setFypCodes([]); setFypCodeSummary(null)
        try {
            const { data } = await api.post('/activation-codes/mine/fyp-issue')
            setFypCodes(Array.isArray(data.codes) ? data.codes : [])
            setFypCodeSummary(data)
        } catch (e) { setError(msg(e)) }
        finally { setIssuingCodes(false) }
    }

    if (loading) return <p className="theme-text-muted">Loading…</p>

    return (
        <div className="max-w-4xl">
            <h2 className="text-2xl font-bold mb-2">My Project Students</h2>
            <p className="theme-text-muted text-sm mb-4">The final-year students assigned to you for project supervision this session.</p>
            {rows.length > 0 && <div className="flex flex-wrap gap-2 mb-5">
                <button onClick={() => setShowGroup(true)} className="accent-gradient text-white rounded-lg px-4 py-2 text-sm font-semibold">Open Group Discussion · {rows.length} students</button>
                <button onClick={issueFypCodes} disabled={issuingCodes} className="border theme-border rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50">
                    {issuingCodes ? 'Generating…' : 'Issue FYP codes to existing accounts'}
                </button>
            </div>}
            {fypCodeSummary && fypCodes.length === 0 && <p className="card p-3 mb-5 text-sm theme-text-muted">No new FYP codes were needed. Existing FYP activations or pending codes were left unchanged; students without accounts still need the separate account-creation process.</p>}
            {fypCodes.length > 0 && <section className="card p-4 mb-5 space-y-2">
                <h3 className="font-semibold">FYP activation codes — share privately</h3>
                <p className="text-xs theme-text-muted">These codes unlock only the FYP module. They do not create accounts or activate the full application. This list is shown once.</p>
                <div className="overflow-x-auto"><table className="w-full text-sm text-left">
                    <thead><tr><th className="py-2 pr-4">Student</th><th className="py-2 pr-4">Matric number</th><th className="py-2">FYP code</th></tr></thead>
                    <tbody className="divide-y theme-border">{fypCodes.map(row => <tr key={row.matricNumber}><td className="py-2 pr-4">{row.fullName}</td><td className="py-2 pr-4">{row.matricNumber}</td><td className="py-2 font-mono font-bold">{row.code}</td></tr>)}</tbody>
                </table></div>
            </section>}

            {error && <div className="mb-4 px-4 py-3 rounded-lg bg-red-50 text-red-700 text-sm">{error}</div>}

            {rows.length === 0 ? (
                <div className="card p-6 text-sm theme-text-muted">No student has been assigned to you yet. The H.O.D assigns supervisors once, at the start of the project year.</div>
            ) : (
                <div className="card overflow-hidden">
                    <div className="theme-sidebar text-white px-4 py-2 text-sm font-semibold">Your supervision list · {rows[0].sessionName} · {rows.length} student(s)</div>
                    <table className="w-full text-sm text-left">
                        <thead style={{ backgroundColor: 'var(--surface-soft)' }} className="theme-text-muted uppercase text-xs">
                        <tr>
                            <th className="px-4 py-2">Student name</th>
                            <th className="px-4 py-2">Matric number</th>
                            <th className="px-4 py-2">Programme</th>
                        </tr>
                        </thead>
                        <tbody className="divide-y theme-border">
                        {rows.map((r) => (
                            <tr key={r.studentId}>
                                <td className="px-4 py-2 font-medium">{r.fullName}</td>
                                <td className="px-4 py-2">{r.matricNumber}</td>
                                <td className="px-4 py-2">{r.programme}</td>
                            </tr>
                        ))}
                        </tbody>
                    </table>
                </div>
            )}
            {showGroup && rows[0]?.sessionId && <ProjectGroupChat sessionId={rows[0].sessionId} onClose={() => setShowGroup(false)} />}
            {chatTarget && <ProjectStudentChat sessionId={chatTarget.sessionId} studentUserId={chatTarget.studentUserId} onClose={() => setChatTarget(null)} />}
        </div>
    )
}

export default MyProjectStudents

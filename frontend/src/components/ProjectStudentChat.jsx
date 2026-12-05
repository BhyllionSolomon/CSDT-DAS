import { useEffect, useState } from 'react'
import { getMyStudentProjectThread, getStudentProjectThread, sendStudentProjectMessage, errorOf } from '../services/projectSuiteService'

const stamp = (v) => v ? new Date(v).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : ''

export default function ProjectStudentChat({ sessionId, studentUserId, mine = false, onClose }) {
    const [thread, setThread] = useState(null)
    const [draft, setDraft] = useState('')
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')

    useEffect(() => {
        if (!sessionId || (!mine && !studentUserId)) {
            setThread(null)
            setError('This student has not completed activation-code registration or does not yet have a supervisor allocation for this session. Once registration and allocation are in place, messaging works automatically.')
            return undefined
        }
        let active = true
        const refresh = () => (mine ? getMyStudentProjectThread(sessionId) : getStudentProjectThread(sessionId, studentUserId))
            .then(result => { if (active) setThread(result) })
            .catch(e => { if (active) setError(errorOf(e)) })
        refresh()
        const timer = window.setInterval(refresh, 5000)
        return () => { active = false; window.clearInterval(timer) }
    }, [sessionId, studentUserId, mine])

    async function send(e) {
        e.preventDefault()
        if (!draft.trim()) return
        setBusy(true); setError('')
        try {
            const result = await sendStudentProjectMessage({ sessionId, ...(mine ? {} : { studentUserId }), content: draft.trim() })
            setThread(result); setDraft('')
        } catch (e) { setError(errorOf(e)) }
        finally { setBusy(false) }
    }

    const body = <div className="card w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
        <div className="p-4 border-b theme-border flex items-center justify-between gap-3">
            <div><h3 className="font-semibold">Messages with {mine ? (thread?.supervisor || 'your supervisor') : (thread?.student || 'student')}</h3><p className="text-xs theme-text-muted">Private conversation · refreshes automatically every 5 seconds</p></div>
            {onClose && <button onClick={onClose} className="border theme-border rounded-lg px-3 py-1.5 text-sm">Close</button>}
        </div>
        {error && <p className="mx-4 mt-3 text-sm text-red-700">{error}</p>}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-[220px]">
            {!thread && !error && <p className="text-sm theme-text-muted">Loading conversation…</p>}
            {thread?.messages?.length === 0 && <p className="text-sm theme-text-muted text-center py-10">No messages yet. Start the conversation below.</p>}
            {thread?.messages?.map(m => <div key={m.id} className={m.mine ? 'flex justify-end' : 'flex justify-start'}>
                <div className={`max-w-[85%] rounded-2xl px-3 py-2 ${m.mine ? 'accent-gradient text-white' : ''}`} style={!m.mine ? { background: 'var(--surface-soft)' } : undefined}>
                    <p className="text-[11px] opacity-70 mb-1">{m.sender} · {stamp(m.createdAt)}</p>
                    <p className="text-sm whitespace-pre-wrap break-words">{m.content}</p>
                    {m.mine && <p className="text-[10px] opacity-70 text-right mt-1">{m.readAt ? 'Read' : 'Sent'}</p>}
                </div>
            </div>)}
        </div>
        <form onSubmit={send} className="p-3 border-t theme-border flex gap-2">
            <textarea value={draft} onChange={e => setDraft(e.target.value)} rows={2} maxLength={2000}
                placeholder="Write a message…" className="border theme-border rounded-lg px-3 py-2 text-sm flex-1 resize-y" />
            <button disabled={busy || !draft.trim()} className="accent-gradient text-white rounded-lg px-4 text-sm font-semibold disabled:opacity-50">{busy ? 'Sending…' : 'Send'}</button>
        </form>
    </div>

    return onClose
        ? <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3" onMouseDown={e => e.target === e.currentTarget && onClose()}>{body}</div>
        : body
}

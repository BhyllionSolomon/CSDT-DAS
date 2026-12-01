import { useEffect, useState } from 'react'
import { getStudentProjectConversation, sendStudentProjectMessage, errorOf } from '../services/projectSuiteService'

const stamp = value => value ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : ''

export default function ProjectChat({ sessionId, studentUserId, studentName, onClose }) {
    const [thread, setThread] = useState(null)
    const [draft, setDraft] = useState('')
    const [error, setError] = useState('')
    const [busy, setBusy] = useState(false)

    useEffect(() => {
        let active = true
        const load = () => getStudentProjectConversation(sessionId, studentUserId)
            .then(value => { if (active) setThread(value) })
            .catch(e => { if (active) setError(errorOf(e)) })
        load()
        const timer = window.setInterval(load, 5000)
        return () => { active = false; window.clearInterval(timer) }
    }, [sessionId, studentUserId])

    async function send(e) {
        e.preventDefault()
        if (!draft.trim()) return
        setBusy(true); setError('')
        try {
            const result = await sendStudentProjectMessage({ sessionId, studentUserId, content: draft.trim() })
            setThread(result); setDraft('')
        } catch (e) { setError(errorOf(e)) }
        finally { setBusy(false) }
    }

    return <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3" onMouseDown={e => e.target === e.currentTarget && onClose()}>
        <section className="card w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden">
            <header className="p-4 border-b theme-border flex items-center justify-between gap-3">
                <div><h3 className="font-semibold">Project supervision chat</h3><p className="text-xs theme-text-muted">{studentName} · updates automatically</p></div>
                <button onClick={onClose} className="border theme-border rounded-lg px-3 py-1.5 text-sm">Close</button>
            </header>
            <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-[240px]">
                {!thread && !error && <p className="text-sm theme-text-muted">Loading conversation…</p>}
                {thread?.messages?.length === 0 && <p className="text-sm theme-text-muted text-center py-10">No messages yet. Send the first message.</p>}
                {thread?.messages?.map(m => <div key={m.id} className={m.mine ? 'flex justify-end' : 'flex justify-start'}>
                    <div className={'max-w-[85%] rounded-2xl px-3 py-2 ' + (m.mine ? 'accent-gradient text-white' : '')} style={!m.mine ? { background: 'var(--surface-soft)' } : undefined}>
                        <p className="text-[11px] opacity-70 mb-1">{m.sender} · {stamp(m.createdAt)}</p>
                        <p className="text-sm whitespace-pre-wrap break-words">{m.content}</p>
                        {m.mine && <p className="text-[10px] opacity-70 text-right mt-1">{m.readAt ? 'Read' : 'Sent'}</p>}
                    </div>
                </div>)}
            </div>
            {error && <p className="px-4 text-sm text-red-600">{error}</p>}
            <form onSubmit={send} className="p-3 border-t theme-border flex gap-2">
                <textarea value={draft} onChange={e => setDraft(e.target.value)} rows={2} maxLength={2000}
                    placeholder="Write a message…" className="border theme-border rounded-lg px-3 py-2 text-sm flex-1 resize-y" />
                <button disabled={busy || !draft.trim()} className="accent-gradient text-white rounded-lg px-4 text-sm font-semibold disabled:opacity-50">{busy ? 'Sending…' : 'Send'}</button>
            </form>
        </section>
    </div>
}

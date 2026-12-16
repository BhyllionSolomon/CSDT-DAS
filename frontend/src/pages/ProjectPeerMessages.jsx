import { useEffect, useRef, useState } from 'react'
import api from '../services/api'
import { getMyProject } from '../services/projectSuiteService'

const stamp = value => value ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : ''

export default function ProjectPeerMessages() {
    const [sessionId, setSessionId] = useState(null)
    const [query, setQuery] = useState('')
    const [peers, setPeers] = useState([])
    const [peer, setPeer] = useState(null)
    const [thread, setThread] = useState(null)
    const [draft, setDraft] = useState('')
    const [error, setError] = useState('')
    const [busy, setBusy] = useState(false)
    const [editingId, setEditingId] = useState(null)
    const [editDraft, setEditDraft] = useState('')
    const [selectedMessage, setSelectedMessage] = useState(null)
    const longPressTimer = useRef(null)

    useEffect(() => {
        getMyProject().then(data => {
            if (!data.assigned || !data.sessionId) throw new Error('Peer messaging becomes available after your project supervisor has been allocated.')
            setSessionId(data.sessionId)
        }).catch(e => setError(e.response?.data?.message || e.message))
    }, [])

    useEffect(() => {
        if (!sessionId || query.trim().length < 2) { setPeers([]); return }
        const timer = window.setTimeout(() => {
            api.get('/project-suite/peer-messages/search', { params: { sessionId, q: query.trim() } })
                .then(({ data }) => setPeers(data)).catch(e => setError(e.response?.data?.message || 'Could not search project students.'))
        }, 250)
        return () => window.clearTimeout(timer)
    }, [sessionId, query])

    useEffect(() => {
        if (!sessionId || !peer) return
        let active = true
        const refresh = () => api.get('/project-suite/peer-messages/' + peer.userId, { params: { sessionId } })
            .then(({ data }) => { if (active) setThread(data) })
            .catch(e => { if (active) setError(e.response?.data?.message || 'Could not load this conversation.') })
        refresh()
        const timer = window.setInterval(refresh, 5000)
        return () => { active = false; window.clearInterval(timer) }
    }, [sessionId, peer?.userId])

    async function send(e) {
        e.preventDefault()
        if (!draft.trim() || !peer) return
        setBusy(true); setError('')
        try {
            const { data } = await api.post('/project-suite/peer-messages', { sessionId, recipientUserId: peer.userId, content: draft.trim() })
            setThread(data); setDraft('')
        } catch (e) { setError(e.response?.data?.message || 'Message could not be sent.') }
        finally { setBusy(false) }
    }

    async function saveEdit() {
        if (!editingId || !editDraft.trim() || !peer) return
        setBusy(true); setError('')
        try { const { data } = await api.put('/project-suite/peer-messages/' + editingId, { content: editDraft.trim() }); setThread(data); setEditingId(null); setEditDraft('') }
        catch (e) { setError(e.response?.data?.message || 'Message could not be edited.') }
        finally { setBusy(false) }
    }
    function beginEdit(m) { if (!m?.mine || !m.content) return; setSelectedMessage(null); setEditingId(m.id); setEditDraft(m.content) }

    return <div className="max-w-5xl space-y-4">
        <header><h1 className="text-2xl font-bold">Project Peer Messages</h1>
            <p className="text-sm theme-text-muted mt-1">Find another activated final-year project student and exchange private messages for academic support.</p>
        </header>
        {error && <p role="alert" className="rounded-lg bg-red-50 text-red-700 p-3 text-sm">{error}</p>}
        <div className="grid md:grid-cols-[300px_1fr] gap-4">
            <section className="card p-4 space-y-3">
                <label className="block text-sm font-semibold" htmlFor="peer-search">Search project students</label>
                <input id="peer-search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Name or matric number" className="w-full border theme-border rounded-lg px-3 py-2 text-sm" />
                <p className="text-xs theme-text-muted">Only activated students with a current project supervisor allocation appear.</p>
                <div className="space-y-1">
                    {peers.map(p => <button key={p.userId} onClick={() => { setPeer(p); setThread(null) }}
                        className={`w-full text-left rounded-lg p-3 text-sm border ${peer?.userId === p.userId ? 'border-indigo-500 bg-indigo-50' : 'theme-border'}`}>
                        <b className="block">{p.fullName}</b><span className="text-xs theme-text-muted">{p.matricNumber} · {p.programme}</span>
                    </button>)}
                    {query.trim().length >= 2 && peers.length === 0 && <p className="text-xs theme-text-muted py-3">No matching activated project students found.</p>}
                </div>
            </section>
            <section className="card min-h-[440px] flex flex-col overflow-hidden">
                <div className="p-4 border-b theme-border">
                    <h2 className="font-semibold">{peer ? peer.fullName : 'Select a student'}</h2>
                    <p className="text-xs theme-text-muted">Private student-to-student conversation</p>
                </div>
                <div className="flex-1 p-4 space-y-3 overflow-y-auto">
                    {!peer && <p className="text-sm theme-text-muted text-center py-20">Search for a colleague and select their name to start a conversation.</p>}
                    {peer && thread?.messages?.length === 0 && <p className="text-sm theme-text-muted text-center py-20">No messages yet. Start the conversation below.</p>}
                    {thread?.messages?.map(m => <div key={m.id} onContextMenu={e => { if (m.mine) { e.preventDefault(); setSelectedMessage(m.id) } }} onTouchStart={() => { if (m.mine) longPressTimer.current = window.setTimeout(() => setSelectedMessage(m.id), 550) }} onTouchEnd={() => window.clearTimeout(longPressTimer.current)} onTouchMove={() => window.clearTimeout(longPressTimer.current)} className={m.mine ? 'flex justify-end' : 'flex justify-start'}>
                        <div className={`max-w-[85%] rounded-2xl px-3 py-2 ${m.mine ? 'accent-gradient text-white' : ''}`} style={!m.mine ? { background: 'var(--surface-soft)' } : undefined}>
                            <p className="text-[11px] opacity-70 mb-1">{m.sender} · {stamp(m.createdAt)}</p>
                            {editingId === m.id ? <div className="space-y-2 min-w-[240px]"><textarea value={editDraft} onChange={e => setEditDraft(e.target.value)} maxLength={2000} rows={3} className="w-full rounded-lg p-2 text-sm text-slate-900"/><div className="flex justify-end gap-2"><button type="button" onClick={() => {setEditingId(null);setEditDraft('')}}>Cancel</button><button type="button" disabled={busy || !editDraft.trim()} onClick={saveEdit} className="font-semibold">Save edit</button></div></div> : <p className="text-sm whitespace-pre-wrap break-words">{m.content}</p>}
                            {m.editedAt && <p className="text-[10px] opacity-70">Edited</p>}
                            {m.mine && editingId !== m.id && <button type="button" onClick={() => beginEdit(m)} className="text-[11px] underline mt-1">Edit</button>}
                            {m.mine && <p className="text-[10px] opacity-70 text-right mt-1">{m.readAt ? 'Read' : 'Sent'}</p>}
                        </div>
                    </div>)}
                </div>
                <form onSubmit={send} className="p-3 border-t theme-border flex gap-2">
                    <textarea value={draft} onChange={e => setDraft(e.target.value)} rows={2} maxLength={2000}
                        disabled={!peer} placeholder="Write a message…" className="border theme-border rounded-lg px-3 py-2 text-sm flex-1 resize-y disabled:opacity-50" />
                    <button disabled={!peer || busy || !draft.trim()} className="accent-gradient text-white rounded-lg px-4 text-sm font-semibold disabled:opacity-50">{busy ? 'Sending…' : 'Send'}</button>
                </form>
            </section>
        </div>
        {selectedMessage && <div className="fixed inset-0 z-[60] pointer-events-none" role="dialog" aria-label="Message actions"><div className="fixed bottom-6 left-1/2 -translate-x-1/2 rounded-xl border theme-border p-2 shadow-xl pointer-events-auto flex gap-2" style={{background:'var(--surface)'}}><button type="button" onClick={() => {const m=thread?.messages?.find(x => String(x.id) === String(selectedMessage)); if(m) beginEdit(m)}} className="accent-gradient text-white rounded-lg px-5 py-2 text-sm font-semibold">Edit message</button><button type="button" onClick={() => setSelectedMessage(null)} className="rounded-lg px-4 py-2 text-sm">Cancel</button></div></div>}
    </div>
}

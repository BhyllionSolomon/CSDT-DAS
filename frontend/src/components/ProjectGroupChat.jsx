import { useEffect, useState } from 'react'
import { Download, FileText, Mic, Paperclip, Send, Users, Video, X } from 'lucide-react'
import ProjectMeeting from './ProjectMeeting'
import { getProjectGroup, sendProjectGroupMessage, downloadProjectGroupAttachment, getProjectMeetingStatus } from '../services/projectSuiteService'

const stamp = (v) => v ? new Date(v).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : ''
const errorOf = (e) => e.response?.data?.message || e.message || 'Something went wrong.'

export default function ProjectGroupChat({ sessionId, onClose }) {
    const [group, setGroup] = useState(null)
    const [draft, setDraft] = useState('')
    const [file, setFile] = useState(null)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const [meetingMode, setMeetingMode] = useState(null)
    const [meetingsAvailable, setMeetingsAvailable] = useState(false)
    const [meetingStatusChecked, setMeetingStatusChecked] = useState(false)

    useEffect(() => {
        if (!sessionId) return undefined
        let active = true
        const refresh = () => getProjectGroup(sessionId).then(v => { if (active) { setGroup(v); setError('') } }).catch(e => { if (active) setError(errorOf(e)) })
        refresh()
        getProjectMeetingStatus().then(v => { if (active) setMeetingsAvailable(v?.available === true) }).catch(() => { if (active) setMeetingsAvailable(false) }).finally(() => { if (active) setMeetingStatusChecked(true) })
        const timer = window.setInterval(refresh, 5000)
        return () => { active = false; window.clearInterval(timer) }
    }, [sessionId])

    async function send(e) {
        e.preventDefault()
        if (!draft.trim() && !file) return
        setBusy(true); setError('')
        try {
            setGroup(await sendProjectGroupMessage(sessionId, draft.trim(), file))
            setDraft(''); setFile(null)
            const picker = document.getElementById('project-group-file')
            if (picker) picker.value = ''
        } catch (e) { setError(errorOf(e)) }
        finally { setBusy(false) }
    }

    async function download(id) {
        try {
            const response = await downloadProjectGroupAttachment(id)
            const url = URL.createObjectURL(response.data)
            const a = document.createElement('a')
            a.href = url
            a.download = (group.messages.find(m => m.id === id)?.attachmentName) || 'project-document'
            document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url)
        } catch (e) { setError(errorOf(e)) }
    }

    return <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3" onMouseDown={e => e.target === e.currentTarget && onClose?.()}>
        <div className="card w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            <header className="p-4 border-b theme-border flex flex-wrap items-start justify-between gap-3">
                <div><h3 className="font-semibold text-lg">Project Group Discussion</h3><p className="text-xs theme-text-muted">{group?.session || 'Loading group…'} · Shared with your allocated supervisor and assigned students</p></div>
                <div className="flex items-center gap-2 flex-wrap">
                    {meetingsAvailable && <button onClick={() => setMeetingMode('AUDIO')} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold border theme-border"><Mic size={15}/> Audio meeting</button>}
                    {meetingsAvailable && <button onClick={() => setMeetingMode('VIDEO')} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold accent-gradient text-white"><Video size={15}/> Video meeting</button>}
                    {meetingStatusChecked && !meetingsAvailable && <span className="text-[11px] theme-text-muted">Online meetings unavailable</span>}
                    <button onClick={onClose} className="border theme-border rounded-lg p-2" aria-label="Close"><X size={17}/></button>
                </div>
            </header>
            {group?.members && <div className="px-4 py-3 border-b theme-border text-xs theme-text-muted flex items-start gap-2"><Users size={15} className="shrink-0 mt-0.5"/><span><b>{group.members.length} assigned student(s)</b>: {group.members.join(', ')}</span></div>}
            {error && <p className="mx-4 mt-3 text-sm text-red-700">{error}</p>}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-[220px]">
                {!group && !error && <p className="text-sm theme-text-muted">Loading group discussion…</p>}
                {group?.messages?.length === 0 && <p className="text-sm theme-text-muted text-center py-10">No group messages yet. Start the discussion.</p>}
                {group?.messages?.map(m => <div key={m.id} className={m.mine ? 'flex justify-end' : 'flex justify-start'}>
                    <div className={'max-w-[88%] rounded-2xl px-3 py-2 ' + (m.mine ? 'accent-gradient text-white' : '')} style={!m.mine ? { background: 'var(--surface-soft)' } : undefined}>
                        <p className="text-[11px] opacity-70 mb-1">{m.sender} · {stamp(m.createdAt)}</p>
                        {m.content && <p className="text-sm whitespace-pre-wrap break-words">{m.content}</p>}
                        {m.attachmentName && <button onClick={() => download(m.id)} className="mt-2 flex items-center gap-2 text-sm underline"><FileText size={16}/><span className="break-all">{m.attachmentName}</span><Download size={14}/></button>}
                    </div>
                </div>)}
            </div>
            <form onSubmit={send} className="p-3 border-t theme-border space-y-2">
                {file && <p className="text-xs theme-text-muted">Attached: {file.name} <button type="button" onClick={() => {setFile(null); const p=document.getElementById('project-group-file'); if(p)p.value=''}} className="underline ml-2">Remove</button></p>}
                <div className="flex gap-2 items-end">
                    <textarea value={draft} onChange={e => setDraft(e.target.value)} rows={2} maxLength={2000} placeholder="Write a message for the group…" className="border theme-border rounded-lg px-3 py-2 text-sm flex-1 resize-y"/>
                    <label htmlFor="project-group-file" className="border theme-border rounded-lg p-3 cursor-pointer" title="Attach Word document"><Paperclip size={18}/></label>
                    <input id="project-group-file" type="file" accept=".doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="hidden" onChange={e => setFile(e.target.files?.[0] || null)}/>
                    <button disabled={busy || (!draft.trim() && !file)} className="accent-gradient text-white rounded-lg px-4 py-3 text-sm font-semibold disabled:opacity-50"><Send size={17}/></button>
                </div>
                <p className="text-[11px] theme-text-muted">Word documents only (.doc or .docx), maximum 5 MB. Messages are visible to all members of this supervisor’s group.</p>
            </form>
        </div>
        {meetingMode && <ProjectMeeting sessionId={sessionId} mode={meetingMode} onClose={() => setMeetingMode(null)}/>}
    </div>
}

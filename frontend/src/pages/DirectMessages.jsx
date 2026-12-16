import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Search, Send, ArrowLeft, MessageSquare, Inbox, Plus, CheckCheck, Paperclip, Download, FileText, X } from 'lucide-react'
import api from '../services/api'

const TABS = ['All', 'Unread', 'Read']
const MAX_FILE_SIZE = 5 * 1024 * 1024
const ACCEPTED = '.pdf,.doc,.docx'

export default function DirectMessages() {
  const [query,setQuery]=useState('')
  const [people,setPeople]=useState([])
  const [threads,setThreads]=useState([])
  const [filter,setFilter]=useState('All')
  const [person,setPerson]=useState(null)
  const [messages,setMessages]=useState([])
  const [draft,setDraft]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [newMessage,setNewMessage]=useState(false)
  const [file,setFile]=useState(null)
  const [recipientTyping,setRecipientTyping]=useState(false)
  const [editingId,setEditingId]=useState(null)
  const [editDraft,setEditDraft]=useState('')
  const [selectedMessage,setSelectedMessage]=useState(null)
  const longPressTimer=useRef(null)
  const [searchParams] = useSearchParams()
  const openedAlertRef = useRef('')
  const fileInput=useRef(null)
  const draftRef=useRef('')
  const typingActive=useRef(false)
  const lastTypedAt=useRef(0)

  const loadInbox=async()=>{try{const r=await api.get('/messages/direct/inbox');setThreads(r.data||[])}catch(e){setError('Unable to load your inbox. Please refresh the page.')}}
  useEffect(()=>{loadInbox()},[])
  // Notification links can open the exact sender's conversation, not just the inbox list.
  useEffect(()=>{
    const id=searchParams.get('openUserId')
    if(!id || !threads.length || openedAlertRef.current===id) return
    const thread=threads.find(item=>String(item.person?.id)===String(id))
    if(thread){openedAlertRef.current=id;open(thread.person)}
    else if(!openedAlertRef.current){openedAlertRef.current=id;setError('The conversation could not be found in your inbox. Refresh the inbox and try again.')}
  },[searchParams,threads])
  useEffect(()=>{let live=true;const timer=setTimeout(()=>{if(query.trim().length<2){setPeople([]);return}api.get('/messages/direct/search',{params:{q:query.trim()}}).then(r=>{if(live)setPeople(r.data||[])}).catch(()=>{if(live)setError('Unable to search the directory.')})},250);return()=>{live=false;clearTimeout(timer)}},[query])

  useEffect(()=>{
    if(!person)return
    let live=true
    const refresh=async()=>{
      try{
        if(typingActive.current&&draftRef.current.trim()&&Date.now()-lastTypedAt.current<3000) await api.post('/messages/direct/'+person.id+'/typing',{typing:true})
        else if(typingActive.current){typingActive.current=false;await api.post('/messages/direct/'+person.id+'/typing',{typing:false})}
        const r=await api.get('/messages/direct/'+person.id+'/typing')
        if(live)setRecipientTyping(Boolean(r.data?.typing))
      }catch{if(live)setRecipientTyping(false)}
    }
    refresh()
    const timer=window.setInterval(refresh,1600)
    return()=>{live=false;window.clearInterval(timer);typingActive.current=false;draftRef.current='';api.post('/messages/direct/'+person.id+'/typing',{typing:false}).catch(()=>{});setRecipientTyping(false)}
  },[person?.id])
  const changeDraft=value=>{
    setDraft(value);draftRef.current=value
    if(value.trim())lastTypedAt.current=Date.now()
    if(!person)return
    const active=Boolean(value.trim())
    if(active!==typingActive.current){typingActive.current=active;api.post('/messages/direct/'+person.id+'/typing',{typing:active}).catch(()=>{})}
    if(!active)api.post('/messages/direct/'+person.id+'/typing',{typing:false}).catch(()=>{})
  }
  const visibleThreads=useMemo(()=>threads.filter(t=>filter==='All'||(filter==='Unread'?t.unreadCount>0:t.unreadCount===0)),[threads,filter])
  const open=async p=>{setPerson(p);setPeople([]);setQuery('');setError('');setNewMessage(false);setFile(null);try{const r=await api.get('/messages/direct/'+p.id);setMessages(r.data.messages||[]);await loadInbox()}catch(e){setError(e.response?.data?.message||'Unable to open conversation.')} }
  const send=async e=>{e.preventDefault();if(!person||(!draft.trim()&&!file))return;typingActive.current=false;draftRef.current='';api.post('/messages/direct/'+person.id+'/typing',{typing:false}).catch(()=>{});setRecipientTyping(false);setBusy(true);setError('');try{
    let r
    if(file){const form=new FormData();form.append('file',file);if(draft.trim())form.append('content',draft.trim());r=await api.post('/messages/direct/'+person.id+'/attachment',form,{headers:{'Content-Type':undefined}})}
    else r=await api.post('/messages/direct',{recipientId:person.id,content:draft.trim()})
    setMessages(r.data.messages||[]);setDraft('');draftRef.current='';setFile(null);if(fileInput.current)fileInput.current.value='';await loadInbox()
  }catch(e){setError(e.response?.data?.message||'Message could not be sent.')}finally{setBusy(false)}}
  const beginEdit=m=>{if(!m.mine||!m.content)return;setSelectedMessage(null);setEditingId(m.id);setEditDraft(m.content)}
  const saveEdit=async()=>{if(!editingId||!editDraft.trim())return;setBusy(true);setError('');try{const r=await api.put('/messages/direct/'+editingId,{content:editDraft.trim()});setMessages(r.data.messages||[]);setEditingId(null);setEditDraft('');await loadInbox()}catch(e){setError(e.response?.data?.message||'Message could not be edited.')}finally{setBusy(false)}}
  const openMessageMenu=(event,m)=>{if(!m.mine||!m.content)return;event.preventDefault();setSelectedMessage(m.id)}
  const download=async a=>{try{const r=await api.get('/messages/direct/attachments/'+a.id,{responseType:'blob'});const url=URL.createObjectURL(r.data);const link=document.createElement('a');link.href=url;link.download=a.name;document.body.appendChild(link);link.click();link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000)}catch(e){setError('Unable to download this attachment. Please try again.')}}
  const startNew=()=>{setPerson(null);setMessages([]);setQuery('');setPeople([]);setNewMessage(true);setError('')}
  const openThread=async t=>open(t.person)
  return <div className="max-w-5xl mx-auto space-y-4" style={{color:'var(--text)'}}>
    <div className="flex items-center justify-between gap-3"><div><h1 className="text-2xl font-bold flex items-center gap-2"><MessageSquare/> Messages</h1><p className="text-sm mt-1" style={{color:'var(--text-muted)'}}>Your private conversations with students and staff.</p></div><button onClick={startNew} className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-white" style={{background:'var(--accent)'}}><Plus size={17}/> New message</button></div>
    {person ? <section className="rounded-xl border flex flex-col overflow-hidden" style={{background:'var(--surface)',borderColor:'var(--border)',minHeight:'65vh'}}>
      <div className="p-4 border-b flex items-center gap-3" style={{borderColor:'var(--border)'}}><button onClick={()=>{setPerson(null);loadInbox()}} aria-label="Back to inbox"><ArrowLeft/></button><div><p className="font-bold">{person.fullName}</p><p className="text-xs" style={{color:'var(--text-muted)'}}>{person.role}{person.matricNumber?' · '+person.matricNumber:''}</p></div></div>
      <div className="flex-1 p-4 space-y-3 overflow-y-auto">{messages.map(m=><div key={m.id} onContextMenu={e=>openMessageMenu(e,m)} onTouchStart={()=>{if(m.mine&&m.content)longPressTimer.current=window.setTimeout(()=>setSelectedMessage(m.id),550)}} onTouchEnd={()=>window.clearTimeout(longPressTimer.current)} onTouchMove={()=>window.clearTimeout(longPressTimer.current)} className={m.mine?'flex justify-end':'flex justify-start'}><div className="max-w-[85%] rounded-xl px-3 py-2" style={{background:m.mine?'var(--accent)':'var(--background)',color:m.mine?'white':'var(--text)'}}>{editingId===m.id?<div className="space-y-2"><textarea value={editDraft} onChange={e=>setEditDraft(e.target.value)} maxLength={2000} rows={3} className="w-full rounded-lg p-2 text-sm" style={{background:"var(--surface)",color:"var(--text)"}}/><div className="flex gap-2 justify-end"><button type="button" onClick={()=>{setEditingId(null);setEditDraft("")}}>Cancel</button><button type="button" disabled={busy||!editDraft.trim()} onClick={saveEdit}>Save edit</button></div></div>:m.content&&<p className="text-sm whitespace-pre-wrap">{m.content.split(/(https?:\/\/[^\s]+)/g).map((part,i)=>/^https?:\/\//.test(part)?<a key={i} href={part} className="underline font-semibold break-all" target={part.includes('/online-meeting?invite=') ? '_self' : '_blank'} rel="noreferrer">{part.includes('/online-meeting?invite=')?'Join Meeting':part}</a>:part)}</p>}{m.attachment&&<button type="button" onClick={()=>download(m.attachment)} className="mt-2 flex items-center gap-2 rounded-lg border border-current/30 px-3 py-2 text-left text-sm hover:opacity-80"><FileText size={18}/><span className="min-w-0"><span className="block break-all font-semibold">{m.attachment.name}</span><span className="text-xs opacity-75">{(m.attachment.size/1024/1024).toFixed(2)} MB · Download</span></span><Download size={16}/></button>}<div className="mt-1 flex items-center justify-between gap-3"><p className="text-[10px] opacity-70">{m.editedAt?"Edited · ":""}{new Date(m.createdAt).toLocaleString()}{m.mine?(m.readAt?' · Read':' · Sent') : ''}</p>{m.mine&&m.content&&editingId!==m.id&&<button type="button" onClick={()=>beginEdit(m)} className="text-xs font-semibold underline underline-offset-2" style={{color:"inherit"}} aria-label="Edit your sent message">Edit</button>}</div></div></div>)}{!messages.length&&<p className="text-sm text-center py-10" style={{color:'var(--text-muted)'}}>No messages yet. Start the conversation.</p>}</div>
      {recipientTyping&&<p className="px-4 pb-2 text-xs italic" style={{color:'var(--text-muted)'}}>{person.fullName} is typing…</p>}
      <form onSubmit={send} className="p-3 border-t space-y-2" style={{borderColor:'var(--border)'}}>
        {file&&<div className="flex items-center gap-2 rounded-lg p-2 text-sm" style={{background:'var(--background)'}}><FileText size={17}/><span className="flex-1 min-w-0 truncate">{file.name} · {(file.size/1024/1024).toFixed(2)} MB</span><button type="button" onClick={()=>{setFile(null);if(fileInput.current)fileInput.current.value=''}} aria-label="Remove attachment"><X size={17}/></button></div>}
        <div className="flex gap-2 items-end"><input ref={fileInput} type="file" accept={ACCEPTED} className="hidden" onChange={e=>{const f=e.target.files?.[0];if(f&&f.size>MAX_FILE_SIZE){setError('The selected file exceeds the 5 MB limit.');e.target.value='';return}setError('');setFile(f||null)}}/><button type="button" onClick={()=>fileInput.current?.click()} className="rounded-lg border p-3" style={{borderColor:'var(--border)'}} aria-label="Attach PDF or Word document" title="Attach PDF, DOC or DOCX"><Paperclip size={19}/></button><textarea value={draft} onChange={e=>changeDraft(e.target.value)} maxLength={2000} rows={2} placeholder="Write a message..." className="flex-1 rounded-lg border p-3 resize-y" style={{background:'var(--surface)',color:'var(--text)',borderColor:'var(--border)'}}/><button disabled={busy||(!draft.trim()&&!file)} className="rounded-lg px-4 py-3 text-white disabled:opacity-50" style={{background:'var(--accent)'}} aria-label="Send message"><Send size={18}/></button></div><p className="text-xs" style={{color:'var(--text-muted)'}}>PDF, DOC or DOCX · Maximum 5 MB per file</p>
      </form>
    </section> : <section className="rounded-xl border p-4 space-y-4" style={{background:'var(--surface)',borderColor:'var(--border)'}}>
      {newMessage ? <><div className="flex items-center gap-2"><button onClick={()=>{setNewMessage(false);setQuery('')}} aria-label="Back to inbox"><ArrowLeft/></button><h2 className="font-semibold">New message</h2></div><div className="relative"><Search className="absolute left-3 top-3.5" size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search name, matric number or username" className="w-full rounded-lg border py-3 pl-10 pr-3" style={{background:'var(--surface)',color:'var(--text)',borderColor:'var(--border)'}}/></div>{query.trim().length>0&&query.trim().length<2&&<p className="text-xs" style={{color:'var(--text-muted)'}}>Enter at least two characters.</p>}<div className="divide-y" style={{borderColor:'var(--border)'}}>{people.map(p=><button key={p.id} onClick={()=>open(p)} className="w-full text-left py-3 hover:opacity-75"><p className="font-semibold">{p.fullName}</p><p className="text-xs" style={{color:'var(--text-muted)'}}>{p.role}{p.matricNumber?' · '+p.matricNumber:''}{p.programme?' · '+p.programme:''}{p.level?' · '+p.level:''}</p></button>)}</div>{query.trim().length>=2&&!people.length&&<p className="text-sm" style={{color:'var(--text-muted)'}}>No matching users found.</p>}</> :
      <><div className="flex items-center gap-2"><Inbox size={19}/><h2 className="font-semibold">Inbox</h2><span className="text-xs ml-auto" style={{color:'var(--text-muted)'}}>{threads.length} conversation{threads.length===1?'':'s'}</span></div>
      <div className="flex gap-2 border-b pb-3" style={{borderColor:'var(--border)'}}>{TABS.map(tab=><button key={tab} onClick={()=>setFilter(tab)} className="px-4 py-2 rounded-full text-sm font-semibold" style={{background:filter===tab?'var(--accent)':'var(--background)',color:filter===tab?'white':'var(--text)'}}>{tab}{tab==='Unread'&&threads.some(t=>t.unreadCount>0)?' ('+threads.reduce((n,t)=>n+t.unreadCount,0)+')':''}</button>)}</div>
      <div className="divide-y" style={{borderColor:'var(--border)'}}>{visibleThreads.map(t=><button key={t.person.id} onClick={()=>openThread(t)} className="w-full flex items-start gap-3 py-4 text-left hover:opacity-75"><div className="w-10 h-10 shrink-0 rounded-full flex items-center justify-center font-bold" style={{background:'var(--background)'}}>{(t.person.fullName||'?').split(' ').map(s=>s[0]).slice(0,2).join('')}</div><div className="min-w-0 flex-1"><div className="flex items-center gap-2"><p className="font-semibold truncate">{t.person.fullName}</p>{t.unreadCount>0&&<span className="rounded-full bg-red-600 text-white text-xs px-2 py-0.5">{t.unreadCount} unread</span>}</div><p className="text-xs" style={{color:'var(--text-muted)'}}>{t.person.role}{t.person.matricNumber?' · '+t.person.matricNumber:''}</p><p className="text-sm truncate mt-1" style={{fontWeight:t.unreadCount>0?600:400}}>{t.lastMessageMine?'You: ':''}{t.lastMessage}</p></div><div className="text-right shrink-0"><p className="text-[11px]" style={{color:'var(--text-muted)'}}>{new Date(t.lastMessageAt).toLocaleDateString()}</p>{t.lastMessageMine&&<p className="text-[11px] mt-1" style={{color:'var(--text-muted)'}}>{t.lastMessageReadAt?<><CheckCheck size={13} className="inline"/> Read</>:'Sent'}</p>}</div></button>)}{!visibleThreads.length&&<p className="text-sm text-center py-10" style={{color:'var(--text-muted)'}}>{filter==='All'?'No conversations yet. Select New message to contact someone.':filter==='Unread'?'No unread messages.':'No read conversations.'}</p>}</div></>}
    </section>}
    {selectedMessage&&<div className="fixed inset-0 z-50 pointer-events-none" role="dialog" aria-label="Message actions"><div className="fixed bottom-6 left-1/2 -translate-x-1/2 rounded-xl border p-2 shadow-xl pointer-events-auto flex items-center gap-2" style={{background:"var(--surface)",borderColor:"var(--border)"}}><button type="button" onClick={()=>{const m=messages.find(x=>String(x.id)===String(selectedMessage));if(m)beginEdit(m)}} className="min-h-11 rounded-lg px-5 py-2 text-sm font-semibold" style={{background:"var(--accent)",color:"#fff"}}>Edit message</button><button type="button" onClick={()=>setSelectedMessage(null)} className="min-h-11 rounded-lg px-4 py-2 text-sm font-semibold" style={{color:"var(--text)"}}>Cancel</button></div></div>}
    {error&&<p role="alert" className="text-sm text-red-600">{error}</p>}
  </div>
}

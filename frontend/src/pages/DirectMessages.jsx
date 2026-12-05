import { useEffect, useState } from 'react'
import { Search, Send, ArrowLeft, MessageSquare } from 'lucide-react'
import api from '../services/api'

export default function DirectMessages() {
  const [query,setQuery]=useState('')
  const [people,setPeople]=useState([])
  const [person,setPerson]=useState(null)
  const [messages,setMessages]=useState([])
  const [draft,setDraft]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  useEffect(()=>{let live=true;const timer=setTimeout(()=>{if(query.trim().length<2){setPeople([]);return}api.get('/messages/direct/search',{params:{q:query.trim()}}).then(r=>{if(live)setPeople(r.data||[])}).catch(()=>{if(live)setError('Unable to search the directory.')})},250);return()=>{live=false;clearTimeout(timer)}},[query])
  const open=async p=>{setPerson(p);setPeople([]);setQuery('');setError('');try{const r=await api.get('/messages/direct/'+p.id);setMessages(r.data.messages||[])}catch(e){setError(e.response?.data?.message||'Unable to open conversation.')} }
  const send=async e=>{e.preventDefault();if(!person||!draft.trim())return;setBusy(true);setError('');try{const r=await api.post('/messages/direct',{recipientId:person.id,content:draft.trim()});setMessages(r.data.messages||[]);setDraft('')}catch(e){setError(e.response?.data?.message||'Message could not be sent.')}finally{setBusy(false)}}
  return <div className="max-w-4xl mx-auto space-y-4" style={{color:'var(--text)'}}>
    <div><h1 className="text-2xl font-bold flex items-center gap-2"><MessageSquare/> Messages</h1><p className="text-sm mt-1" style={{color:'var(--text-muted)'}}>Search students and staff to start a private conversation.</p></div>
    {!person ? <section className="rounded-xl border p-4 space-y-3" style={{background:'var(--surface)',borderColor:'var(--border)'}}>
      <label className="text-sm font-semibold">New message</label>
      <div className="relative"><Search className="absolute left-3 top-3.5" size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search name, matric number or username" className="w-full rounded-lg border py-3 pl-10 pr-3" style={{background:'var(--surface)',color:'var(--text)',borderColor:'var(--border)'}}/></div>
      {query.trim().length>0&&query.trim().length<2&&<p className="text-xs" style={{color:'var(--text-muted)'}}>Enter at least two characters.</p>}
      <div className="divide-y" style={{borderColor:'var(--border)'}}>{people.map(p=><button key={p.id} onClick={()=>open(p)} className="w-full text-left py-3 hover:opacity-75"><p className="font-semibold">{p.fullName}</p><p className="text-xs" style={{color:'var(--text-muted)'}}>{p.role}{p.matricNumber?' · '+p.matricNumber:''}{p.programme?' · '+p.programme:''}{p.level?' · '+p.level:''}</p></button>)}</div>
      {query.trim().length>=2&&!people.length&&<p className="text-sm" style={{color:'var(--text-muted)'}}>No matching users found.</p>}
    </section> : <section className="rounded-xl border flex flex-col overflow-hidden" style={{background:'var(--surface)',borderColor:'var(--border)',minHeight:'65vh'}}>
      <div className="p-4 border-b flex items-center gap-3" style={{borderColor:'var(--border)'}}><button onClick={()=>setPerson(null)} aria-label="Back to search"><ArrowLeft/></button><div><p className="font-bold">{person.fullName}</p><p className="text-xs" style={{color:'var(--text-muted)'}}>{person.role}{person.matricNumber?' · '+person.matricNumber:''}</p></div></div>
      <div className="flex-1 p-4 space-y-3 overflow-y-auto">{messages.map(m=><div key={m.id} className={m.mine?'flex justify-end':'flex justify-start'}><div className="max-w-[85%] rounded-xl px-3 py-2" style={{background:m.mine?'var(--accent)':'var(--background)',color:m.mine?'white':'var(--text)'}}><p className="text-sm whitespace-pre-wrap">{m.content}</p><p className="text-[10px] mt-1 opacity-70">{new Date(m.createdAt).toLocaleString()}</p></div></div>)}{!messages.length&&<p className="text-sm text-center py-10" style={{color:'var(--text-muted)'}}>No messages yet. Start the conversation.</p>}</div>
      <form onSubmit={send} className="p-3 border-t flex gap-2" style={{borderColor:'var(--border)'}}><textarea value={draft} onChange={e=>setDraft(e.target.value)} maxLength={2000} rows={2} placeholder="Write a message..." className="flex-1 rounded-lg border p-3 resize-y" style={{background:'var(--surface)',color:'var(--text)',borderColor:'var(--border)'}}/><button disabled={busy||!draft.trim()} className="rounded-lg px-4 text-white disabled:opacity-50" style={{background:'var(--accent)'}} aria-label="Send message"><Send size={18}/></button></form>
    </section>}
    {error&&<p role="alert" className="text-sm text-red-600">{error}</p>}
  </div>
}
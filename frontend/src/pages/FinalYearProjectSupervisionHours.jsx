import { useEffect, useState } from 'react'
import api from '../services/api'
import { useAuth } from '../context/AuthContext'

const hours = mins => (mins / 60).toFixed(1) + ' h'
export default function FinalYearProjectSupervisionHours() {
 const {user}=useAuth()
 const [dashboard,setDashboard]=useState(null),[pending,setPending]=useState([])
 const [forms,setForms]=useState({}),[notes,setNotes]=useState({})
 const [journals,setJournals]=useState({}),[journalBusy,setJournalBusy]=useState(null)
 const [error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(null)
 const isHod=['HOD','ADMIN'].includes(user?.role)
 async function load(){
  try{const [d,p]=await Promise.all([api.get('/final-year-project/supervision/dashboard'),isHod?api.get('/final-year-project/supervision/pending'):Promise.resolve({data:[]})]);setDashboard(d.data);setPending(p.data)}
  catch(e){setError(e.response?.data?.message||'Could not load supervision hours.')}
 }
 useEffect(()=>{load()},[user?.role])
 function update(id,key,value){setForms(old=>({...old,[id]:{...(old[id]||{}),[key]:value}}))}
 async function log(id){
  const f=forms[id]||{};setBusy(id);setError('');setNotice('')
  try{await api.post('/final-year-project/supervision/'+id+'/activities',{activityDate:f.date,durationMinutes:Number(f.minutes),category:f.category,notes:f.notes});setNotice('Supervision activity submitted for HOD verification.');setForms(old=>({...old,[id]:{}}));await load()}
  catch(e){setError(e.response?.data?.message||'Could not submit supervision activity.')}
  finally{setBusy(null)}
 }
 async function loadJournal(studentId){
  setJournalBusy(studentId);setError('')
  try{const {data}=await api.get('/final-year-project/supervision/students/'+studentId+'/journal');setJournals(old=>({...old,[studentId]:data}))}
  catch(e){setError(e.response?.data?.message||'Could not load this student journal.')}
  finally{setJournalBusy(null)}
 }
 async function decide(id,approve){
  setBusy(id);setError('');setNotice('')
  try{await api.post('/final-year-project/supervision/activities/'+id+'/decision',{approve,note:notes[id]||''});setNotice('Verification decision saved.');await load()}
  catch(e){setError(e.response?.data?.message||'Could not save verification decision.')}
  finally{setBusy(null)}
 }
 return <div className="max-w-6xl mx-auto p-4 md:p-6 space-y-6">
  <header><p className="text-sm font-semibold text-indigo-600">CSDT-DAS / Final Year Project</p><h1 className="text-2xl font-bold mt-1">Supervision Hours & Performance</h1><p className="text-sm text-slate-600 mt-2">Each assigned student project has its own minimum target of 135 verified supervision hours. Hours cannot be transferred between students. Pending entries do not count until verified. Log only time devoted to the individual project; do not duplicate a group meeting's full duration across several students.</p></header>
  {error&&<div role="alert" className="bg-red-50 text-red-700 p-3 rounded-lg text-sm">{error}</div>}
  {notice&&<div role="status" className="bg-green-50 text-green-700 p-3 rounded-lg text-sm">{notice}</div>}
  {dashboard&&<section className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
   {[['Assigned projects',dashboard.studentProjects],['Aggregate target',hours(dashboard.aggregateTargetMinutes)],['Verified hours',hours(dashboard.aggregateVerifiedMinutes)],['Pending verification',hours(dashboard.aggregatePendingMinutes)]].map(([label,value])=><div key={label} className="border rounded-xl p-4"><p className="text-xs text-slate-500">{label}</p><p className="text-xl font-bold mt-1">{value}</p></div>)}
  </section>}
  <section className="space-y-3"><h2 className="font-semibold">Individual student project records</h2>
   {(dashboard?.students||[]).map(row=><article key={row.studentId} className="border rounded-xl p-4 space-y-3">
    <div className="flex flex-wrap justify-between gap-3"><div><b>{row.studentName}</b><p className="text-xs text-slate-500">{row.matricNumber} · Supervisor: {row.supervisor}</p></div><div className="text-sm text-right"><b>{hours(row.verifiedMinutes)} / 135 h</b><p className="text-xs text-slate-500">{hours(row.pendingMinutes)} pending · {hours(row.deficitMinutes)} deficit</p><p className={row.belowMinimum?'text-xs font-semibold text-red-600':'text-xs font-semibold text-green-700'}>{row.belowMinimum?'Below minimum supervision requirement':'135-hour target met'}</p></div></div>
    <div className="h-2 rounded-full bg-slate-100 overflow-hidden"><div className="h-full bg-indigo-600" style={{width:row.completionPercent+'%'}}/></div>
    <button type="button" disabled={journalBusy===row.studentId} onClick={()=>journals[row.studentId]?setJournals(old=>({...old,[row.studentId]:null})):loadJournal(row.studentId)} className="text-sm text-indigo-700 underline disabled:opacity-50">{journalBusy===row.studentId?'Loading journal…':journals[row.studentId]?'Hide student journal':'Review student journal'}</button>
    {journals[row.studentId]&&<div className="rounded-lg bg-slate-50 p-3 space-y-3">
      <p className="text-sm font-semibold">Student-reported project effort: {hours(journals[row.studentId].activeStudySeconds||0)}</p>
      <div><p className="text-xs font-semibold text-slate-500 mb-1">Work sessions</p>{journals[row.studentId].sessions.map(s=><p key={s.id} className="text-sm border-b py-1">{s.task} · {s.category} · {hours(s.activeSeconds)} · {s.status}</p>)}{!journals[row.studentId].sessions.length&&<p className="text-sm text-slate-500">No work sessions recorded.</p>}</div>
      <div><p className="text-xs font-semibold text-slate-500 mb-1">Learning journal entries</p>{journals[row.studentId].entries.map(entry=><div key={entry.id} className="border-b py-2 text-sm space-y-1"><div className="flex justify-between gap-2"><b>{entry.topic}</b><span className="text-xs text-slate-500">{new Date(entry.createdAt).toLocaleString()}</span></div><p className="whitespace-pre-wrap">{entry.whatStudied}</p>{entry.methodUsed&&<p><b>Method:</b> {entry.methodUsed}</p>}{entry.output&&<p><b>Output:</b> {entry.output}</p>}{entry.difficulty&&<p><b>Difficulty:</b> {entry.difficulty}</p>}{entry.nextStep&&<p><b>Next:</b> {entry.nextStep}</p>}</div>)}{!journals[row.studentId].entries.length&&<p className="text-sm text-slate-500">No journal entries recorded.</p>}</div>
    </div>}
    {!isHod&&<div className="grid md:grid-cols-4 gap-2">
      <input type="date" value={forms[row.studentId]?.date||''} onChange={e=>update(row.studentId,'date',e.target.value)} className="border rounded-lg p-2 text-sm"/>
      <select value={forms[row.studentId]?.category||'Individual meeting'} onChange={e=>update(row.studentId,'category',e.target.value)} className="border rounded-lg p-2 text-sm"><option>Individual meeting</option><option>Technical guidance</option><option>Research review</option><option>Code / implementation review</option><option>Writing review</option><option>Presentation preparation</option></select>
      <input type="number" min="1" max="480" value={forms[row.studentId]?.minutes||''} onChange={e=>update(row.studentId,'minutes',e.target.value)} placeholder="Minutes" className="border rounded-lg p-2 text-sm"/>
      <input value={forms[row.studentId]?.notes||''} onChange={e=>update(row.studentId,'notes',e.target.value)} placeholder="What was discussed / reviewed?" className="border rounded-lg p-2 text-sm"/>
      <button disabled={busy===row.studentId} onClick={()=>log(row.studentId)} className="md:col-span-4 justify-self-start rounded-lg bg-indigo-600 text-white px-4 py-2 text-sm disabled:opacity-50">Submit supervision activity for verification</button>
    </div>}
   </article>)}
   {!dashboard?.students?.length&&<p className="text-sm text-slate-500 border rounded-xl p-6">No assigned Final Year Project students found.</p>}
  </section>
  {isHod&&<section className="space-y-3"><h2 className="font-semibold">Pending supervision activity verification</h2>
   {pending.map(item=><article key={item.id} className="border rounded-xl p-4 space-y-2"><div className="flex justify-between gap-3"><div><b>{item.studentName}</b><p className="text-xs text-slate-500">{item.matricNumber} · {item.supervisor} · {item.activityDate}</p></div><b>{hours(item.durationMinutes)}</b></div><p className="text-sm font-medium">{item.category}</p><p className="text-sm whitespace-pre-wrap">{item.notes}</p><input value={notes[item.id]||''} onChange={e=>setNotes(old=>({...old,[item.id]:e.target.value}))} placeholder="Optional verification note (required for rejection)" className="w-full border rounded-lg p-2 text-sm"/><div className="flex gap-2"><button disabled={busy===item.id} onClick={()=>decide(item.id,true)} className="rounded-lg bg-green-700 text-white px-3 py-2 text-sm">Verify hours</button><button disabled={busy===item.id||!(notes[item.id]||'').trim()} onClick={()=>decide(item.id,false)} className="rounded-lg border border-red-300 text-red-700 px-3 py-2 text-sm">Reject entry</button></div></article>)}
   {!pending.length&&<p className="border rounded-xl p-6 text-sm text-slate-500">No pending supervision entries.</p>}
  </section>}
 </div>
}
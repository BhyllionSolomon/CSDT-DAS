import { useEffect, useState } from 'react'
import api from '../services/api'

const categories=['CARRYOVER','REGISTRATION_CHALLENGE','MISSING_COURSE','TIMETABLE_CLASH','POOR_TEST_RESULT','MISSING_RESULT','ATTENDANCE','OTHER']
const label=s=>String(s||'').replaceAll('_',' ').toLowerCase().replace(/\b\w/g,c=>c.toUpperCase())

export default function AdviserStudentMonitoring(){
 const [students,setStudents]=useState([]),[notes,setNotes]=useState([])
 const [studentId,setStudentId]=useState(''),[category,setCategory]=useState('CARRYOVER')
 const [courseCode,setCourseCode]=useState(''),[courseTitle,setCourseTitle]=useState('')
 const [session,setSession]=useState('2026/2027'),[semester,setSemester]=useState('FIRST')
 const [hasChallenge,setHasChallenge]=useState('NO'),[challenge,setChallenge]=useState('')
 const [action,setAction]=useState(''),[note,setNote]=useState(''),[status,setStatus]=useState('OPEN')
 const [error,setError]=useState(''),[busy,setBusy]=useState(false),[search,setSearch]=useState(''),[categoryFilter,setCategoryFilter]=useState('')

 async function load(){
  const [s,n]=await Promise.all([api.get('/adviser-monitoring/students'),api.get('/adviser-monitoring')])
  setStudents(s.data);setNotes(n.data)
 }
 useEffect(()=>{load().catch(e=>setError(e.response?.data?.message||'Unable to load student records.'))},[])

 async function save(e){
  e.preventDefault();setBusy(true);setError('')
  if(!studentId||!courseCode.trim()||!courseTitle.trim()){
   setError('Select a student and enter the carry-over course code and title.');setBusy(false);return
  }
  if(hasChallenge==='YES'&&!challenge.trim()){
   setError('Describe the registration challenge, or select No challenge.');setBusy(false);return
  }
  const details=[
   'COURSE CODE: '+courseCode.trim(),
   'COURSE TITLE: '+courseTitle.trim(),
   'SEMESTER: '+semester,
   'REGISTRATION CHALLENGE: '+(hasChallenge==='YES'?challenge.trim():'None reported'),
   'ACTION / REMARKS: '+(action.trim()||'Not specified'),
   note.trim()?('ADDITIONAL NOTES: '+note.trim()):''
  ].filter(Boolean).join('\\n')
  try{
   await api.post('/adviser-monitoring',{studentId:Number(studentId),category, note:details,status,academicSession:session.trim()||'2026/2027'})
   setCourseCode('');setCourseTitle('');setChallenge('');setAction('');setNote('');setHasChallenge('NO')
   await load()
  }catch(e){setError(e.response?.data?.message||'Could not save the student record.')}
  finally{setBusy(false)}
 }
 async function update(row,next){
  try{await api.put('/adviser-monitoring/'+row.id,{status:next});await load()}
  catch(e){setError(e.response?.data?.message||'Could not update record.')}
 }
 const shown=notes.filter(n=>(!search||n.studentName.toLowerCase().includes(search.toLowerCase())||n.matricNumber.toLowerCase().includes(search.toLowerCase()))&&(!categoryFilter||n.category===categoryFilter))

 return <div className="w-full max-w-none">
  <h1 className="text-2xl font-bold mb-1">Carry-Over & Registration Challenges</h1>
  <p className="theme-text-muted text-sm mb-5">Record each student's carry-over course separately, document registration difficulties and track follow-up. These notes do not change official results or course registrations.</p>
  {error&&<div role="alert" className="p-3 mb-4 rounded-lg bg-red-50 text-red-700 text-sm">{error}</div>}
  <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.4fr)_minmax(20rem,0.9fr)] gap-4 xl:gap-5 items-start">
  <section className="min-w-0 space-y-4">
  <div className="card p-4 flex flex-wrap gap-3">
   <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search by student name or matric number" className="border theme-border rounded-lg px-3 py-2 text-sm flex-1"/>
   <select value={categoryFilter} onChange={e=>setCategoryFilter(e.target.value)} className="border theme-border rounded-lg px-3 py-2 text-sm"><option value="">All records</option>{categories.map(c=><option value={c} key={c}>{label(c)}</option>)}</select>
  </div>
  <div className="space-y-3">
   {shown.map(n=><article key={n.id} className="card p-4">
    <div className="flex flex-wrap justify-between gap-2"><div><p className="font-semibold">{n.studentName} <span className="font-normal theme-text-muted">· {n.matricNumber}</span></p><p className="text-xs theme-text-muted">{n.programme} · {n.level} · {n.academicSession}</p></div><select aria-label="Record follow-up status" value={n.status} onChange={e=>update(n,e.target.value)} className="border theme-border rounded-lg px-2 py-1 text-xs"><option value="OPEN">Open</option><option value="IN_PROGRESS">In progress</option><option value="RESOLVED">Resolved</option></select></div>
    <p className="text-xs font-semibold mt-3" style={{color:'var(--accent)'}}>{label(n.category)}</p>
    <p className="text-sm mt-1 whitespace-pre-wrap">{n.note}</p>
    <p className="text-xs theme-text-muted mt-2">Updated {new Date(n.updatedAt).toLocaleString()}</p>
   </article>)}
   {shown.length===0&&<div className="card p-6 text-sm theme-text-muted text-center">No student course records found.</div>}
  </div>
  </section>
  <aside className="min-w-0 xl:sticky xl:top-4">
  <form onSubmit={save} className="card p-4 space-y-3">
   <h2 className="font-semibold">Record a student course concern</h2>
   <div className="grid sm:grid-cols-2 gap-3">
    <select required value={studentId} onChange={e=>setStudentId(e.target.value)} className="border theme-border rounded-lg px-3 py-2 text-sm"><option value="">Select student</option>{students.map(s=><option key={s.id} value={s.id}>{s.matricNumber} — {s.fullName} ({s.programmeName} · {s.levelName})</option>)}</select>
    <select value={category} onChange={e=>setCategory(e.target.value)} className="border theme-border rounded-lg px-3 py-2 text-sm"><option value="CARRYOVER">Carry-over course</option><option value="REGISTRATION_CHALLENGE">Registration challenge</option><option value="OTHER">Other academic concern</option></select>
    <input required value={courseCode} onChange={e=>setCourseCode(e.target.value.toUpperCase())} placeholder="Course code (e.g. CYB301)" className="border theme-border rounded-lg px-3 py-2 text-sm"/>
    <input required value={courseTitle} onChange={e=>setCourseTitle(e.target.value)} placeholder="Course title" className="border theme-border rounded-lg px-3 py-2 text-sm"/>
    <input required value={session} onChange={e=>setSession(e.target.value)} placeholder="Academic session (e.g. 2026/2027)" className="border theme-border rounded-lg px-3 py-2 text-sm"/>
    <select value={semester} onChange={e=>setSemester(e.target.value)} className="border theme-border rounded-lg px-3 py-2 text-sm"><option value="FIRST">First semester</option><option value="SECOND">Second semester</option></select>
   </div>
   <div className="rounded-lg border theme-border p-3 space-y-2">
    <label className="block text-sm font-medium">Is the student experiencing a registration challenge for this course?</label>
    <select value={hasChallenge} onChange={e=>setHasChallenge(e.target.value)} className="border theme-border rounded-lg px-3 py-2 text-sm"><option value="NO">No challenge reported</option><option value="YES">Yes, there is a challenge</option></select>
    {hasChallenge==='YES'&&<textarea required rows={3} value={challenge} onChange={e=>setChallenge(e.target.value)} placeholder="Describe why the student cannot register this course…" className="w-full border theme-border rounded-lg px-3 py-2 text-sm"/>}
   </div>
   <textarea rows={2} value={action} onChange={e=>setAction(e.target.value)} placeholder="Action taken / remarks / next step" className="w-full border theme-border rounded-lg px-3 py-2 text-sm"/>
   <textarea rows={2} value={note} onChange={e=>setNote(e.target.value)} placeholder="Additional notes (optional)" className="w-full border theme-border rounded-lg px-3 py-2 text-sm"/>
   <div className="flex flex-wrap justify-between items-center gap-3"><span className="text-xs theme-text-muted">Each course is saved as a separate record. Updating its status does not alter academic records.</span><button disabled={busy||!studentId||!courseCode.trim()||!courseTitle.trim()} className="accent-gradient text-white rounded-lg px-4 py-2 text-sm disabled:opacity-50">{busy?'Saving…':'Save course record'}</button></div>
  </form>
  </aside>
  </div>
 </div>
}
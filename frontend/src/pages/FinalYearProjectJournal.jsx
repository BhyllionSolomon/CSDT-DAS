import { useEffect, useState } from 'react'
import api from '../services/api'

const format = seconds => {
    const h = Math.floor((seconds || 0) / 3600), m = Math.floor(((seconds || 0) % 3600) / 60), s = (seconds || 0) % 60
    return [h,m,s].map(n => String(n).padStart(2,'0')).join(':')
}
export default function FinalYearProjectJournal() {
    const [data,setData]=useState({sessions:[],entries:[],activeStudySeconds:0})
    const [category,setCategory]=useState('Literature review')
    const [task,setTask]=useState('')
    const [topic,setTopic]=useState('')
    const [whatStudied,setWhatStudied]=useState('')
    const [methodUsed,setMethodUsed]=useState('')
    const [output,setOutput]=useState('')
    const [difficulty,setDifficulty]=useState('')
    const [nextStep,setNextStep]=useState('')
    const [error,setError]=useState('')
    const [notice,setNotice]=useState('')
    const [busy,setBusy]=useState(false)
    const [tick,setTick]=useState(0)
    async function load(){try{const {data}=await api.get('/final-year-project/journal/mine');setData(data)}catch(e){setError(e.response?.data?.message||'The journal is not available. Confirm your student account is activated and a project supervisor is allocated.')}}
    useEffect(()=>{load()},[])
    useEffect(()=>{const id=window.setInterval(()=>setTick(v=>v+1),1000);return()=>window.clearInterval(id)},[])
    const active=data.sessions.find(s=>s.status==='ACTIVE')
    const paused=data.sessions.find(s=>s.status==='PAUSED')
    const shown=active?active.activeSeconds+tick:paused?.activeSeconds||0
    async function action(path,body={}){setBusy(true);setError('');setNotice('');try{await api.post('/final-year-project/journal/'+path,body);await load();setNotice('Saved.')}catch(e){setError(e.response?.data?.message||'The action could not be completed.')}finally{setBusy(false)}}
    useEffect(()=>{
        if(!active)return
        const heartbeatId=window.setInterval(()=>{
            api.post('/final-year-project/journal/sessions/'+active.id+'/heartbeat').catch(()=>{})
        },30000)
        return()=>window.clearInterval(heartbeatId)
    },[active?.id])

    useEffect(()=>{
        if(!active)return
        let idleTimer
        const reset=()=>{
            window.clearTimeout(idleTimer)
            idleTimer=window.setTimeout(async()=>{
                await action('sessions/'+active.id+'/pause')
                setNotice('The timer was automatically paused after five minutes without activity. Resume when you continue working.')
            },5*60*1000)
        }
        const events=['mousemove','mousedown','keydown','scroll','touchstart']
        events.forEach(name=>window.addEventListener(name,reset,{passive:true}))
        reset()
        return()=>{window.clearTimeout(idleTimer);events.forEach(name=>window.removeEventListener(name,reset))}
    },[active?.id])

    async function start(e){e.preventDefault();await action('sessions/start',{category,task});setTask('')}
    async function saveEntry(e){e.preventDefault();if(!active&&!paused){setError('Start a work session before adding a journal entry.');return}
        const session=active||paused
        await action('sessions/'+session.id+'/entries',{topic,whatStudied,methodUsed,output,difficulty,nextStep})
        setTopic('');setWhatStudied('');setMethodUsed('');setOutput('');setDifficulty('');setNextStep('')
    }
    return <div className="max-w-5xl mx-auto p-4 md:p-6 space-y-6">
        <header className="space-y-2"><p className="text-sm font-semibold text-indigo-600">CSDT-DAS / Final Year Project</p><div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-bold mt-1">Project Journal & Study Time</h1><button type="button" onClick={()=>window.print()} className="print:hidden rounded-lg border px-3 py-2 text-sm">Print / Save report</button></div><p className="text-sm text-slate-600 mt-2">Record the work you actually do, what you learn, the results you obtain and what you will do next. Only active timer intervals count. The timer automatically pauses after five minutes without activity.</p><p className="text-sm font-semibold">Total recorded project effort: {format(data.activeStudySeconds)}</p></header>
        {error&&<div role="alert" className="bg-red-50 text-red-700 rounded-lg p-3 text-sm">{error}</div>}
        {notice&&<div role="status" className="bg-green-50 text-green-700 rounded-lg p-3 text-sm">{notice}</div>}
        <section className="border rounded-xl p-5 space-y-4 print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm text-slate-500">Current work session</p><p className="text-3xl font-mono font-bold">{format(shown)}</p></div><span className="text-sm font-semibold">{active?'ACTIVE':paused?'PAUSED':'NOT STARTED'}</span></div>
            {!active&&!paused&&<form onSubmit={start} className="grid md:grid-cols-2 gap-3">
                <select value={category} onChange={e=>setCategory(e.target.value)} className="border rounded-lg p-2 text-sm"><option>Literature review</option><option>Research methodology</option><option>Programming / implementation</option><option>Data collection</option><option>Data analysis</option><option>Writing</option><option>Testing / evaluation</option><option>Other project work</option></select>
                <input value={task} onChange={e=>setTask(e.target.value)} required maxLength={300} placeholder="What are you working on?" className="border rounded-lg p-2 text-sm"/>
                <button disabled={busy} className="md:col-span-2 rounded-lg bg-indigo-600 text-white px-4 py-2 text-sm font-semibold disabled:opacity-50">Start work session</button>
            </form>}
            {active&&<div className="flex gap-2"><button disabled={busy} onClick={()=>action('sessions/'+active.id+'/pause')} className="rounded-lg border px-4 py-2 text-sm">Pause</button><button disabled={busy} onClick={()=>action('sessions/'+active.id+'/end')} className="rounded-lg bg-indigo-600 text-white px-4 py-2 text-sm">End session</button></div>}
            {paused&&<div className="flex gap-2"><button disabled={busy} onClick={()=>action('sessions/'+paused.id+'/resume')} className="rounded-lg bg-indigo-600 text-white px-4 py-2 text-sm">Resume</button><button disabled={busy} onClick={()=>action('sessions/'+paused.id+'/end')} className="rounded-lg border px-4 py-2 text-sm">End session</button></div>}
            <p className="text-xs text-slate-500">Keep the timer running only while you are actively working. Pause it when you stop. Do not leave it running unattended.</p>
        </section>
        <form onSubmit={saveEntry} className="border rounded-xl p-5 space-y-3 print:hidden">
            <h2 className="font-semibold">Add a learning journal entry</h2>
            <input value={topic} onChange={e=>setTopic(e.target.value)} required maxLength={200} placeholder="Topic or specific task" className="w-full border rounded-lg p-2 text-sm"/>
            <textarea value={whatStudied} onChange={e=>setWhatStudied(e.target.value)} required maxLength={4000} rows={4} placeholder="What did you study, implement or investigate? Explain in your own words." className="w-full border rounded-lg p-2 text-sm"/>
            <textarea value={methodUsed} onChange={e=>setMethodUsed(e.target.value)} maxLength={2000} rows={2} placeholder="Method, tools, code, calculations or sources used" className="w-full border rounded-lg p-2 text-sm"/>
            <textarea value={output} onChange={e=>setOutput(e.target.value)} maxLength={3000} rows={2} placeholder="What result, output or evidence did you produce?" className="w-full border rounded-lg p-2 text-sm"/>
            <textarea value={difficulty} onChange={e=>setDifficulty(e.target.value)} maxLength={2000} rows={2} placeholder="What difficulty did you encounter?" className="w-full border rounded-lg p-2 text-sm"/>
            <textarea value={nextStep} onChange={e=>setNextStep(e.target.value)} maxLength={1000} rows={2} placeholder="What is your next action?" className="w-full border rounded-lg p-2 text-sm"/>
            <button disabled={busy||(!active&&!paused)} className="rounded-lg bg-indigo-600 text-white px-4 py-2 text-sm disabled:opacity-50">Save journal entry</button>
        </form>
        <section className="space-y-3"><h2 className="font-semibold">Work sessions</h2>{data.sessions.map(s=><article key={s.id} className="border rounded-lg p-3 flex flex-wrap justify-between gap-2 text-sm"><div><b>{s.task}</b><p className="text-slate-500">{s.category} · {new Date(s.startedAt).toLocaleString()} · {s.status}</p></div><b className="font-mono">{format(s.activeSeconds)}</b></article>)}</section>
        <section className="space-y-3"><h2 className="font-semibold">Journal history</h2>{data.entries.map(e=><article key={e.id} className="border rounded-lg p-4 space-y-2"><div className="flex justify-between gap-3"><b>{e.topic}</b><span className="text-xs text-slate-500">{new Date(e.createdAt).toLocaleString()}</span></div><p className="text-sm whitespace-pre-wrap">{e.whatStudied}</p>{e.methodUsed&&<p className="text-sm"><b>Method:</b> {e.methodUsed}</p>}{e.output&&<p className="text-sm"><b>Output:</b> {e.output}</p>}{e.difficulty&&<p className="text-sm"><b>Difficulty:</b> {e.difficulty}</p>}{e.nextStep&&<p className="text-sm"><b>Next:</b> {e.nextStep}</p>}</article>)}</section>
    </div>
}
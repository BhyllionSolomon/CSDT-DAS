import { useEffect, useRef, useState } from 'react'
import { Camera, CameraOff, Mic, MicOff, MonitorUp, PhoneOff, Users, X, FileUp, ChevronLeft, ChevronRight, VolumeX, Copy, Search, Send, Check } from 'lucide-react'
import { Room, RoomEvent, Track } from 'livekit-client'
import { createProjectMeetingToken, createMeetingInvitation, muteProjectMeetingParticipant } from '../services/projectSuiteService'
import api from '../services/api'

const errorOf = (e) => e.response?.data?.message || e.message || 'The meeting action could not be completed.'
const mediaPermissionError = (e, device) => {
    if (['NotAllowedError', 'PermissionDeniedError', 'SecurityError'].includes(e?.name) || /permission denied|notallowederror|permissiondismissed/i.test(e?.message || '')) {
        return `CSDT-DAS is connected, but Windows has blocked access to your ${device}. Open Windows Settings → Privacy & security → ${device === 'camera' ? 'Camera' : 'Microphone'}, turn on device access and “Let desktop apps access…”, then close and reopen the CSDT-DAS app and try again. If access is already enabled, check the app's camera/microphone permission in the browser used to install CSDT-DAS.`
    }
    return errorOf(e)
}

function MediaTrack({ track, muted = false, video = true }) {
    const host = useRef(null)
    useEffect(() => {
        if (!track || !host.current) return undefined
        const element = track.attach()
        element.autoplay = true
        element.playsInline = true
        if (element instanceof HTMLMediaElement) element.muted = muted
        element.className = video ? 'block w-full h-full object-contain rounded-xl bg-black' : 'hidden'
        element.style.width = '100%'
        element.style.height = '100%'
        host.current.appendChild(element)
        if (video) element.play?.().catch(() => {})
        return () => {
            track.detach(element)
            element.remove()
        }
    }, [track, muted, video])
    return <div ref={host} className={video ? 'w-full h-full min-h-0' : 'hidden'} />
}

export default function ProjectMeeting({ sessionId, supervisorId, mode = 'VIDEO', invitationCode, onClose }) {
    const [room, setRoom] = useState(null)
    const [status, setStatus] = useState('Connecting securely…')
    const [error, setError] = useState('')
    const [micOn, setMicOn] = useState(false)
    const [cameraOn, setCameraOn] = useState(false)
    const [sharing, setSharing] = useState(false)
    const [remoteTracks, setRemoteTracks] = useState([])
    const [localCamera, setLocalCamera] = useState(null)
    const [localScreen, setLocalScreen] = useState(null)
    const [participants, setParticipants] = useState([])
    const [canModerate, setCanModerate] = useState(false)
    const [mutingIdentity, setMutingIdentity] = useState('')
    const [inviteCopied, setInviteCopied] = useState(false)
    const [generatedInvitationCode, setGeneratedInvitationCode] = useState('')
    const [peopleQuery, setPeopleQuery] = useState('')
    const [people, setPeople] = useState([])
    const [selectedPeople, setSelectedPeople] = useState([])
    const [invitedPeople, setInvitedPeople] = useState([])
    const [sendingInvites, setSendingInvites] = useState(false)
    const [inviteNotice, setInviteNotice] = useState('')
    const [presentation, setPresentation] = useState(null)
    const [slideIndex, setSlideIndex] = useState(0)
    const [loadingSlides, setLoadingSlides] = useState(false)
    const roomRef = useRef(null)
    const presentationRef = useRef(null)
    const presentationCanvasRef = useRef(null)
    const presentationCanvasHostRef = useRef(null)
    const presentationStreamRef = useRef(null)
    const presentationTrackRef = useRef(null)
    const fileInputRef = useRef(null)
    const joinedRecipientIdsRef = useRef(new Set())
    const missedCallSentRef = useRef(false)

    useEffect(() => {
        if (!presentation || !presentationCanvasRef.current || !presentationCanvasHostRef.current) return
        const canvas = presentationCanvasRef.current
        // Preserve the slide's intrinsic aspect ratio and fit the complete slide
        // inside the available stage without stretching or cropping.
        canvas.style.width = 'auto'
        canvas.style.height = 'auto'
        canvas.style.maxWidth = '100%'
        canvas.style.maxHeight = '100%'
        canvas.style.objectFit = 'contain'
        canvas.style.display = 'block'
        canvas.style.flex = '0 1 auto'
        presentationCanvasHostRef.current.replaceChildren(canvas)
    }, [presentation])

    useEffect(() => {
        let active = true
        let currentRoom
        async function connect() {
            try {
                // Always create an invitation for a host-started room, even if the
                // page that opened this component did not pass one through.
                let activeInvitation = invitationCode || generatedInvitationCode
                if (!activeInvitation) {
                    const invitation = await createMeetingInvitation(sessionId, mode)
                    activeInvitation = invitation?.invitationCode || invitation?.code || ''
                    if (!activeInvitation) throw new Error('CSDT-DAS could not create the meeting invitation link. Please try again.')
                    if (active) setGeneratedInvitationCode(activeInvitation)
                }
                if (!active) return
                const credentials = await createProjectMeetingToken(sessionId, mode, supervisorId, activeInvitation)
                if (!active) return
                currentRoom = new Room({ adaptiveStream: true, dynacast: true })
                roomRef.current = currentRoom
                const refreshParticipants = () => {
                    const currentParticipants = Array.from(currentRoom.remoteParticipants.values())
                    currentParticipants.forEach(participant => joinedRecipientIdsRef.current.add(String(participant.identity)))
                    if (active) setParticipants(currentParticipants)
                }

                currentRoom.on(RoomEvent.TrackSubscribed, (track, publication, participant) => {
                    if (!active) return
                    const source = publication.source || track.source || Track.Source.Unknown
                    const trackName = publication.trackName || track.name || ''
                    setRemoteTracks(items => [...items.filter(x => x.track.sid !== track.sid), { track, participant, source, trackName }])
                    refreshParticipants()
                })
                currentRoom.on(RoomEvent.TrackUnsubscribed, (track) => {
                    if (!active) return
                    setRemoteTracks(items => items.filter(x => x.track.sid !== track.sid))
                    refreshParticipants()
                })
                currentRoom.on(RoomEvent.ParticipantConnected, refreshParticipants)
                currentRoom.on(RoomEvent.ParticipantDisconnected, refreshParticipants)
                currentRoom.on(RoomEvent.TrackPublished, refreshParticipants)
                currentRoom.on(RoomEvent.TrackUnpublished, refreshParticipants)
                currentRoom.on(RoomEvent.TrackMuted, refreshParticipants)
                currentRoom.on(RoomEvent.TrackUnmuted, refreshParticipants)
                currentRoom.on(RoomEvent.LocalTrackPublished, (publication) => {
                    if (publication.source === Track.Source.Camera && publication.track) setLocalCamera(publication.track)
                    if (publication.source === Track.Source.ScreenShare && publication.track) setLocalScreen(publication.track)
                })
                currentRoom.on(RoomEvent.LocalTrackUnpublished, (publication) => {
                    if (publication.source === Track.Source.Camera) setLocalCamera(null)
                    if (publication.source === Track.Source.ScreenShare && !presentationTrackRef.current) setLocalScreen(null)
                })
                currentRoom.on(RoomEvent.Disconnected, () => {
                    if (active) setStatus('Meeting ended')
                })

                await currentRoom.connect(credentials.serverUrl, credentials.token)
                if (!active) { currentRoom.disconnect(); return }
                setCanModerate(Boolean(credentials.moderator))
                setParticipants(Array.from(currentRoom.remoteParticipants.values()))
                setStatus('Connected')
                setRoom(currentRoom)
            } catch (e) {
                if (active) { setError(errorOf(e)); setStatus('Unable to connect') }
                currentRoom?.disconnect()
            }
        }
        connect()
        return () => {
            active = false
            presentationTrackRef.current?.stop?.()
            presentationStreamRef.current?.getTracks().forEach(track => track.stop())
            if (presentationRef.current?.renderer) presentationRef.current.renderer.destroy()
            if (presentationRef.current?.document?.destroy) presentationRef.current.document.destroy()
            currentRoom?.disconnect()
            roomRef.current = null
        }
    }, [sessionId, mode, supervisorId, invitationCode])

    async function toggleMic() {
        try {
            const next = !micOn
            await roomRef.current?.localParticipant.setMicrophoneEnabled(next)
            setMicOn(next)
        } catch (e) { setError(mediaPermissionError(e, 'microphone')) }
    }

    async function toggleCamera() {
        try {
            const next = !cameraOn
            await roomRef.current?.localParticipant.setCameraEnabled(next)
            setCameraOn(next)
            if (!next) setLocalCamera(null)
            else {
                const publication = roomRef.current?.localParticipant.getTrackPublication(Track.Source.Camera)
                if (publication?.track) setLocalCamera(publication.track)
            }
        } catch (e) { setError(mediaPermissionError(e, 'camera')) }
    }

    async function toggleShare() {
        try {
            if (presentationTrackRef.current) {
                await stopPresentation()
                return
            }
            const next = !sharing
            await roomRef.current?.localParticipant.setScreenShareEnabled(next)
            setSharing(next)
            if (!next) setLocalScreen(null)
        } catch (e) { setError(errorOf(e)) }
    }

    async function renderSlide(index, source = presentationRef.current) {
        const canvas = presentationCanvasRef.current
        if (!canvas || !source) return
        if (source.kind === 'pptx') {
            await source.renderer.renderSlide(index, canvas, 1280)
        } else {
            const page = await source.document.getPage(index + 1)
            const base = page.getViewport({ scale: 1 })
            const viewport = page.getViewport({ scale: 1280 / base.width })
            canvas.width = Math.round(viewport.width)
            canvas.height = Math.round(viewport.height)
            const context = canvas.getContext('2d')
            await page.render({ canvasContext: context, viewport }).promise
        }
    }

    async function startPresentation(file) {
        if (!file || !roomRef.current) return
        const extension = file.name.split('.').pop()?.toLowerCase()
        if (!['pdf', 'pptx'].includes(extension)) {
            setError('Please choose a PDF or PowerPoint (.pptx) presentation.')
            return
        }
        if (file.size > 25 * 1024 * 1024) {
            setError('The presentation must be 25 MB or smaller.')
            return
        }
        if (remoteScreenTracks.length > 0) {
            setError('Another participant is presenting. Wait until they stop sharing before starting your slides.')
            return
        }
        setLoadingSlides(true)
        setError('')
        setStatus('Preparing presentation…')
        try {
            await stopPresentation()
            if (sharing) {
                await roomRef.current.localParticipant.setScreenShareEnabled(false)
                setSharing(false)
            }
            const canvas = document.createElement('canvas')
            canvas.width = 1280
            canvas.height = 720
            presentationCanvasRef.current = canvas
            canvas.className = 'block max-w-full max-h-full object-contain bg-black'
            canvas.setAttribute('aria-label', 'Live slide presentation')
            let source
            if (extension === 'pptx') {
                setStatus('Loading PowerPoint…')
                const { PptxRenderer } = await import('pptx-browser')
                const renderer = new PptxRenderer()
                await renderer.load(file)
                if (!renderer.slideCount) throw new Error('No slides were found in this PowerPoint file.')
                source = { kind: 'pptx', renderer, slideCount: renderer.slideCount }
            } else {
                setStatus('Loading PDF…')
                // Load PDF.js, its worker URL, and the file bytes concurrently. The
                // previous sequential imports delayed the first visible slide on phones.
                const [pdfjs, worker, fileData] = await Promise.all([
                    import('pdfjs-dist'),
                    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
                    file.arrayBuffer()
                ])
                pdfjs.GlobalWorkerOptions.workerSrc = worker.default
                const task = pdfjs.getDocument({ data: fileData })
                const document = await task.promise
                source = { kind: 'pdf', document, slideCount: document.numPages }
            }
            presentationRef.current = source
            setStatus('Rendering first slide…')
            await renderSlide(0, source)
            if (!canvas.width || !canvas.height) throw new Error('The first slide could not be rendered. Please try exporting the presentation as PDF.')
            if (presentationCanvasHostRef.current) presentationCanvasHostRef.current.replaceChildren(canvas)
            setStatus('Starting live slide stream…')
            const stream = canvas.captureStream(15)
            const videoTrack = stream.getVideoTracks()[0]
            const publication = await roomRef.current.localParticipant.publishTrack(videoTrack, {
                source: Track.Source.ScreenShare,
                name: file.name
            })
            presentationStreamRef.current = stream
            presentationTrackRef.current = publication.track
            setLocalScreen(publication.track)
            setPresentation({ name: file.name, slideCount: source.slideCount })
            setSlideIndex(0)
            setSharing(true)
        } catch (e) {
            await stopPresentation()
            setError(errorOf(e))
        } finally {
            setLoadingSlides(false)
            if (fileInputRef.current) fileInputRef.current.value = ''
            if (roomRef.current) setStatus('Connected')
        }
    }

    async function changeSlide(nextIndex) {
        if (!presentationRef.current) return
        const bounded = Math.max(0, Math.min(presentationRef.current.slideCount - 1, nextIndex))
        try {
            await renderSlide(bounded)
            setSlideIndex(bounded)
        } catch (e) { setError(errorOf(e)) }
    }

    async function stopPresentation() {
        const track = presentationTrackRef.current
        if (track && roomRef.current) {
            try { await roomRef.current.localParticipant.unpublishTrack(track) } catch { /* room may already be closed */ }
        }
        presentationTrackRef.current?.stop?.()
        presentationStreamRef.current?.getTracks().forEach(trackItem => trackItem.stop())
        presentationTrackRef.current = null
        presentationStreamRef.current = null
        if (presentationRef.current?.renderer) presentationRef.current.renderer.destroy()
        if (presentationRef.current?.document?.destroy) await presentationRef.current.document.destroy()
        presentationRef.current = null
        presentationCanvasRef.current?.remove?.()
        presentationCanvasRef.current = null
        if (presentationCanvasHostRef.current) presentationCanvasHostRef.current.replaceChildren()
        setPresentation(null)
        setSlideIndex(0)
        setLocalScreen(null)
        setSharing(false)
    }

    async function muteParticipant(participant) {
        const microphone = Array.from(participant.trackPublications.values())
            .find(publication => publication.source === Track.Source.Microphone && publication.trackSid)
        if (!microphone || !canModerate) return
        setMutingIdentity(participant.identity)
        setError('')
        try {
            await muteProjectMeetingParticipant(sessionId, supervisorId, participant.identity, microphone.trackSid)
        } catch (e) { setError(errorOf(e)) }
        finally { setMutingIdentity('') }
    }

    async function leave() {
        if (!missedCallSentRef.current && invitedPeople.length && invitationLink) {
            missedCallSentRef.current = true
            const missed = invitedPeople.filter(person => !joinedRecipientIdsRef.current.has(String(person.id)))
            await Promise.allSettled(missed.map(person => api.post('/messages/direct', {
                recipientId: person.id,
                content: `You missed a ${mode === 'AUDIO' ? 'audio' : 'video'} call. The caller has ended the meeting. Return the call by joining here: ${invitationLink}`
            })))
        }
        await stopPresentation()
        roomRef.current?.disconnect()
        onClose?.()
    }

    const isScreenPresentation = item => {
        const source = String(item.source || '').toLowerCase().replace(/[^a-z]/g, '')
        const name = String(item.trackName || '').toLowerCase()
        return source.includes('screenshare') || /\.(pdf|pptx)$/.test(name)
    }
    const remoteScreenTracks = remoteTracks.filter(x => x.track.kind === Track.Kind.Video && isScreenPresentation(x))
    const remoteCameraTracks = remoteTracks.filter(x => x.track.kind === Track.Kind.Video && x.source !== Track.Source.ScreenShare)
    const remoteAudioTracks = remoteTracks.filter(x => x.track.kind === Track.Kind.Audio)

    const effectiveInvitationCode = invitationCode || generatedInvitationCode
    const invitationLink = effectiveInvitationCode
        ? `${window.location.origin}/online-meeting?invite=${encodeURIComponent(effectiveInvitationCode)}&mode=${mode}`
        : ''

    useEffect(() => {
        let live = true
        const query = peopleQuery.trim()
        if (query.length < 2) { setPeople([]); return () => { live = false } }
        const timer = window.setTimeout(() => {
            api.get('/messages/direct/search', { params: { q: query } })
                .then(response => { if (live) setPeople(response.data || []) })
                .catch(() => { if (live) setError('Unable to search the CSDT-DAS user directory.') })
        }, 250)
        return () => { live = false; window.clearTimeout(timer) }
    }, [peopleQuery])

    function toggleInviteRecipient(person) {
        setSelectedPeople(current => current.some(item => item.id === person.id)
            ? current.filter(item => item.id !== person.id)
            : [...current, person])
    }

    async function sendMeetingInvitations() {
        if (!invitationLink || !selectedPeople.length) return
        setSendingInvites(true)
        setInviteNotice('')
        const content = `You are invited to join my CSDT-DAS online meeting.\\n\\nJoin Meeting: ${invitationLink}\\n\\nOpen this link while signed in to CSDT-DAS to join the same ${mode === 'AUDIO' ? 'audio' : 'video'} meeting.`
        const results = await Promise.allSettled(selectedPeople.map(person =>
            api.post('/messages/direct', { recipientId: person.id, content })
        ))
        const sent = results.filter(result => result.status === 'fulfilled').length
        const failed = results.length - sent
        setInviteNotice(`${sent} invitation${sent === 1 ? '' : 's'} sent${failed ? `; ${failed} failed` : ''}.`)
        if (sent) {
            const delivered = selectedPeople.filter((person, index) => results[index]?.status === 'fulfilled')
            setInvitedPeople(current => [...current.filter(person => !delivered.some(item => item.id === person.id)), ...delivered])
            setSelectedPeople(current => current.filter(person =>
                results.some((result, index) => result.status === 'rejected' && selectedPeople[index]?.id === person.id)
            ))
        }
        setSendingInvites(false)
    }

    async function copyInvite() {
        if (!invitationLink) return
        try {
            await navigator.clipboard.writeText(invitationLink)
            setInviteCopied(true)
            window.setTimeout(() => setInviteCopied(false), 2500)
        } catch { setError('Copy was blocked. Select and copy the invitation link shown below.') }
    }

    return <div className="fixed inset-0 z-[70] bg-slate-950 text-white flex flex-col">
        <header className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/10">
            <div className="min-w-0">
                <p className="font-semibold">CSDT-DAS {mode === 'AUDIO' ? 'Audio' : 'Video'} Conference</p>
                <p className="text-xs text-slate-300">{status} · {participants.length + 1} participant(s)</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">{effectiveInvitationCode && <button onClick={copyInvite} className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 px-3 py-2 text-xs font-medium"><Copy size={14}/>{inviteCopied ? 'Link copied' : 'Copy invite link'}</button>}<button onClick={leave} className="rounded-lg p-2 hover:bg-white/10" aria-label="Close meeting"><X size={19}/></button></div>
        </header>

        {error && <div className="mx-4 mt-3 rounded-lg bg-red-950 border border-red-800 p-3 text-sm text-red-200">{error}</div>}

        <main className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5"><div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(210px,260px)_minmax(280px,340px)] gap-4 items-start">
            <section className="w-full lg:col-start-3 lg:row-start-1 rounded-xl border border-emerald-500/40 bg-emerald-950/50 p-3 sm:p-4 space-y-2">
                <p className="text-sm font-semibold text-emerald-200">Share this meeting link</p>
                {invitationLink ? <>
                    <div className="flex flex-col sm:flex-row gap-2">
                        <input aria-label="Meeting invitation link" readOnly value={invitationLink} onFocus={event => event.currentTarget.select()} className="min-w-0 flex-1 rounded-lg border border-white/20 bg-slate-950 px-3 py-2 text-xs text-white"/>
                        <button type="button" onClick={copyInvite} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 px-4 py-2 text-sm font-semibold"><Copy size={15}/>{inviteCopied ? 'Copied' : 'Copy link'}</button>
                    </div>
                    <p className="text-xs text-emerald-100/80">Send this link to CSDT-DAS users to join this meeting.</p>
                    <div className="border-t border-white/15 pt-3 space-y-2">
                        <p className="text-sm font-semibold text-emerald-100">Find a recipient</p>
                        <div className="relative">
                            <Search size={17} className="absolute left-3 top-3 text-slate-400"/>
                            <input value={peopleQuery} onChange={event => setPeopleQuery(event.target.value)} placeholder="Search by name, username or matric number" className="w-full rounded-lg border border-white/20 bg-slate-950 text-white pl-10 pr-3 py-2 text-sm"/>
                        </div>
                        {peopleQuery.trim().length >= 2 && <div className="max-h-44 overflow-y-auto rounded-lg border border-white/15 divide-y divide-white/10">
                            {people.map(person => <button type="button" key={person.id} onClick={() => toggleInviteRecipient(person)} className="w-full flex items-center justify-between gap-3 p-3 text-left hover:bg-white/5">
                                <span className="min-w-0"><span className="block text-sm font-medium truncate">{person.fullName}</span><span className="block text-xs text-slate-300">{person.role}{person.matricNumber ? ' · ' + person.matricNumber : ''}</span></span>
                                {selectedPeople.some(item => item.id === person.id) ? <Check size={18} className="text-emerald-400"/> : <span className="text-xs text-slate-300">Select</span>}
                            </button>)}
                            {!people.length && <p className="p-3 text-sm text-slate-300">No matching users found.</p>}
                        </div>}
                        {selectedPeople.length > 0 && <div className="flex flex-wrap gap-2">{selectedPeople.map(person => <span key={person.id} className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-xs">{person.fullName}<button type="button" onClick={() => toggleInviteRecipient(person)} aria-label={'Remove '+person.fullName}><X size={13}/></button></span>)}</div>}
                        <button type="button" disabled={!selectedPeople.length || sendingInvites} onClick={sendMeetingInvitations} className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 px-4 py-2 text-sm font-semibold disabled:opacity-50"><Send size={15}/>{sendingInvites ? 'Sending…' : `Send meeting link${selectedPeople.length > 1 ? 's' : ''}`}</button>
                        {inviteNotice && <p role="status" className="rounded-lg bg-emerald-900/70 border border-emerald-500/30 p-2 text-sm text-emerald-100">{inviteNotice}</p>}
                        {invitedPeople.length > 0 && <div className="space-y-2 border-t border-white/15 pt-3">
                            <p className="text-xs font-semibold text-emerald-100">Invitation status</p>
                            {invitedPeople.map(person => <div key={person.id} className="flex items-center justify-between gap-2 text-xs">
                                <span className="truncate">{person.fullName}</span><span className="shrink-0 inline-flex items-center gap-1 text-emerald-300"><Check size={13}/> Link sent</span>
                            </div>)}
                            <p className="text-[11px] text-slate-300">Sent to their CSDT-DAS inbox. This does not confirm they have opened it.</p>
                        </div>}
                    </div>
                </> : <p className="text-sm text-amber-200">Invitation link was not returned. Close this room and start the meeting again. If it happens again, report it to the administrator.</p>}
            </section>
            {mode === 'VIDEO' ? <>
                <div className="lg:col-start-1 lg:row-start-1 min-w-0 grid grid-cols-1 gap-3 items-start">
                    <aside className="min-w-0 grid grid-cols-2 gap-3">
                        <section className="relative h-36 sm:h-44 lg:aspect-video lg:h-auto rounded-xl bg-slate-900 overflow-hidden">
                            {localCamera ? <MediaTrack track={localCamera} muted/> : <div className="h-full flex items-center justify-center text-slate-300 text-sm">Your camera is off</div>}
                            <span className="absolute bottom-2 left-2 text-xs bg-black/60 rounded-md px-2 py-1">You</span>
                        </section>
                        {remoteCameraTracks.map(({ track, participant }) => <section key={track.sid} className="relative h-36 sm:h-44 lg:aspect-video lg:h-auto rounded-xl bg-slate-900 overflow-hidden">
                            <MediaTrack track={track}/>
                            <span className="absolute bottom-2 left-2 text-xs bg-black/60 rounded-md px-2 py-1">{participant.name || participant.identity}</span>
                        </section>)}
                    </aside>
                    <div className="min-w-0 w-full">
                        {remoteScreenTracks.map(({ track, participant }) => <section key={track.sid} className="relative w-full h-[58vh] min-h-[260px] max-h-[900px] rounded-xl bg-black overflow-hidden">
                            <MediaTrack track={track}/>
                            <span className="absolute bottom-2 left-2 text-xs bg-black/70 rounded-md px-2 py-1">{participant.name || participant.identity} · presenting</span>
                        </section>)}
                        {!presentation && remoteScreenTracks.length === 0 && <section className="w-full min-h-[260px] h-[42vh] lg:h-[65vh] max-h-[900px] rounded-xl bg-slate-900 border border-white/10 flex flex-col items-center justify-center text-center p-6">
                            <div className="rounded-full bg-slate-800 p-4 mb-4"><Users size={30} className="text-slate-300"/></div>
                            <p className="font-semibold text-lg">Your meeting is ready</p>
                            <p className="text-sm text-slate-300 mt-2 max-w-lg">Turn on your camera, share the meeting invitation with anyone you want to join, or select Present slides to display a PDF or PowerPoint presentation here.</p>
                            {!cameraOn && <p className="text-xs text-slate-400 mt-3">Your camera is currently off. You can join the meeting without enabling it.</p>}
                        </section>}
                        {presentation && <section className="relative w-full h-[58vh] min-h-[260px] lg:h-[65vh] max-h-[900px] rounded-xl bg-black overflow-hidden ring-1 ring-white/15">
                            <div ref={presentationCanvasHostRef} className="w-full h-full min-w-0 flex items-center justify-center"/>
                            <span className="absolute bottom-2 left-2 text-xs bg-black/70 rounded-md px-2 py-1 pointer-events-none">You · presenting slides</span>
                        </section>}
                    </div>
                </div>
            </> : <div className="max-w-xl mx-auto mt-10 rounded-2xl bg-slate-900 p-6">
                <div className="flex items-center gap-3 mb-4"><Users/><span className="font-semibold">People in this meeting</span></div>
                <p className="text-sm text-slate-300">You</p>
                {participants.map(p => <p key={p.identity} className="text-sm text-slate-300 mt-2">{p.name || p.identity}</p>)}
            </div>}
            {remoteAudioTracks.map(({ track }) => <MediaTrack key={track.sid} track={track} video={false}/>)}

            <section className="lg:col-start-2 lg:row-start-1 rounded-xl bg-slate-900 border border-white/10 p-3">
                <div className="flex items-center gap-2 mb-3 text-sm font-semibold"><Users size={16}/> People in this meeting</div>
                <div className="divide-y divide-white/10">
                    <div className="py-2 text-sm">You</div>
                    {participants.map(participant => {
                        const microphone = Array.from(participant.trackPublications.values())
                            .find(publication => publication.source === Track.Source.Microphone)
                        return <div key={participant.identity} className="flex items-center justify-between gap-2 py-2 text-sm">
                            <span className="min-w-0 truncate">{participant.name || participant.identity}</span>
                            {canModerate && microphone && <button onClick={() => muteParticipant(participant)}
                                disabled={Boolean(mutingIdentity) || microphone.isMuted}
                                className="shrink-0 flex items-center gap-1 rounded-lg px-2 py-1.5 bg-amber-700 hover:bg-amber-600 disabled:opacity-50 text-xs">
                                <VolumeX size={13}/>{mutingIdentity === participant.identity ? 'Muting…' : microphone.isMuted ? 'Muted' : 'Mute'}
                            </button>}
                        </div>
                    })}
                </div>
                {participants.length === 0 && <p className="text-xs text-slate-400 mt-2">No one else has joined yet.</p>}
            </section>
            </div>
        </main>

        {presentation && <div className="flex items-center justify-center flex-wrap gap-3 px-3 py-2 border-t border-white/10 bg-slate-900">
            <span className="text-xs text-slate-300 max-w-[40vw] truncate">{presentation.name}</span>
            <button onClick={() => changeSlide(slideIndex - 1)} disabled={slideIndex === 0} className="rounded-lg p-2 bg-slate-800 disabled:opacity-40" aria-label="Previous slide"><ChevronLeft/></button>
            <span className="text-xs tabular-nums">Slide {slideIndex + 1} / {presentation.slideCount}</span>
            <button onClick={() => changeSlide(slideIndex + 1)} disabled={slideIndex >= presentation.slideCount - 1} className="rounded-lg p-2 bg-slate-800 disabled:opacity-40" aria-label="Next slide"><ChevronRight/></button>
            <button onClick={stopPresentation} className="rounded-lg px-3 py-2 bg-red-700 text-sm">Stop presenting</button>
        </div>}

        <footer className="flex items-center justify-center flex-wrap gap-3 px-3 py-4 border-t border-white/10 bg-slate-950">
            <button onClick={toggleMic} disabled={!room} className="rounded-full p-3 bg-slate-800 disabled:opacity-40" aria-label={micOn ? 'Mute microphone' : 'Turn on microphone'}>{micOn ? <Mic/> : <MicOff/>}</button>
            {mode === 'VIDEO' && <>
                <button onClick={toggleCamera} disabled={!room} className="rounded-full p-3 bg-slate-800 disabled:opacity-40" aria-label={cameraOn ? 'Turn off camera' : 'Turn on camera'}>{cameraOn ? <Camera/> : <CameraOff/>}</button>
                <button onClick={toggleShare} disabled={!room || loadingSlides} className={'rounded-full p-3 ' + (sharing && !presentation ? 'bg-emerald-700' : 'bg-slate-800')} aria-label={sharing ? 'Stop sharing' : 'Share screen'}><MonitorUp/></button>
                <input ref={fileInputRef} type="file" accept=".pdf,.pptx,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation" className="hidden" onChange={e => startPresentation(e.target.files?.[0])}/>
                <button onClick={() => fileInputRef.current?.click()} disabled={!room || loadingSlides || Boolean(presentation) || remoteScreenTracks.length > 0} className="flex items-center gap-2 rounded-full px-4 py-3 bg-indigo-700 hover:bg-indigo-600 disabled:opacity-40 text-sm">
                    <FileUp size={17}/>{loadingSlides ? 'Loading slides…' : 'Present slides'}
                </button>
            </>}
            <button onClick={leave} className="rounded-full p-3 bg-red-700 hover:bg-red-600" aria-label="Leave meeting"><PhoneOff/></button>
        </footer>
        <p className="text-center text-[11px] text-slate-400 pb-2">Meetings are not recorded. Presentations are streamed live and are not stored by CSDT-DAS.</p>
    </div>
}

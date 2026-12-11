import { useEffect, useRef, useState } from 'react'
import { Camera, CameraOff, Mic, MicOff, MonitorUp, PhoneOff, Users, X } from 'lucide-react'
import { Room, RoomEvent, Track } from 'livekit-client'
import { createProjectMeetingToken } from '../services/projectSuiteService'

const errorOf = (e) => e.response?.data?.message || e.message || 'The meeting could not be started.'

function MediaTrack({ track, muted = false, video = true }) {
    const host = useRef(null)
    useEffect(() => {
        if (!track || !host.current) return undefined
        const element = track.attach()
        element.autoplay = true
        element.playsInline = true
        if (element instanceof HTMLMediaElement) element.muted = muted
        element.className = video ? 'w-full h-full object-cover rounded-xl bg-black' : 'hidden'
        host.current.appendChild(element)
        return () => {
            track.detach(element)
            element.remove()
        }
    }, [track, muted, video])
    return <div ref={host} className={video ? 'w-full h-full min-h-0' : 'hidden'} />
}

export default function ProjectMeeting({ sessionId, supervisorId, mode = 'VIDEO', onClose }) {
    const [room, setRoom] = useState(null)
    const [status, setStatus] = useState('Connecting securely…')
    const [error, setError] = useState('')
    const [micOn, setMicOn] = useState(true)
    const [cameraOn, setCameraOn] = useState(mode === 'VIDEO')
    const [sharing, setSharing] = useState(false)
    const [remoteTracks, setRemoteTracks] = useState([])
    const [localCamera, setLocalCamera] = useState(null)
    const [localScreen, setLocalScreen] = useState(null)
    const [participants, setParticipants] = useState([])
    const roomRef = useRef(null)

    useEffect(() => {
        let active = true
        let currentRoom
        async function connect() {
            try {
                const credentials = await createProjectMeetingToken(sessionId, mode, supervisorId)
                if (!active) return
                currentRoom = new Room({ adaptiveStream: true, dynacast: true })
                roomRef.current = currentRoom

                currentRoom.on(RoomEvent.TrackSubscribed, (track, publication, participant) => {
                    if (!active) return
                    setRemoteTracks(items => [...items.filter(x => !(x.track.sid === track.sid)), { track, participant, source: publication.source }])
                })
                currentRoom.on(RoomEvent.TrackUnsubscribed, (track) => {
                    setRemoteTracks(items => items.filter(x => x.track.sid !== track.sid))
                })
                currentRoom.on(RoomEvent.ParticipantConnected, () => {
                    setParticipants(Array.from(currentRoom.remoteParticipants.values()))
                })
                currentRoom.on(RoomEvent.ParticipantDisconnected, () => {
                    setParticipants(Array.from(currentRoom.remoteParticipants.values()))
                })
                currentRoom.on(RoomEvent.LocalTrackPublished, (publication) => {
                    if (publication.source === Track.Source.Camera && publication.track) setLocalCamera(publication.track)
                    if (publication.source === Track.Source.ScreenShare && publication.track) setLocalScreen(publication.track)
                })
                currentRoom.on(RoomEvent.LocalTrackUnpublished, (publication) => {
                    if (publication.source === Track.Source.Camera) setLocalCamera(null)
                    if (publication.source === Track.Source.ScreenShare) setLocalScreen(null)
                })
                currentRoom.on(RoomEvent.Disconnected, () => {
                    if (active) setStatus('Meeting ended')
                })

                await currentRoom.connect(credentials.serverUrl, credentials.token)
                if (!active) { currentRoom.disconnect(); return }
                await currentRoom.localParticipant.setMicrophoneEnabled(true)
                if (mode === 'VIDEO') {
                    await currentRoom.localParticipant.setCameraEnabled(true)
                    const publication = currentRoom.localParticipant.getTrackPublication(Track.Source.Camera)
                    if (publication?.track) setLocalCamera(publication.track)
                }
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
            currentRoom?.disconnect()
            roomRef.current = null
        }
    }, [sessionId, mode, supervisorId])

    async function toggleMic() {
        try {
            const next = !micOn
            await roomRef.current?.localParticipant.setMicrophoneEnabled(next)
            setMicOn(next)
        } catch (e) { setError(errorOf(e)) }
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
        } catch (e) { setError(errorOf(e)) }
    }

    async function toggleShare() {
        try {
            const next = !sharing
            await roomRef.current?.localParticipant.setScreenShareEnabled(next)
            setSharing(next)
            if (!next) setLocalScreen(null)
        } catch (e) { setError(errorOf(e)) }
    }

    function leave() {
        roomRef.current?.disconnect()
        onClose?.()
    }

    const remoteVideoTracks = remoteTracks.filter(x => x.track.kind === Track.Kind.Video)
    const remoteAudioTracks = remoteTracks.filter(x => x.track.kind === Track.Kind.Audio)

    return <div className="fixed inset-0 z-[70] bg-slate-950 text-white flex flex-col">
        <header className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/10">
            <div className="min-w-0">
                <p className="font-semibold">FYP {mode === 'AUDIO' ? 'Audio' : 'Video'} Meeting</p>
                <p className="text-xs text-slate-300">{status} · {participants.length + 1} participant(s)</p>
            </div>
            <button onClick={leave} className="rounded-lg p-2 hover:bg-white/10" aria-label="Close meeting"><X size={19}/></button>
        </header>

        {error && <div className="mx-4 mt-3 rounded-lg bg-red-950 border border-red-800 p-3 text-sm text-red-200">{error}</div>}

        <main className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5">
            {mode === 'VIDEO' ? <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 auto-rows-[minmax(190px,1fr)]">
                <section className="relative min-h-[190px] rounded-xl bg-slate-900 overflow-hidden">
                    {localScreen ? <MediaTrack track={localScreen}/> : localCamera ? <MediaTrack track={localCamera} muted/> :
                        <div className="h-full min-h-[190px] flex items-center justify-center text-slate-300">Your camera is off</div>}
                    <span className="absolute bottom-2 left-2 text-xs bg-black/60 rounded-md px-2 py-1">You</span>
                </section>
                {remoteVideoTracks.map(({ track, participant }) => <section key={track.sid} className="relative min-h-[190px] rounded-xl bg-slate-900 overflow-hidden">
                    <MediaTrack track={track}/>
                    <span className="absolute bottom-2 left-2 text-xs bg-black/60 rounded-md px-2 py-1">{participant.name || participant.identity}</span>
                </section>)}
            </div> : <div className="max-w-xl mx-auto mt-10 rounded-2xl bg-slate-900 p-6">
                <div className="flex items-center gap-3 mb-4"><Users/><span className="font-semibold">People in this meeting</span></div>
                <p className="text-sm text-slate-300">You</p>
                {participants.map(p => <p key={p.identity} className="text-sm text-slate-300 mt-2">{p.name || p.identity}</p>)}
            </div>}
            {remoteAudioTracks.map(({ track }) => <MediaTrack key={track.sid} track={track} video={false}/>)}
            {participants.length === 0 && status === 'Connected' && <p className="text-center text-sm text-slate-400 mt-4">You are the first person here. Others can join from their project group.</p>}
        </main>

        <footer className="flex items-center justify-center gap-3 px-3 py-4 border-t border-white/10 bg-slate-950">
            <button onClick={toggleMic} disabled={!room} className="rounded-full p-3 bg-slate-800 disabled:opacity-40" aria-label={micOn ? 'Mute microphone' : 'Turn on microphone'}>{micOn ? <Mic/> : <MicOff/>}</button>
            {mode === 'VIDEO' && <>
                <button onClick={toggleCamera} disabled={!room} className="rounded-full p-3 bg-slate-800 disabled:opacity-40" aria-label={cameraOn ? 'Turn off camera' : 'Turn on camera'}>{cameraOn ? <Camera/> : <CameraOff/>}</button>
                <button onClick={toggleShare} disabled={!room} className={'rounded-full p-3 ' + (sharing ? 'bg-emerald-700' : 'bg-slate-800')} aria-label={sharing ? 'Stop sharing screen' : 'Share screen'}><MonitorUp/></button>
            </>}
            <button onClick={leave} className="rounded-full p-3 bg-red-700 hover:bg-red-600" aria-label="Leave meeting"><PhoneOff/></button>
        </footer>
        <p className="text-center text-[11px] text-slate-400 pb-2">Meetings are not recorded by CSDT-DAS.</p>
    </div>
}

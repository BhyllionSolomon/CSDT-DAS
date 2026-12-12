import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
    Settings, LogOut, ChevronRight, Lock, ExternalLink, Menu, X, Home, CalendarDays, UserCheck, LineChart,
    ClipboardCheck, FlaskConical, Wallet, MessageSquare, FileSpreadsheet, Mail, Bell, RefreshCw,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { getGroupsForRoles, GROUP_ICONS, LAB_ROLES } from '../navConfig'
import { getMyClearance } from '../services/clearanceService'
import { getUnreadCoordinatorMessages, getUnreadStudentProjectMessages } from '../services/projectSuiteService'
import api from '../services/api'
import Logo from './Logo'
import ThemeSwitcher from './ThemeSwitcher'
import InstallAppPrompt from './InstallAppPrompt'

const RELATED_SYSTEMS = [
    { label: 'SIWES (Industrial Training)', url: 'https://ems-frontend-fv32.onrender.com' },
    { label: 'SCORAC (Code Review & Assessment)', url: 'https://scorac-frontend.vercel.app/dashboard' },
    { label: 'File Repository', url: 'https://file-repository-seven.vercel.app/' },
]

// Four shortcuts for the bottom bar on phones.
const FYP_STUDENT_PATHS = new Set([
    '/my-project', '/my-project-supervisor', '/project-peer-messages',
    '/final-year-project-registration', '/final-year-project-journal', '/project-survey',
])

const QUICK = {
    STUDENT: [['/', 'Home', Home], ['/timetable', 'Timetable', CalendarDays], ['/my-attendance', 'Attendance', UserCheck], ['/my-progress', 'Progress', LineChart]],
    LECTURER: [['/', 'Home', Home], ['/timetable', 'Timetable', CalendarDays], ['/attendance', 'Attendance', UserCheck], ['/my-feedback', 'Feedback', MessageSquare]],
    ADJUNCT: [['/', 'Home', Home], ['/timetable', 'Timetable', CalendarDays], ['/attendance', 'Attendance', UserCheck], ['/my-feedback', 'Feedback', MessageSquare]],
    LEVEL_ADVISER: [['/', 'Home', Home], ['/reports', 'Reports', FileSpreadsheet], ['/attendance', 'Attendance', UserCheck], ['/timetable', 'Timetable', CalendarDays]],
    HOD: [['/', 'Home', Home], ['/registration-approvals', 'Approvals', ClipboardCheck], ['/timetable-admin', 'Timetable', CalendarDays], ['/reports', 'Reports', FileSpreadsheet]],
    ADMIN: [['/', 'Home', Home], ['/registration-approvals', 'Approvals', ClipboardCheck], ['/timetable-admin', 'Timetable', CalendarDays], ['/reports', 'Reports', FileSpreadsheet]],
    LAB_OFFICER: [['/', 'Home', Home], ['/lab-manuals', 'Sales', FlaskConical], ['/lab-finance', 'Finance', Wallet]],
    TECHNICAL_STAFF: [['/', 'Home', Home], ['/lab-manuals', 'Sales', FlaskConical]],
}

function NavGroup({ group, locked, onNavigate }) {
    const [open, setOpen] = useState(group.label === 'COMMUNICATION')
    const Icon = GROUP_ICONS[group.label] || Settings

    return (
        <div className="csdt-nav-group mb-1 px-3">
            <button
                onClick={() => setOpen(!open)}
                className="w-full flex items-center gap-2 px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-white/50 hover:text-white btn-press rounded-lg hover:bg-white/5"
            >
                <Icon size={15} />
                <span className="flex-1 text-left">{group.label}</span>
                <ChevronRight size={14} className="transition-transform duration-300 ease-out" style={{ transform: open ? 'rotate(90deg)' : 'rotate(0deg)' }} />
            </button>
            <div className="overflow-hidden transition-all duration-300 ease-out"
                 style={{ maxHeight: open ? `${group.items.length * 40 + 16}px` : '0px', opacity: open ? 1 : 0 }}>
                <div className="space-y-0.5 pb-2 pl-4">
                    {group.items.map((item) => {
                        if (item.disabled) {
                            return (
                                <div key={item.to} className="flex justify-between items-center px-4 py-1.5 text-sm text-white/25 cursor-not-allowed">
                                    {item.label}
                                    <span className="text-[10px] uppercase bg-white/10 text-white/40 px-1.5 py-0.5 rounded">soon</span>
                                </div>
                            )
                        }
                        const isLocked = locked && item.gated
                        return (
                            <NavLink key={item.to} to={isLocked ? '/my-registration' : item.to} end={item.to === '/'} onClick={onNavigate}
                                     className={({ isActive }) =>
                                         `flex items-center justify-between px-4 py-1.5 rounded-lg text-sm font-medium transition-all btn-press ${
                                             isLocked ? 'text-white/35 hover:bg-white/5'
                                                 : isActive ? 'csdt-nav-link-active accent-gradient text-white shadow-lg shadow-black/20'
                                                     : 'text-white/60 hover:bg-white/5 hover:text-white'
                                         }`}>
                                {item.label}
                                {isLocked && <Lock size={12} />}
                            </NavLink>
                        )
                    })}
                </div>
            </div>
        </div>
    )
}

function Sidebar({ groups, locked, user, isLab, logout, onNavigate }) {
    const initials = (user?.fullName || '?').split(' ').map((n) => n[0]).slice(0, 2).join('')

    return (
        <aside className="csdt-sidebar w-72 theme-sidebar text-white flex flex-col h-full">
            <div className="csdt-brand p-6 flex items-center gap-3 shrink-0">
                <Logo className="w-10 h-10" />
                <div>
                    <h1 className="text-lg font-bold">CSDT-DAS</h1>
                    <p className="text-white/40 text-xs">{isLab ? 'Laboratory' : 'Academic Results'}</p>
                </div>
            </div>

            <nav className="flex-1 py-2 overflow-y-auto min-h-0" style={{ scrollbarWidth: 'thin', scrollbarColor: 'rgba(255,255,255,0.15) transparent' }}>
                {groups.map((group) => <NavGroup key={group.label} group={group} locked={locked} onNavigate={onNavigate} />)}
            </nav>

            {!isLab && (
                <div className="px-6 py-3 border-t border-white/10 shrink-0">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-white/40 mb-1">Related systems</p>
                    {RELATED_SYSTEMS.map((s) => (
                        <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 py-1 text-sm text-white/70 hover:text-white">
                            <ExternalLink size={13} /> {s.label}
                        </a>
                    ))}
                </div>
            )}

            <div className="csdt-account-panel p-4 mx-3 mb-3 rounded-xl bg-white/5 space-y-3 shrink-0">
                <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full accent-gradient flex items-center justify-center text-xs font-bold shrink-0">{initials}</div>
                    <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{user?.fullName}</p>
                        <p className="text-xs text-white/40">{(user?.roles?.length ? user.roles : [user?.role]).join(' · ')}</p>
                        <NavLink to="/my-account" onClick={onNavigate} className="text-xs text-white/60 hover:text-white underline">My Account</NavLink>
                    </div>
                </div>
                <div className="flex items-center justify-between">
                    <ThemeSwitcher />
                    <button onClick={logout} className="text-white/50 hover:text-white btn-press" title="Sign out"><LogOut size={16} /></button>
                </div>
            </div>
        </aside>
    )
}

function Layout() {
    const { user, logout } = useAuth()
    const location = useLocation()
    const navigate = useNavigate()
    const [clearance, setClearance] = useState(null)
    const [finalYearProjectAccess, setFinalYearProjectAccess] = useState(null)
    const [drawer, setDrawer] = useState(false)
    const [messageAlerts, setMessageAlerts] = useState([])
    const [unreadMessageCount, setUnreadMessageCount] = useState(0)
    const audioReady = useRef(false)
    const audioContext = useRef(null)
    const seenMessageIds = useRef(new Set())
    const dismissedMessageIds = useRef(new Set())
    const initialMessageLoad = useRef(true)

    const assignedRoles = user?.roles?.length ? user.roles : [user?.role]
    const hasRole = (...roles) => roles.some(role => assignedRoles.includes(role))
    const baseGroups = getGroupsForRoles(assignedRoles)
    const isLab = assignedRoles.some(role => LAB_ROLES.includes(role)) && !hasRole('LECTURER', 'ADJUNCT', 'LEVEL_ADVISER', 'HOD', 'ADMIN')
    const quickRole = ['ADMIN', 'HOD', 'LECTURER', 'ADJUNCT', 'LEVEL_ADVISER', 'LAB_OFFICER', 'TECHNICAL_STAFF'].find(role => assignedRoles.includes(role)) || user?.role
    const projectOnly = user?.role === 'STUDENT' && finalYearProjectAccess?.accessMode === 'PROJECT_ONLY'
    const registrationOnly = user?.role === 'STUDENT' && finalYearProjectAccess?.accessMode === 'REGISTRATION_ONLY'
    const fullNoFyp = user?.role === 'STUDENT' && finalYearProjectAccess?.accessMode === 'FULL_NO_FYP'
    const quick = projectOnly
        ? [['/student-activation', 'Activation', ClipboardCheck], ['/my-project', 'Project', Home], ['/my-project-supervisor', 'Supervisor', UserCheck], ['/final-year-project-journal', 'Journal', FileSpreadsheet], ['/project-survey', 'Integrity', ClipboardCheck]]
        : registrationOnly
            ? [['/student-activation', 'Activation', ClipboardCheck]]
            : fullNoFyp
                ? [['/', 'Home', Home], ['/student-activation', 'FYP Access', ClipboardCheck], ['/timetable', 'Timetable', CalendarDays], ['/my-attendance', 'Attendance', UserCheck]]
                : QUICK[quickRole] || [['/', 'Home', Home]]

    useEffect(() => { setDrawer(false) }, [location.pathname])

    // Browsers only permit notification audio after the user has interacted with the page.
    useEffect(() => {
        const enableAudio = () => {
            audioReady.current = true
            try {
                const AudioContextClass = window.AudioContext || window.webkitAudioContext
                if (AudioContextClass && !audioContext.current) audioContext.current = new AudioContextClass()
                audioContext.current?.resume().catch(() => {})
            } catch {
                // Some mobile browsers do not expose Web Audio.
            }
        }
        window.addEventListener('pointerdown', enableAudio, { once: true })
        window.addEventListener('keydown', enableAudio, { once: true })
        return () => {
            window.removeEventListener('pointerdown', enableAudio)
            window.removeEventListener('keydown', enableAudio)
            audioContext.current?.close().catch(() => {})
            audioContext.current = null
        }
    }, [])

    const playMessageBell = () => {
        const context = audioContext.current
        if (!audioReady.current || !context) return
        try {
            const now = context.currentTime
            ;[0, 0.22].forEach((offset, index) => {
                const oscillator = context.createOscillator()
                const gain = context.createGain()
                oscillator.type = 'sine'
                oscillator.frequency.setValueAtTime(index === 0 ? 880 : 1175, now + offset)
                gain.gain.setValueAtTime(0.0001, now + offset)
                gain.gain.exponentialRampToValueAtTime(0.16, now + offset + 0.015)
                gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.18)
                oscillator.connect(gain)
                gain.connect(context.destination)
                oscillator.start(now + offset)
                oscillator.stop(now + offset + 0.19)
            })
        } catch {
            // Audio is optional; inbox alerts must continue to work without it.
        }
    }

    // Account-wide project message alerts: visible on every page while signed in.
    useEffect(() => {
        if (!user) return
        let active = true
        const checkMessages = async () => {
            try {
                // Student-only accounts (especially PROJECT_ONLY accounts) must not poll
                // the coordinator inbox: AccessControlFilter correctly denies that endpoint.
                // Only staff accounts that can use the coordinator inbox should request it.
                const userRoles = user?.roles?.length ? user.roles : [user?.role]
                const isStudentAccount = userRoles.includes('STUDENT')
                const hasStaffInboxRole = userRoles.some(role => ['HOD', 'ADMIN', 'LECTURER', 'ADJUNCT', 'LEVEL_ADVISER'].includes(role))
                const canReadCoordinatorInbox = !isStudentAccount || hasStaffInboxRole
                const [coordinatorRows, studentRows, directRows] = await Promise.all([
                    canReadCoordinatorInbox ? getUnreadCoordinatorMessages().catch(() => []) : Promise.resolve([]),
                    getUnreadStudentProjectMessages().catch(() => []),
                    api.get('/messages/direct/unread').then(response => response.data || []).catch(() => []),
                ])
                if (!active) return
                const unread = [
                    ...(Array.isArray(coordinatorRows) ? coordinatorRows.map(message => ({ ...message, kind: 'COORDINATOR' })) : []),
                    ...(Array.isArray(studentRows) ? studentRows.map(message => ({ ...message, kind: 'STUDENT_PROJECT' })) : []),
                    ...(Array.isArray(directRows) ? directRows.map(message => ({ ...message, kind: 'DIRECT', recipient: user?.fullName, unread: true })) : []),
                ].sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
                // The reminder feed also includes read conversations awaiting a reply.
                // Only unread messages should contribute to the red count and launcher badge.
                setUnreadMessageCount(unread.filter(message => message.kind === 'DIRECT' || message.unread === true).length)
                setMessageAlerts(unread.filter(message => !dismissedMessageIds.current.has(`${message.kind}-${message.id}`)).slice(0, 5))
                if (initialMessageLoad.current) {
                    unread.forEach(message => seenMessageIds.current.add(`${message.kind}-${message.id}`))
                    initialMessageLoad.current = false
                    return
                }
                unread.forEach(message => {
                    const messageKey = `${message.kind}-${message.id}`
                    if (seenMessageIds.current.has(messageKey)) return
                    seenMessageIds.current.add(messageKey)
                    playMessageBell()
                    // Device-level notifications are delivered by the Web Push service worker.
                    // Keep this poll responsible for the in-app alert panel and sound only.
                })
            } catch {
                // Message alerts must never interrupt normal navigation.
            }
        }
        checkMessages()
        const timer = window.setInterval(checkMessages, 7000)
        return () => { active = false; window.clearInterval(timer) }
    }, [user?.id, user?.username])

    // Keep the installed-app badge and OS push notifications aligned with
    // the real unread count. Do not clear the badge merely because the app opens.
    useEffect(() => {
        if (!user) return
        const syncLauncherBadge = () => {
            if (unreadMessageCount > 0) {
                navigator.setAppBadge?.(unreadMessageCount).catch(() => {})
            } else {
                navigator.clearAppBadge?.().catch(() => {})
            }
            if ('serviceWorker' in navigator) {
                navigator.serviceWorker.ready
                    .then(registration => registration.active?.postMessage({
                        type: 'CSDT_SYNC_UNREAD_COUNT',
                        unreadCount: unreadMessageCount,
                    }))
                    .catch(() => {})
            }
        }
        syncLauncherBadge()
        document.addEventListener('visibilitychange', syncLauncherBadge)
        window.addEventListener('focus', syncLauncherBadge)
        window.addEventListener('pageshow', syncLauncherBadge)
        return () => {
            document.removeEventListener('visibilitychange', syncLauncherBadge)
            window.removeEventListener('focus', syncLauncherBadge)
            window.removeEventListener('pageshow', syncLauncherBadge)
        }
    }, [user?.id, unreadMessageCount])

    // Students: find out whether the H.O.D has approved their registration.
    useEffect(() => {
        if (user?.role !== 'STUDENT') return
        getMyClearance().then(setClearance).catch(() => setClearance(null))
    }, [user?.role, location.pathname])

    useEffect(() => {
        if (user?.role !== 'STUDENT') { setFinalYearProjectAccess(null); return }
        api.get('/final-year-project/access/mine')
            .then(({ data }) => setFinalYearProjectAccess(data))
            .catch(() => setFinalYearProjectAccess(null))
    }, [user?.role, location.pathname])

    useEffect(() => {
        if (user?.role !== 'STUDENT') return
        const refreshProjectAccess = () => api.get('/final-year-project/access/mine')
            .then(({ data }) => setFinalYearProjectAccess(data))
            .catch(() => setFinalYearProjectAccess(null))
        const refreshClearance = () => getMyClearance().then(setClearance).catch(() => setClearance(null))
        window.addEventListener('final-year-project-access-updated', refreshProjectAccess)
        window.addEventListener('student-access-updated', refreshProjectAccess)
        window.addEventListener('student-access-updated', refreshClearance)
        return () => {
            window.removeEventListener('final-year-project-access-updated', refreshProjectAccess)
            window.removeEventListener('student-access-updated', refreshProjectAccess)
            window.removeEventListener('student-access-updated', refreshClearance)
        }
    }, [user?.role])

    const groups = projectOnly
        ? [{ label: 'Access', items: [{ to: '/student-activation', label: 'Full Application Activation' }] },
           { label: 'COMMUNICATION', items: [{ to: '/online-meeting', label: 'Online Communication' }] },
           { label: 'Final Year Project', items: [
            { to: '/my-project', label: 'My Project & Supervisor Messages' },
            { to: '/messages', label: 'Messages & Inbox' },
            { to: '/my-project-supervisor', label: 'My Project Supervisor' },
            { to: '/final-year-project-journal', label: 'Project Journal & Study Time' },
            { to: '/project-peer-messages', label: 'Project Peer Messages' },
            { to: '/project-survey', label: 'Project Integrity Form' },
          ] }]
        : registrationOnly
            ? [{ label: 'Access', items: [{ to: '/student-activation', label: 'Full Application Activation' }] },
               { label: 'COMMUNICATION', items: [{ to: '/online-meeting', label: 'Online Communication' }] }]
            : fullNoFyp
                ? [...baseGroups.map(group => ({ ...group, items: group.items.filter(item => !FYP_STUDENT_PATHS.has(item.to)) })),
                   { label: 'Access', items: [{ to: '/student-activation', label: 'FYP Activation' }] }]
                : baseGroups

    const locked = user?.role === 'STUDENT' && !!clearance && clearance.gateEnabled && !clearance.cleared
        && !projectOnly && !registrationOnly && finalYearProjectAccess?.paymentStatus !== 'CLEARED'
    useEffect(() => {
        if (user?.role !== 'STUDENT') return
        if (registrationOnly && !['/student-activation', '/online-meeting'].includes(location.pathname)) {
            navigate('/student-activation', { replace: true })
        } else if (projectOnly && !['/student-activation','/online-meeting','/my-project','/messages','/my-project-supervisor','/final-year-project-journal','/project-survey','/project-peer-messages'].includes(location.pathname)) {
            navigate('/my-project', { replace: true })
        } else if (fullNoFyp && FYP_STUDENT_PATHS.has(location.pathname)) {
            navigate('/student-activation', { replace: true })
        }
    }, [user?.role, registrationOnly, projectOnly, fullNoFyp, location.pathname, navigate])

    const sidebar = (onNavigate) => <Sidebar groups={groups} locked={locked} user={user} isLab={isLab} logout={logout} onNavigate={onNavigate} />

    return (
        <div className="csdt-app-shell lg:flex" style={{ minHeight: '100dvh' }}>

            {/* computers: fixed side menu */}
            <div className="hidden lg:block sticky top-0 h-screen shrink-0">{sidebar()}</div>

            {/* phones: top bar */}
            <header className="csdt-mobile-header lg:hidden sticky top-0 z-30 theme-sidebar text-white flex items-center gap-3 px-3"
                    style={{ height: 'calc(3.5rem + env(safe-area-inset-top))', paddingTop: 'env(safe-area-inset-top)' }}>
                <button onClick={() => setDrawer(true)} aria-label="Open menu" className="p-2 -ml-1 btn-press"><Menu size={22} /></button>
                <Logo className="w-8 h-8" />
                <span className="font-bold flex-1">CSDT-DAS</span>
                <button type="button" onClick={() => window.location.reload()} aria-label="Refresh app" title="Refresh app" className="p-2 rounded-lg hover:bg-white/10 btn-press"><RefreshCw size={19} /></button>
                <ThemeSwitcher />
            </header>

            {/* phones: slide-in menu */}
            {drawer && (
                <div className="lg:hidden fixed inset-0 z-50 flex">
                    <div className="h-full max-w-[85%] shadow-2xl overflow-hidden relative">
                        {sidebar(() => setDrawer(false))}
                        <button onClick={() => setDrawer(false)} aria-label="Close menu" className="absolute top-5 right-4 text-white/60"><X size={20} /></button>
                    </div>
                    <button className="flex-1 bg-black/50" aria-label="Close menu" onClick={() => setDrawer(false)} />
                </div>
            )}

            <main className="csdt-main flex-1 min-w-0 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-8 animate-in">
                <InstallAppPrompt />
                <div className="no-print flex justify-end items-center gap-2 mb-3">
                    <button
                        type="button"
                        onClick={() => window.location.reload()}
                        aria-label="Refresh app"
                        title="Refresh app without signing out"
                        className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 shadow-sm hover:shadow-md"
                        style={{ background: 'var(--surface)', color: 'var(--text)', borderColor: 'var(--border)' }}
                    >
                        <RefreshCw size={17} />
                        <span className="text-sm font-semibold">Refresh App</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => navigate('/messages')}
                        aria-label={unreadMessageCount ? `Inbox, ${unreadMessageCount} unread messages` : 'Open inbox'}
                        title="Open messages and search recipients"
                        className="csdt-inbox-trigger relative inline-flex items-center gap-2 rounded-xl border px-3 py-2 shadow-sm hover:shadow-md"
                        style={{ background: 'var(--surface)', color: 'var(--text)', borderColor: 'var(--border)' }}
                    >
                        <Bell size={19} style={{ color: unreadMessageCount ? '#dc2626' : 'var(--accent)' }} />
                        <Mail size={20} style={{ color: 'var(--accent)' }} />
                        <span className="text-sm font-semibold">Messages</span>
                        {unreadMessageCount > 0 && (
                            <span className="min-w-5 h-5 px-1 rounded-full bg-red-600 text-white text-[11px] font-bold flex items-center justify-center">
                                {unreadMessageCount > 99 ? '99+' : unreadMessageCount}
                            </span>
                        )}
                    </button>
                </div>
                {messageAlerts.length > 0 && (
                    <section className="csdt-alert-panel no-print mb-5 rounded-xl border shadow-sm overflow-hidden" style={{ borderColor: '#dc2626', background: 'var(--surface)', color: 'var(--text)' }} aria-live="polite">
                        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b" style={{ borderColor: 'var(--border)' }}>
                            <div className="flex items-center gap-2"><Bell size={18} style={{ color: '#dc2626' }} /><div><p className="font-bold text-sm">Messages needing your attention</p><p className="text-xs" style={{ color: 'var(--text-muted)' }}>Unread messages and conversations awaiting your reply</p></div></div>
                            <button onClick={() => { messageAlerts.forEach(message => dismissedMessageIds.current.add(`${message.kind}-${message.id}`)); setMessageAlerts([]) }} className="text-xs underline">Dismiss</button>
                        </div>
                        <div className="max-h-72 overflow-y-auto divide-y" style={{ borderColor: 'var(--border)' }}>
                            {messageAlerts.map(message => (
                                <button key={`${message.kind}-${message.id}`} onClick={() => {
                                    if (message.kind === 'DIRECT') navigate(`/messages?openUserId=${message.senderId}`)
                                    else if (message.kind === 'STUDENT_PROJECT') {
                                        if (user?.role === 'STUDENT') navigate(`/my-project?openMessages=1&sessionId=${message.sessionId || ''}`)
                                        else navigate(`/my-project-students?openMessagesFor=${message.studentUserId}&sessionId=${message.sessionId}`)
                                    } else navigate('/project-coordinator?view=messages')
                                }} className="w-full text-left px-4 py-3 hover:opacity-80">
                                    <p className="text-xs font-semibold">From: {message.sender} <span className="font-normal">· To: {message.recipient}</span></p>
                                    <p className="text-sm mt-1 line-clamp-2">{message.content}</p>
                                    <p className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>{message.kind === 'STUDENT_PROJECT' ? 'Private student-supervisor conversation' : `Project supervisor: ${message.supervisor}`} · {message.unread ? 'Unread' : 'Awaiting your reply'} · Tap to open and reply</p>
                                </button>
                            ))}
                        </div>
                    </section>
                )}
                {locked && (
                    <div className="no-print mb-6 px-4 py-3 rounded-lg bg-amber-50 text-amber-700 text-sm">
                        {clearance.message}{' '}
                        <NavLink to="/my-registration" className="underline font-medium">Open Registration &amp; Payment</NavLink>
                    </div>
                )}
                <Outlet />
            </main>

            {/* phones: bottom shortcuts */}
            <nav className="csdt-bottom-nav no-print lg:hidden fixed bottom-0 inset-x-0 z-30 theme-sidebar text-white grid"
                 style={{ gridTemplateColumns: `repeat(${quick.length}, 1fr)`, paddingBottom: 'env(safe-area-inset-bottom)' }}>
                {quick.map(([to, label, Icon]) => (
                    <NavLink key={to} to={to} end={to === '/'}
                             className={({ isActive }) => `flex flex-col items-center gap-0.5 py-2 text-[10px] font-medium ${isActive ? 'text-white' : 'text-white/50'}`}>
                        <Icon size={20} />
                        {label}
                    </NavLink>
                ))}
            </nav>
        </div>
    )
}

export default Layout
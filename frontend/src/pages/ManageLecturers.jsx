import { useEffect, useState } from 'react'
import { getAllUsers, createUser, updateUser, deleteUser, setUserPhone } from '../services/userService'

const msg = (err) => err.response?.data?.message || err.message
const ROLE_LABEL = { LECTURER: 'Lecturer', ADJUNCT: 'Adjunct', LEVEL_ADVISER: 'Level Adviser', HOD: 'HOD', ADMIN: 'Administrator' }
const STAFF_ROLES = ['LECTURER', 'ADJUNCT', 'LEVEL_ADVISER', 'HOD', 'ADMIN']
const EMPTY = { fullName: '', email: '', username: '', role: 'LECTURER' }

// A password nobody ever sees. The person sets their own through "Forgot your password?".
function unseenPassword() {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
    const bytes = new Uint8Array(32)
    crypto.getRandomValues(bytes)
    return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('') + 'aA1!'
}

function ManageLecturers() {
    const [users, setUsers] = useState([])
    const [form, setForm] = useState(EMPTY)
    const [editingId, setEditingId] = useState(null)
    const [editForm, setEditForm] = useState({ fullName: '', email: '', role: 'LECTURER' })
    const [loading, setLoading] = useState(true)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState(null)
    const [message, setMessage] = useState(null)
    const [search, setSearch] = useState('')

    async function load() {
        try { setUsers(await getAllUsers()) } catch (err) { setError(msg(err)) }
    }

    useEffect(() => { load().finally(() => setLoading(false)) }, [])

    const lecturers = users.filter((u) => (u.roles?.length ? u.roles : [u.role]).some(role => STAFF_ROLES.includes(role)))
    const visibleLecturers = lecturers.filter((u) => `${u.fullName || ''} ${u.email || ''}`.toLowerCase().includes(search.trim().toLowerCase()))
    const inactive = lecturers.filter((u) => !u.active).length
    const set = (name) => (e) => setForm({ ...form, [name]: e.target.value })

    function beginEdit(u) {
        setError(null); setMessage(null)
        setEditingId(u.id)
        setEditForm({ fullName: u.fullName || '', email: u.email || '', role: u.role, roles: u.roles?.length ? u.roles : [u.role] })
    }

    async function saveEdit(u) {
        const fullName = editForm.fullName.trim()
        const email = editForm.email.trim()
        if (fullName.length < 2) return setError('Enter the staff member’s full name.')
        if (!editForm.roles?.length) return setError('At least one role must remain assigned to this account.')
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setError('Enter a valid email address supplied by the staff member.')
        setError(null); setMessage(null); setBusy(true)
        try {
            await updateUser(u.id, { fullName, email, role: u.role, roles: editForm.roles })
            setEditingId(null)
            setMessage('Staff details saved. They can now choose “Forgot password” and receive a verification code at this email address.')
            await load()
        } catch (err) { setError(msg(err)) } finally { setBusy(false) }
    }

    async function act(action, success) {
        setError(null); setMessage(null); setBusy(true)
        try {
            await action()
            setMessage(success)
            await load()
        } catch (err) { setError(msg(err)) } finally { setBusy(false) }
    }

    function handleCreate(e) {
        e.preventDefault()
        act(async () => {
            await createUser({
                username: form.username.trim(), password: unseenPassword(),
                fullName: form.fullName.trim(), email: form.email.trim(), role: form.role,
            })
            setForm(EMPTY)
        }, 'Account created. Ask them to open the sign-in page, choose "Forgot your password?", enter their username, and set their own password with the code emailed to them. Nobody else can see or set it.')
    }

    function handlePhone(u) {
        const phone = window.prompt(`Phone number for ${u.fullName}:`, u.phoneNumber || '')
        if (phone === null) return
        act(() => setUserPhone(u.id, phone.trim()), 'Phone number saved.')
    }

    if (loading) return <p className="theme-text-muted">Loading…</p>

    return (
        <div>
            <h2 className="text-2xl font-bold mb-2">Manage Staff Accounts</h2>
            <p className="theme-text-muted text-sm mb-6">
                New lecturer sign-ups stay inactive until you activate them. You can also add accounts and activate or deactivate them.
                Passwords belong to their owners: nobody, including you, can see or set them.
            </p>

            {error && <div className="mb-4 px-4 py-3 rounded-lg bg-red-50 text-red-700 text-sm">{error}</div>}
            {message && <div className="mb-4 px-4 py-3 rounded-lg bg-green-50 text-green-700 text-sm">{message}</div>}
            {inactive > 0 && (
                <div className="mb-4 px-4 py-3 rounded-lg bg-amber-50 text-amber-700 text-sm">
                    {inactive} account(s) are inactive. Activate the ones you recognise so they can sign in.
                </div>
            )}

            <form onSubmit={handleCreate} className="card p-4 mb-6 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3 items-end">
                <input value={form.fullName} onChange={set('fullName')} placeholder="Full name" required
                       className="w-full min-w-0 border theme-border rounded-lg px-3 py-2 text-sm" />
                <input type="email" value={form.email} onChange={set('email')} placeholder="Their own email" required
                       className="border theme-border rounded-lg px-3 py-2 text-sm" />
                <input value={form.username} onChange={set('username')} placeholder="Username" required
                       className="border theme-border rounded-lg px-3 py-2 text-sm" />
                <select value={form.role} onChange={set('role')} className="border theme-border rounded-lg px-3 py-2 text-sm">
                    <option value="LECTURER">Lecturer</option>
                    <option value="ADJUNCT">Adjunct</option>
                </select>
                <button type="submit" disabled={busy}
                        className="accent-gradient text-white rounded-lg px-4 py-2 text-sm font-medium btn-press disabled:opacity-50">
                    Add Lecturer
                </button>
            </form>

            <div className="card overflow-hidden">
                <div className="theme-sidebar text-white px-4 py-2 text-sm font-semibold">Staff accounts ({lecturers.length})</div>
                <div className="p-3">
                    <input value={search} onChange={(e) => setSearch(e.target.value)}
                           placeholder="Search lecturer by name or email"
                           className="w-full border theme-border rounded-lg px-3 py-2 text-sm bg-transparent" />
                </div>
                <div className="hidden lg:block overflow-x-auto">
                <table className="w-full min-w-[900px] text-sm text-left">
                    <thead style={{ backgroundColor: 'var(--surface-soft)' }} className="theme-text-muted uppercase text-xs">
                    <tr>
                        <th className="px-4 py-2">Name</th>
                        <th className="px-4 py-2">Email</th>
                        <th className="px-4 py-2">Phone</th>
                        <th className="px-4 py-2">Role</th>
                        <th className="px-4 py-2">Status</th>
                        <th className="px-4 py-2"></th>
                    </tr>
                    </thead>
                    <tbody className="divide-y theme-border">
                    {visibleLecturers.map((u) => (
                        <tr key={u.id}>
                            <td className="px-4 py-2 font-medium">
                                {editingId === u.id ? <input value={editForm.fullName} onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })} className="w-full border theme-border rounded-lg px-2 py-1.5 bg-transparent" aria-label="Staff name" /> : u.fullName}
                            </td>
                            <td className="px-4 py-2 min-w-64">
                                {editingId === u.id ? <input type="email" value={editForm.email} onChange={(e) => setEditForm({ ...editForm, email: e.target.value })} className="w-full border theme-border rounded-lg px-2 py-1.5 bg-transparent" aria-label="Staff email" /> : u.email}
                            </td>
                            <td className="px-4 py-2">
                                {u.phoneNumber || '—'}{' '}
                                <button onClick={() => handlePhone(u)} className="text-xs font-medium" style={{ color: 'var(--accent)' }}>edit</button>
                            </td>
                            <td className="px-4 py-2">
                                {editingId === u.id ? (
                                    <div className="flex flex-wrap gap-x-3 gap-y-1 min-w-56">{STAFF_ROLES.map(role => <label key={role} className="inline-flex items-center gap-1 text-xs whitespace-nowrap"><input type="checkbox" checked={(editForm.roles || []).includes(role)} onChange={e => setEditForm({ ...editForm, roles: e.target.checked ? [...new Set([...(editForm.roles || []), role])] : (editForm.roles || []).filter(value => value !== role) })} />{ROLE_LABEL[role]}</label>)}</div>
                                )  : (u.roles?.length ? u.roles : [u.role]).map(role => ROLE_LABEL[role] || role).join(', ')}
                            </td>
                            <td className="px-4 py-2">
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${u.active ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>
                    {u.active ? 'ACTIVE' : 'INACTIVE'}
                  </span>
                            </td>
                            <td className="px-4 py-2 text-right whitespace-nowrap">
                                {editingId === u.id ? (
                                    <div className="flex justify-end gap-3">
                                        <button disabled={busy} onClick={() => saveEdit(u)} className="text-xs font-semibold disabled:opacity-50" style={{ color: 'var(--accent)' }}>Save</button>
                                        <button disabled={busy} onClick={() => setEditingId(null)} className="text-xs theme-text-muted">Cancel</button>
                                    </div>
                                ) : (
                                    <div className="flex justify-end gap-3">
                                        <button disabled={busy} onClick={() => beginEdit(u)} className="text-xs font-medium" style={{ color: 'var(--accent)' }}>Edit details</button>
                                        <button disabled={busy} onClick={() => act(() => updateUser(u.id, { active: !u.active }), u.active ? 'Account deactivated.' : 'Account activated.')} className={`text-xs font-medium ${u.active ? 'text-red-600' : ''}`} style={u.active ? undefined : { color: 'var(--accent)' }}>
                                            {u.active ? 'Deactivate' : 'Activate'}
                                        </button>
                                        <button disabled={busy || !u.active || (u.roles || [u.role]).some(role => ['HOD', 'ADMIN'].includes(role))} onClick={() => {
                                            const confirmed = window.confirm(`Remove ${u.fullName} (${u.email}) from CSDT-DAS? Their sign-in access will be revoked. Historical academic records will be retained.`)
                                            if (confirmed) act(() => deleteUser(u.id), 'Lecturer removed from active access. Historical records have been retained.')
                                        }} className="text-xs font-semibold text-red-600 disabled:opacity-40">Remove</button>
                                    </div>
                                )}
                            </td>
                        </tr>
                    ))}
                    </tbody>
                </table>
                </div>
                <div className="lg:hidden divide-y theme-border">
                    {visibleLecturers.map((u) => (
                        <article key={u.id} className="p-4 space-y-3">
                            {editingId === u.id ? (
                                <div className="space-y-2">
                                    <label className="block text-xs theme-text-muted">Full name
                                        <input value={editForm.fullName} onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })} className="mt-1 w-full min-w-0 border theme-border rounded-lg px-3 py-2 bg-transparent" />
                                    </label>
                                    <label className="block text-xs theme-text-muted">Email
                                        <input type="email" value={editForm.email} onChange={(e) => setEditForm({ ...editForm, email: e.target.value })} className="mt-1 w-full min-w-0 border theme-border rounded-lg px-3 py-2 bg-transparent" />
                                    </label>
                                    <label className="block text-xs theme-text-muted">Role
                                        <div className="mt-2 flex flex-wrap gap-3">{STAFF_ROLES.map(role => <label key={role} className="inline-flex items-center gap-1"><input type="checkbox" checked={(editForm.roles || []).includes(role)} onChange={e => setEditForm({ ...editForm, roles: e.target.checked ? [...new Set([...(editForm.roles || []), role])] : (editForm.roles || []).filter(value => value !== role) })} />{ROLE_LABEL[role]}</label>)}</div>
                                    </label>
                                </div>
                            ) : (
                                <div className="min-w-0">
                                    <p className="font-semibold break-words">{u.fullName}</p>
                                    <p className="text-sm theme-text-muted break-all">{u.email || 'No email supplied'}</p>
                                    <p className="text-sm theme-text-muted">{u.phoneNumber || 'No phone number'} · {(u.roles?.length ? u.roles : [u.role]).map(role => ROLE_LABEL[role] || role).join(', ')}</p>
                                    <span className={`inline-block mt-2 px-2 py-0.5 rounded-full text-xs font-medium ${u.active ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>
                                        {u.active ? 'ACTIVE' : 'INACTIVE'}
                                    </span>
                                </div>
                            )}
                            <div className="flex flex-wrap gap-x-4 gap-y-3 items-center border-t theme-border pt-3">
                                {editingId === u.id ? (
                                    <>
                                        <button disabled={busy} onClick={() => saveEdit(u)} className="text-sm font-semibold disabled:opacity-50" style={{ color: 'var(--accent)' }}>Save changes</button>
                                        <button disabled={busy} onClick={() => setEditingId(null)} className="text-sm theme-text-muted">Cancel</button>
                                    </>
                                ) : (
                                    <>
                                        <button onClick={() => beginEdit(u)} className="text-sm font-medium" style={{ color: 'var(--accent)' }}>Edit details</button>
                                        <button onClick={() => handlePhone(u)} className="text-sm font-medium" style={{ color: 'var(--accent)' }}>Edit phone</button>
                                        <button disabled={busy} onClick={() => act(() => updateUser(u.id, { active: !u.active }), u.active ? 'Account deactivated.' : 'Account activated.')} className="text-sm font-medium" style={{ color: u.active ? '#dc2626' : 'var(--accent)' }}>
                                            {u.active ? 'Deactivate' : 'Activate'}
                                        </button>
                                        <button disabled={busy || !u.active || (u.roles || [u.role]).some(role => ['HOD', 'ADMIN'].includes(role))} onClick={() => {
                                            const confirmed = window.confirm(`Remove ${u.fullName} (${u.email}) from CSDT-DAS? Their sign-in access will be revoked. Historical academic records will be retained.`)
                                            if (confirmed) act(() => deleteUser(u.id), 'Lecturer removed from active access. Historical records have been retained.')
                                        }} className="text-sm font-semibold text-red-600 disabled:opacity-40">Remove</button>
                                    </>
                                )}
                            </div>
                        </article>
                    ))}
                </div>
                {lecturers.length === 0 && <p className="text-center theme-text-muted py-6 text-sm">No lecturers yet.</p>}
            </div>
        </div>
    )
}

export default ManageLecturers
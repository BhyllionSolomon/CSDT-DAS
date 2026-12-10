import { useEffect, useState } from 'react'
import { getAllUsers, createUser, updateUser, setUserPhone } from '../services/userService'

const msg = (err) => err.response?.data?.message || err.message
const ROLES = { LAB_OFFICER: 'Lab Officer', TECHNICAL_STAFF: 'Technical Staff' }
const EMPTY = { fullName: '', email: '', phone: '', username: '', role: 'LAB_OFFICER' }

// A password nobody ever sees. The person sets their own through "Forgot your password?".
function unseenPassword() {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
    const bytes = new Uint8Array(32)
    crypto.getRandomValues(bytes)
    return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('') + 'aA1!'
}

function ManageLabStaff() {
    const [users, setUsers] = useState([])
    const [form, setForm] = useState(EMPTY)
    const [editing, setEditing] = useState(null)
    const [loading, setLoading] = useState(true)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState(null)
    const [message, setMessage] = useState(null)

    async function load() {
        try { setUsers(await getAllUsers()) } catch (err) { setError(msg(err)) }
    }

    useEffect(() => { load().finally(() => setLoading(false)) }, [])

    const staff = users.filter((u) => ROLES[u.role])
    const set = (name) => (e) => setForm((previous) => ({ ...previous, [name]: e.target.value }))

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
            const created = await createUser({
                username: form.username.trim(), password: unseenPassword(),
                fullName: form.fullName.trim(), email: form.email.trim(), role: form.role,
            })
            if (form.phone.trim()) await setUserPhone(created.id, form.phone.trim())
            setForm(EMPTY)
        }, 'Account created. Ask them to open the sign-in page, choose "Forgot your password?", enter their username, and set their own password with the code emailed to them. Nobody else can see or set it.')
    }

    function beginEdit(user) {
        setError(null)
        setMessage(null)
        setEditing(user)
        setForm({
            fullName: user.fullName || '',
            email: user.email || '',
            phone: user.phoneNumber || '',
            username: user.username || '',
            role: user.role,
        })
    }

    function cancelEdit() {
        setEditing(null)
        setForm(EMPTY)
    }

    function handleEdit(e) {
        e.preventDefault()
        if (!editing) return
        act(async () => {
            await updateUser(editing.id, {
                fullName: form.fullName.trim(),
                email: form.email.trim(),
                role: form.role,
            })
            await setUserPhone(editing.id, form.phone.trim())
            setEditing(null)
            setForm(EMPTY)
        }, 'Lab staff details updated.')
    }

    if (loading) return <p className="theme-text-muted">Loading…</p>

    return (
        <div>
            <h2 className="text-2xl font-bold mb-2">Manage Lab Staff</h2>
            <p className="theme-text-muted text-sm mb-6">
                Lab Officers and Technical Staff work in a separate laboratory area. They cannot see students, courses, results
                or any other academic page, and only you can create their accounts. Passwords belong to their owners: nobody, including you, can see or set them.
            </p>

            {error && <div className="mb-4 px-4 py-3 rounded-lg bg-red-50 text-red-700 text-sm">{error}</div>}
            {message && <div className="mb-4 px-4 py-3 rounded-lg bg-green-50 text-green-700 text-sm">{message}</div>}

            {editing ? (
                <form onSubmit={handleEdit} className="card p-4 mb-6">
                    <div className="flex items-center justify-between gap-3 mb-4">
                        <h3 className="font-semibold">Edit lab staff details</h3>
                        <span className="text-xs theme-text-muted">Username and password are not changed here.</span>
                    </div>
                    <div className="flex gap-3 items-end flex-wrap">
                        <label className="flex flex-col gap-1 text-xs theme-text-muted">
                            Full name
                            <input value={form.fullName} onChange={set('fullName')} required className="border theme-border rounded-lg px-3 py-2 text-sm theme-text" />
                        </label>
                        <label className="flex flex-col gap-1 text-xs theme-text-muted">
                            Email
                            <input type="email" value={form.email} onChange={set('email')} required className="border theme-border rounded-lg px-3 py-2 text-sm theme-text" />
                        </label>
                        <label className="flex flex-col gap-1 text-xs theme-text-muted">
                            Phone number
                            <input value={form.phone} onChange={set('phone')} placeholder="Phone number" className="border theme-border rounded-lg px-3 py-2 text-sm theme-text" />
                        </label>
                        <label className="flex flex-col gap-1 text-xs theme-text-muted">
                            Role
                            <select value={form.role} onChange={set('role')} className="border theme-border rounded-lg px-3 py-2 text-sm theme-text">
                                <option value="LAB_OFFICER">Lab Officer</option>
                                <option value="TECHNICAL_STAFF">Technical Staff</option>
                            </select>
                        </label>
                        <button type="submit" disabled={busy} className="accent-gradient text-white rounded-lg px-4 py-2 text-sm font-medium btn-press disabled:opacity-50">
                            {busy ? 'Saving…' : 'Save changes'}
                        </button>
                        <button type="button" disabled={busy} onClick={cancelEdit} className="border theme-border rounded-lg px-4 py-2 text-sm">
                            Cancel
                        </button>
                    </div>
                </form>
            ) : (
                <form onSubmit={handleCreate} className="card p-4 mb-6 flex gap-3 items-end flex-wrap">
                    <input value={form.fullName} onChange={set('fullName')} placeholder="Full name" required
                           className="border theme-border rounded-lg px-3 py-2 text-sm" />
                    <input type="email" value={form.email} onChange={set('email')} placeholder="Their own email" required
                           className="border theme-border rounded-lg px-3 py-2 text-sm" />
                    <input value={form.phone} onChange={set('phone')} placeholder="Phone number"
                           className="border theme-border rounded-lg px-3 py-2 text-sm" />
                    <input value={form.username} onChange={set('username')} placeholder="Username" required
                           className="border theme-border rounded-lg px-3 py-2 text-sm" />
                    <select value={form.role} onChange={set('role')} className="border theme-border rounded-lg px-3 py-2 text-sm">
                        <option value="LAB_OFFICER">Lab Officer</option>
                        <option value="TECHNICAL_STAFF">Technical Staff</option>
                    </select>
                    <button type="submit" disabled={busy}
                            className="accent-gradient text-white rounded-lg px-4 py-2 text-sm font-medium btn-press disabled:opacity-50">
                        Add Lab Staff
                    </button>
                </form>
            )}

            <div className="card overflow-hidden">
                <div className="theme-sidebar text-white px-4 py-2 text-sm font-semibold">Lab staff ({staff.length})</div>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                        <thead style={{ backgroundColor: 'var(--surface-soft)' }} className="theme-text-muted uppercase text-xs">
                        <tr>
                            <th className="px-4 py-2">Name</th>
                            <th className="px-4 py-2">Role</th>
                            <th className="px-4 py-2">Email</th>
                            <th className="px-4 py-2">Phone</th>
                            <th className="px-4 py-2">Status</th>
                            <th className="px-4 py-2">Actions</th>
                        </tr>
                        </thead>
                        <tbody className="divide-y theme-border">
                        {staff.map((u) => (
                            <tr key={u.id}>
                                <td className="px-4 py-2 font-medium">{u.fullName}</td>
                                <td className="px-4 py-2">{ROLES[u.role]}</td>
                                <td className="px-4 py-2">{u.email}</td>
                                <td className="px-4 py-2">{u.phoneNumber || '—'}</td>
                                <td className="px-4 py-2">
                                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${u.active ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>
                                        {u.active ? 'ACTIVE' : 'INACTIVE'}
                                    </span>
                                </td>
                                <td className="px-4 py-2 text-right whitespace-nowrap">
                                    <button disabled={busy} onClick={() => beginEdit(u)}
                                            className="text-xs font-medium mr-3" style={{ color: 'var(--accent)' }}>
                                        Edit
                                    </button>
                                    <button disabled={busy}
                                            onClick={() => act(() => updateUser(u.id, { active: !u.active }), u.active ? 'Account deactivated.' : 'Account activated.')}
                                            className={`text-xs font-medium ${u.active ? 'text-red-600' : ''}`} style={u.active ? undefined : { color: 'var(--accent)' }}>
                                        {u.active ? 'Deactivate' : 'Activate'}
                                    </button>
                                </td>
                            </tr>
                        ))}
                        </tbody>
                    </table>
                </div>
                {staff.length === 0 && <p className="text-center theme-text-muted py-6 text-sm">No lab staff yet.</p>}
            </div>
        </div>
    )
}

export default ManageLabStaff
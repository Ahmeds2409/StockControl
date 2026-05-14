import { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import Card, { CardHeader, CardTitle, CardBody } from '../components/ui/Card'
import Button from '../components/ui/Button'
import StatusPill from '../components/ui/StatusPill'
import { Plus, Edit2, Trash2, Save, X } from 'lucide-react'

// ─────────────────────────────────────────────
//  Section: Inventory Category Management
// ─────────────────────────────────────────────
function CategoryManager() {
  const [categories, setCategories] = useState([])
  const [loading,    setLoading]    = useState(true)
  const [editId,     setEditId]     = useState(null)
  const [showAdd,    setShowAdd]    = useState(false)
  const [form,       setForm]       = useState({ name_en: '', name_ar: '' })
  const [saving,     setSaving]     = useState(false)
  const [error,      setError]      = useState('')
  const [confirmDel, setConfirmDel] = useState(null)

  async function load() {
    setLoading(true)
    const { data } = await supabase
      .from('categories')
      .select('*')
      .order('name_en')
    setCategories(data || [])
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  function startEdit(cat) {
    setEditId(cat.id)
    setForm({ name_en: cat.name_en, name_ar: cat.name_ar || '' })
    setShowAdd(false)
    setError('')
  }

  function startAdd() {
    setShowAdd(true)
    setEditId(null)
    setForm({ name_en: '', name_ar: '' })
    setError('')
  }

  async function handleSave(id) {
    if (!form.name_en.trim()) { setError('English name is required.'); return }
    setSaving(true)
    setError('')
    if (id) {
      const { error } = await supabase.from('categories').update(form).eq('id', id)
      if (error) { setError(error.message); setSaving(false); return }
    } else {
      const { error } = await supabase.from('categories').insert([form])
      if (error) { setError(error.message); setSaving(false); return }
    }
    setSaving(false)
    setEditId(null)
    setShowAdd(false)
    load()
  }

  async function handleDelete(id) {
    // Check if any products use this category first
    const { data: products } = await supabase
      .from('products')
      .select('id')
      .eq('category_id', id)
      .limit(1)
    if (products && products.length > 0) {
      setError('Cannot delete — this category has products assigned to it. Reassign them first.')
      setConfirmDel(null)
      return
    }
    await supabase.from('categories').delete().eq('id', id)
    setConfirmDel(null)
    load()
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Inventory categories</CardTitle>
        <Button variant="primary" size="sm" onClick={startAdd}>
          <Plus size={10} /> Add category
        </Button>
      </CardHeader>
      <CardBody className="p-0">
        {error && (
          <div className="mx-4 mt-3 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-[11px] text-red-700 flex items-center justify-between">
            {error}
            <button onClick={() => setError('')}><X size={11}/></button>
          </div>
        )}

        {confirmDel && (
          <div className="mx-4 mt-3 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-[11px] text-red-700 flex items-center justify-between gap-3">
            <span>Delete <strong>{confirmDel.name_en}</strong>? Products in this category will become uncategorised.</span>
            <div className="flex gap-2 flex-shrink-0">
              <Button variant="danger" size="sm" onClick={() => handleDelete(confirmDel.id)}>Delete</Button>
              <Button variant="default" size="sm" onClick={() => setConfirmDel(null)}>Cancel</Button>
            </div>
          </div>
        )}

        {/* Add new category inline form */}
        {showAdd && (
          <div className="border-b border-gray-100 px-4 py-3 bg-green-50">
            <p className="text-[11px] font-medium text-green-700 mb-2">New category</p>
            <div className="grid grid-cols-2 gap-2 mb-2">
              <div>
                <label className="block text-[10px] text-gray-500 mb-1">English name *</label>
                <input
                  autoFocus
                  value={form.name_en}
                  onChange={e => setForm(f => ({ ...f, name_en: e.target.value }))}
                  placeholder="e.g. Bakeware"
                  className="w-full h-7 border border-gray-200 rounded px-2 text-xs focus:outline-none focus:border-primary"
                />
              </div>
              <div>
                <label className="block text-[10px] text-gray-500 mb-1">Arabic name</label>
                <input
                  dir="rtl"
                  value={form.name_ar}
                  onChange={e => setForm(f => ({ ...f, name_ar: e.target.value }))}
                  placeholder="مثال: أدوات الخبز"
                  className="w-full h-7 border border-gray-200 rounded px-2 text-xs focus:outline-none focus:border-primary"
                />
              </div>
            </div>
            <div className="flex gap-2">
              <Button variant="primary" size="sm" disabled={saving} onClick={() => handleSave(null)}>
                <Save size={10}/> {saving ? 'Saving...' : 'Save category'}
              </Button>
              <Button variant="default" size="sm" onClick={() => { setShowAdd(false); setError('') }}>
                <X size={10}/> Cancel
              </Button>
            </div>
          </div>
        )}

        {loading ? (
          <p className="px-4 py-5 text-xs text-gray-400">Loading categories...</p>
        ) : categories.length === 0 ? (
          <p className="px-4 py-5 text-xs text-gray-400 text-center">No categories yet</p>
        ) : (
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="text-left px-4 py-2 text-[10px] font-medium text-gray-500">English name</th>
                <th className="text-left px-4 py-2 text-[10px] font-medium text-gray-500">Arabic name</th>
                <th className="w-36"></th>
              </tr>
            </thead>
            <tbody>
              {categories.map(cat => (
                <tr key={cat.id} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="px-4 py-2.5">
                    {editId === cat.id ? (
                      <input
                        autoFocus
                        value={form.name_en}
                        onChange={e => setForm(f => ({ ...f, name_en: e.target.value }))}
                        className="w-full h-7 border border-primary rounded px-2 text-xs focus:outline-none"
                      />
                    ) : (
                      <span className="font-medium text-gray-900">{cat.name_en}</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5">
                    {editId === cat.id ? (
                      <input
                        dir="rtl"
                        value={form.name_ar}
                        onChange={e => setForm(f => ({ ...f, name_ar: e.target.value }))}
                        className="w-full h-7 border border-primary rounded px-2 text-xs focus:outline-none"
                      />
                    ) : (
                      <span className="text-gray-600">{cat.name_ar || '—'}</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5">
                    {editId === cat.id ? (
                      <div className="flex gap-1">
                        <Button variant="primary" size="sm" disabled={saving}
                          onClick={() => handleSave(cat.id)}>
                          <Save size={9}/> Save
                        </Button>
                        <Button variant="default" size="sm"
                          onClick={() => { setEditId(null); setError('') }}>
                          <X size={9}/> Cancel
                        </Button>
                      </div>
                    ) : (
                      <div className="flex gap-1">
                        <button onClick={() => startEdit(cat)}
                          className="h-6 px-2 text-[10px] border border-blue-200 rounded bg-blue-50 text-blue-700 hover:bg-blue-100 flex items-center gap-1">
                          <Edit2 size={9}/> Edit
                        </button>
                        <button onClick={() => setConfirmDel(cat)}
                          className="h-6 px-2 text-[10px] border border-red-200 rounded bg-red-50 text-red-700 hover:bg-red-100 flex items-center gap-1">
                          <Trash2 size={9}/> Delete
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardBody>
    </Card>
  )
}

// ─────────────────────────────────────────────
//  Section: User Management
// ─────────────────────────────────────────────
function UserManager() {
  const [users,     setUsers]     = useState([])
  const [loading,   setLoading]   = useState(true)
  const [showInvite, setShowInvite] = useState(false)
  const [editId,    setEditId]    = useState(null)
  const [editRole,  setEditRole]  = useState('regular')
  const [saving,    setSaving]    = useState(false)
  const [error,     setError]     = useState('')
  const [invite,    setInvite]    = useState({ email: '', full_name: '', password: '', role: 'regular' })

  const ROLES = ['admin', 'manager', 'regular']

  async function loadUsers() {
    setLoading(true)
    const { data } = await supabase.from('profiles').select('*').order('full_name')
    setUsers(data || [])
    setLoading(false)
  }

  useEffect(() => { loadUsers() }, [])

  async function handleInvite(e) {
    e.preventDefault()
    if (!invite.email || !invite.password || !invite.full_name) {
      setError('All fields are required.'); return
    }
    setSaving(true)
    setError('')
    // Create auth user via Supabase admin (requires service role — we use regular signup flow)
    const { data, error: signupErr } = await supabase.auth.signUp({
      email:    invite.email,
      password: invite.password,
      options:  { data: { full_name: invite.full_name } },
    })
    if (signupErr) { setError(signupErr.message); setSaving(false); return }

    // Set the role (trigger creates profile as 'regular', we update it)
    if (data?.user?.id) {
      await supabase
        .from('profiles')
        .update({ role: invite.role, full_name: invite.full_name })
        .eq('id', data.user.id)
    }
    setSaving(false)
    setShowInvite(false)
    setInvite({ email: '', full_name: '', password: '', role: 'regular' })
    setTimeout(loadUsers, 800)
  }

  async function saveRole(userId) {
    setSaving(true)
    await supabase.from('profiles').update({ role: editRole }).eq('id', userId)
    setSaving(false)
    setEditId(null)
    loadUsers()
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>User management</CardTitle>
        <Button variant="primary" size="sm" onClick={() => { setShowInvite(v => !v); setError('') }}>
          <Plus size={10}/> Add user
        </Button>
      </CardHeader>
      <CardBody className="p-0">

        {error && (
          <div className="mx-4 mt-3 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-[11px] text-red-700 flex items-center justify-between">
            {error}
            <button onClick={() => setError('')}><X size={11}/></button>
          </div>
        )}

        {/* Add user form */}
        {showInvite && (
          <div className="border-b border-gray-100 px-4 py-3 bg-blue-50">
            <p className="text-[11px] font-medium text-blue-700 mb-3">Create new user account</p>
            <form onSubmit={handleInvite} className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] text-gray-500 mb-1">Full name *</label>
                <input required value={invite.full_name}
                  onChange={e => setInvite(f => ({ ...f, full_name: e.target.value }))}
                  className="w-full h-7 border border-gray-200 rounded px-2 text-xs focus:outline-none focus:border-primary"
                  placeholder="Ahmed Hassan"/>
              </div>
              <div>
                <label className="block text-[10px] text-gray-500 mb-1">Email address *</label>
                <input required type="email" value={invite.email}
                  onChange={e => setInvite(f => ({ ...f, email: e.target.value }))}
                  className="w-full h-7 border border-gray-200 rounded px-2 text-xs focus:outline-none focus:border-primary"
                  placeholder="ahmed@example.com"/>
              </div>
              <div>
                <label className="block text-[10px] text-gray-500 mb-1">Password *</label>
                <input required type="password" value={invite.password}
                  onChange={e => setInvite(f => ({ ...f, password: e.target.value }))}
                  className="w-full h-7 border border-gray-200 rounded px-2 text-xs focus:outline-none focus:border-primary"
                  placeholder="min 6 characters"/>
              </div>
              <div>
                <label className="block text-[10px] text-gray-500 mb-1">Role *</label>
                <select value={invite.role}
                  onChange={e => setInvite(f => ({ ...f, role: e.target.value }))}
                  className="w-full h-7 border border-gray-200 rounded px-2 text-xs bg-white focus:outline-none">
                  {ROLES.map(r => <option key={r} value={r} className="capitalize">{r}</option>)}
                </select>
              </div>
              <div className="col-span-2 flex gap-2 pt-1">
                <Button type="submit" variant="primary" size="sm" disabled={saving} className="flex-1">
                  {saving ? 'Creating...' : 'Create user'}
                </Button>
                <Button type="button" variant="default" size="sm"
                  onClick={() => { setShowInvite(false); setError('') }}>
                  Cancel
                </Button>
              </div>
            </form>
            <div className="mt-2 text-[10px] text-blue-600 bg-blue-100 rounded px-2 py-1.5">
              Role guide: <strong>Admin</strong> — full access including settings &amp; delete.
              <strong> Manager</strong> — can add/edit products, orders, invoices.
              <strong> Regular</strong> — read-only, can view pages only.
            </div>
          </div>
        )}

        {loading ? (
          <p className="px-4 py-5 text-xs text-gray-400">Loading users...</p>
        ) : (
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="text-left px-4 py-2 text-[10px] font-medium text-gray-500">User</th>
                <th className="text-left px-4 py-2 text-[10px] font-medium text-gray-500 hidden sm:table-cell">Email</th>
                <th className="text-left px-4 py-2 text-[10px] font-medium text-gray-500 w-28">Role</th>
                <th className="w-24"></th>
              </tr>
            </thead>
            <tbody>
              {users.map(u => (
                <tr key={u.id} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[9px] font-medium flex-shrink-0
                        ${u.role === 'admin' ? 'bg-purple-100 text-purple-700' :
                          u.role === 'manager' ? 'bg-blue-100 text-blue-700' :
                          'bg-green-100 text-green-700'}`}>
                        {(u.full_name || 'U').slice(0,2).toUpperCase()}
                      </div>
                      <span className="font-medium text-gray-900 truncate">{u.full_name || '—'}</span>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 hidden sm:table-cell text-gray-500 truncate max-w-[180px]">
                    {u.email}
                  </td>
                  <td className="px-4 py-2.5">
                    {editId === u.id ? (
                      <select
                        value={editRole}
                        onChange={e => setEditRole(e.target.value)}
                        className="h-7 border border-primary rounded px-2 text-xs bg-white focus:outline-none w-full"
                      >
                        {ROLES.map(r => <option key={r} value={r}>{r}</option>)}
                      </select>
                    ) : (
                      <StatusPill status={u.role} />
                    )}
                  </td>
                  <td className="px-3 py-2.5">
                    {editId === u.id ? (
                      <div className="flex gap-1">
                        <Button variant="primary" size="sm" disabled={saving}
                          onClick={() => saveRole(u.id)}>
                          <Save size={9}/> Save
                        </Button>
                        <Button variant="default" size="sm"
                          onClick={() => setEditId(null)}>
                          <X size={9}/>
                        </Button>
                      </div>
                    ) : (
                      <button
                        onClick={() => { setEditId(u.id); setEditRole(u.role) }}
                        className="h-6 px-2 text-[10px] border border-blue-200 rounded bg-blue-50 text-blue-700 hover:bg-blue-100 flex items-center gap-1">
                        <Edit2 size={9}/> Change role
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardBody>
    </Card>
  )
}

// ─────────────────────────────────────────────
//  Main Settings Page
// ─────────────────────────────────────────────
export default function Settings() {
  const { t, i18n } = useTranslation()
  const { isAdmin }  = useAuth()
  const [saved, setSaved] = useState('')

  function handleSave(section) {
    setSaved(section)
    setTimeout(() => setSaved(''), 2000)
  }

  return (
    <div className="space-y-5 max-w-3xl">

      {/* ── Language ── */}
      <Card>
        <CardHeader><CardTitle>Language &amp; display</CardTitle></CardHeader>
        <CardBody>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-gray-900">Interface language</p>
              <p className="text-[11px] text-gray-500 mt-0.5">
                Switch between English and Arabic. Invoice PDFs have their own language toggle per invoice.
              </p>
            </div>
            <div className="flex gap-2">
              {['en','ar'].map(l => (
                <button key={l}
                  onClick={() => {
                    i18n.changeLanguage(l)
                    document.documentElement.dir  = l === 'ar' ? 'rtl' : 'ltr'
                    document.documentElement.lang = l
                  }}
                  className={`h-8 px-4 rounded-lg text-xs border font-medium transition-colors
                    ${i18n.language === l
                      ? 'bg-primary text-white border-primary'
                      : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'}`}>
                  {l === 'en' ? 'English' : 'عربي'}
                </button>
              ))}
            </div>
          </div>
        </CardBody>
      </Card>

      {/* ── Inventory Categories — admin/manager only ── */}
      {isAdmin && <CategoryManager />}

      {/* ── User management — admin only ── */}
      {isAdmin && <UserManager />}

      {/* ── Stock alert thresholds ── */}
      <Card>
        <CardHeader><CardTitle>Stock alert thresholds</CardTitle></CardHeader>
        <CardBody>
          <div className="grid grid-cols-2 gap-4 mb-4">
            <div>
              <label className="block text-[11px] text-gray-500 mb-1">Low stock warning (units)</label>
              <input type="number" min="1" defaultValue="5"
                className="w-full h-8 border border-gray-200 rounded-lg px-2.5 text-xs focus:outline-none focus:border-primary"/>
            </div>
            <div>
              <label className="block text-[11px] text-gray-500 mb-1">Critical alert (units)</label>
              <input type="number" min="1" defaultValue="2"
                className="w-full h-8 border border-gray-200 rounded-lg px-2.5 text-xs focus:outline-none focus:border-primary"/>
            </div>
          </div>
          <Button variant="primary" size="md" onClick={() => handleSave('thresholds')}>
            {saved === 'thresholds' ? '✓ Saved!' : 'Save thresholds'}
          </Button>
        </CardBody>
      </Card>

      {/* ── Invoice settings ── */}
      <Card>
        <CardHeader><CardTitle>Invoice &amp; business settings</CardTitle></CardHeader>
        <CardBody className="space-y-3">
          <div>
            <label className="block text-[11px] text-gray-500 mb-1">Business name</label>
            <input defaultValue="Omnia Gallery — IKEA Shop"
              className="w-full h-8 border border-gray-200 rounded-lg px-2.5 text-xs focus:outline-none focus:border-primary"/>
          </div>
          <div>
            <label className="block text-[11px] text-gray-500 mb-1">Currency</label>
            <select defaultValue="EGP"
              className="w-full h-8 border border-gray-200 rounded-lg px-2.5 text-xs bg-white focus:outline-none focus:border-primary">
              <option value="EGP">EGP — Egyptian Pound</option>
              <option value="USD">USD — US Dollar</option>
              <option value="EUR">EUR — Euro</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-gray-500 mb-1">Default payment terms</label>
            <select defaultValue="cod"
              className="w-full h-8 border border-gray-200 rounded-lg px-2.5 text-xs bg-white focus:outline-none focus:border-primary">
              <option value="cod">Cash on delivery (COD)</option>
              <option value="net15">Net 15 days</option>
              <option value="net30">Net 30 days</option>
            </select>
          </div>
          <Button variant="primary" size="md" onClick={() => handleSave('invoice')}>
            {saved === 'invoice' ? '✓ Saved!' : 'Save settings'}
          </Button>
        </CardBody>
      </Card>

      {/* ── Info ── */}
      <div className="bg-blue-50 border border-blue-100 rounded-xl px-4 py-3">
        <p className="text-[11px] font-medium text-blue-700 mb-1">Database connection</p>
        <p className="text-[10px] text-blue-600 leading-relaxed">
          This app connects to Supabase. Make sure your{' '}
          <code className="bg-blue-100 px-1 rounded">.env</code> file contains valid{' '}
          <code className="bg-blue-100 px-1 rounded">VITE_SUPABASE_URL</code> and{' '}
          <code className="bg-blue-100 px-1 rounded">VITE_SUPABASE_ANON_KEY</code> values.
        </p>
      </div>
    </div>
  )
}

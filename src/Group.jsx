import { useState } from 'react'
import {
  ArrowLeft,
  ChartNoAxesColumn,
  Eye,
  EyeOff,
  ImagePlus,
  Palette,
  PenLine,
  Plus,
  QrCode,
  Trash2,
} from 'lucide-react'
import { api, go, publicURL } from './api'
import { Alert, Field, Modal } from './ui'

const empty = { name: '', role: '', location: '', photo: '', linkTitle: '', link: '' }

function personFrom(page) {
  return { ...empty, ...page?.fields, name: page?.fields?.name || page?.title || '' }
}

export default function GroupPage({ group, pages, pickMedia, notify, apply }) {
  const members = pages.filter((page) => page.groupId === group.id)
  const [dialog, setDialog] = useState(null)
  const [form, setForm] = useState(empty)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const editing = dialog?.page

  function openPerson(page) {
    setError('')
    setForm(page ? personFrom(page) : empty)
    setDialog({ page })
  }

  function set(key, value) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  async function submitPerson(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const result = await api('/groups/' + group.id, {
        action: editing ? 'update' : 'add',
        ...(editing && { pageId: editing.id }),
        person: form,
      })
      apply(result)
      setDialog(null)
      notify(editing ? 'Person updated' : 'Page added')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function removePerson() {
    setBusy(true)
    setError('')
    try {
      apply(await api('/groups/' + group.id, { action: 'remove', pageId: dialog.page.id }))
      setDialog(null)
      notify('Page deleted')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function removeGroup() {
    setBusy(true)
    setError('')
    try {
      apply(await api('/groups/' + group.id, { action: 'delete' }))
      notify('Group removed. The pages are now on their own.')
      go('/')
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  async function toggle(page) {
    try {
      const updated = await api('/pages/' + page.id, { action: page.live ? 'unpublish' : 'publish' })
      apply({ pages: [updated] })
      notify(page.live ? 'Page unpublished' : 'Your page is live')
    } catch (err) {
      notify(err.message)
    }
  }

  return (
    <main className="shell gallery group-page">
      <button className="text-btn" onClick={() => go('/')}>
        <ArrowLeft size={16} /> Back to pages
      </button>
      <div className="headline">
        <h1>
          {group.name} <span>{members.length}</span>
        </h1>
        <div className="headline-actions">
          <button className="btn" onClick={() => go('/group/' + group.id + '/design')}>
            <Palette size={18} /> Edit design
          </button>
          <button className="btn primary" onClick={() => openPerson(null)}>
            <Plus size={18} /> Add person
          </button>
        </div>
      </div>
      <p className="sub group-note">
        Name, role, location, photo, and the first link belong to each person. Colors, type, and the other
        blocks are shared. A design change shows up as unpublished edits on live pages.
      </p>
      {members.length ? (
        <div className="group-table-wrap">
          <table className="group-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Role</th>
                <th>Location</th>
                <th>Photo</th>
                <th>Status</th>
                <th>Address</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {members.map((page) => {
                const fields = personFrom(page)
                return (
                  <tr key={page.id}>
                    <td>{fields.name}</td>
                    <td>{fields.role || '—'}</td>
                    <td>{fields.location || '—'}</td>
                    <td>{fields.photo ? 'Added' : '—'}</td>
                    <td>
                      {page.live ? 'Live' : 'Draft'}
                      {page.unpublishedChanges ? ' · Unpublished edits' : ''}
                    </td>
                    <td>/p/{page.slug}</td>
                    <td>
                      <div className="row-actions">
                        <button className="icon-btn" title="Edit details" aria-label={'Edit ' + fields.name} onClick={() => openPerson(page)}>
                          <PenLine size={16} />
                        </button>
                        <button className="icon-btn" title={page.live ? 'Unpublish' : 'Publish'} aria-label={(page.live ? 'Unpublish ' : 'Publish ') + fields.name} onClick={() => toggle(page)}>
                          {page.live ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                        <button className="icon-btn" title="QR code" aria-label={'QR code for ' + fields.name} onClick={() => go('/qr/' + page.id)}>
                          <QrCode size={16} />
                        </button>
                        <button className="icon-btn" title="Analytics" aria-label={'Analytics for ' + fields.name} onClick={() => go('/analytics/' + page.id)}>
                          <ChartNoAxesColumn size={16} />
                        </button>
                        {page.live && (
                          <a className="icon-btn" title="View live page" aria-label={'View ' + fields.name} href={publicURL(page)} target="_blank" rel="noreferrer">
                            <Eye size={16} />
                          </a>
                        )}
                        <button className="icon-btn" title="Remove from group" aria-label={'Delete ' + fields.name} onClick={() => { setError(''); setDialog({ remove: page }) }}>
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="sub">Add a person to create their page. It starts as a draft.</p>
      )}
      <button className="text-btn danger-text" onClick={() => { setError(''); setDialog({ drop: true }) }}>
        <Trash2 size={16} /> Remove group
      </button>

      {dialog?.page !== undefined && !dialog.remove && (
        <Modal title={editing ? 'Edit person' : 'Add person'} onClose={() => setDialog(null)} width={480}>
          <form className="stack" onSubmit={submitPerson}>
            <Field label="Name" data-focus required maxLength={120} value={form.name} onChange={(e) => set('name', e.target.value)} />
            <Field label="Role" required={false} maxLength={120} value={form.role} onChange={(e) => set('role', e.target.value)} />
            <Field label="Location" required={false} maxLength={120} value={form.location} onChange={(e) => set('location', e.target.value)} />
            <Field label="Link label" required={false} maxLength={120} value={form.linkTitle} onChange={(e) => set('linkTitle', e.target.value)} placeholder="Portfolio" />
            <Field label="Link" required={false} maxLength={300} value={form.link} onChange={(e) => set('link', e.target.value)} placeholder="https://" />
            <div className="form-row">
              Photo
              <button
                type="button"
                className="btn"
                onClick={() => pickMedia((asset) => set('photo', asset.url))}
              >
                <ImagePlus size={16} /> {form.photo ? 'Change photo' : 'Choose photo'}
              </button>
            </div>
            <Alert error={error} />
            <div className="actions">
              <button type="button" className="btn" onClick={() => setDialog(null)}>Cancel</button>
              <button className="btn primary" disabled={busy}>{busy ? 'Working…' : editing ? 'Save' : 'Add person'}</button>
            </div>
          </form>
        </Modal>
      )}

      {dialog?.remove && (
        <Modal title="Delete page" onClose={() => setDialog(null)}>
          <div className="stack">
            <p className="sub">Delete {dialog.remove.title}, its analytics and QR codes? This can’t be undone.</p>
            <Alert error={error} />
            <div className="actions">
              <button type="button" className="btn" onClick={() => setDialog(null)}>Cancel</button>
              <button type="button" className="btn danger" disabled={busy} onClick={removePerson}>{busy ? 'Working…' : 'Delete page'}</button>
            </div>
          </div>
        </Modal>
      )}

      {dialog?.drop && (
        <Modal title="Remove group" onClose={() => setDialog(null)}>
          <div className="stack">
            <p className="sub">The shared design will be removed. Each page stays in your workspace on its own.</p>
            <Alert error={error} />
            <div className="actions">
              <button type="button" className="btn" onClick={() => setDialog(null)}>Cancel</button>
              <button type="button" className="btn danger" disabled={busy} onClick={removeGroup}>{busy ? 'Working…' : 'Remove group'}</button>
            </div>
          </div>
        </Modal>
      )}
    </main>
  )
}

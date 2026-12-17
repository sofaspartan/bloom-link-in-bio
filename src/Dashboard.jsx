import { useState } from 'react'
import {
  Folder,
  Layers,
  ArrowDownWideNarrow,
  ChartNoAxesColumn,
  Check,
  Copy,
  Ellipsis,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Globe,
  LayoutGrid,
  Link2,
  List,
  MousePointerClick,
  PenLine,
  Plus,
  QrCode,
  SearchX,
  Share2,
  Trash2,
  SquareDashed,
  CopyPlus,
  Files,
  ChevronDown,
} from 'lucide-react'
import { Bio } from './Bio'
import PageLinks from './PageLinks'
import { Alert, Dropdown, Empty, Field, Menu, Modal, SearchBox } from './ui'
import { api, copy, go, publicURL } from './api'
import { demoPages, templates } from './samples'

const slugify = (text) =>
  text
    .trim()
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 80)
    .replace(/^-|-$/g, '')
const compact = (n) =>
  Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n || 0)

function PageDialog({ mode, page, onClose, upsert, remove, notify }) {
  const [title, setTitle] = useState(mode === 'duplicate' ? `${page.title} copy` : page?.title || '')
  const [slug, setSlug] = useState(mode === 'duplicate' ? slugify(title) : page?.slug || '')
  const [changed, setChanged] = useState(false)
  const [choice, choose] = useState('links')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const creating = mode === 'create',
    deleting = mode === 'delete',
    renaming = mode === 'rename'
  const label = {
    create: 'Create page',
    duplicate: 'Duplicate page',
    rename: 'Page settings',
    delete: 'Delete page',
  }[mode]
  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (deleting) {
        await api('/pages/' + page.id, { action: 'delete' })
        remove(page.id)
        notify('Page deleted')
      } else {
        const payload = { title: title.trim(), slug }
        if (!renaming)
          payload.content = page?.content || templates[choice] || demoPages[Number(choice)].content
        const result = await api(renaming ? '/pages/' + page.id : '/pages', payload)
        upsert(result)
        if (creating) go('/edit/' + result.id)
        else notify(renaming ? 'Changes saved' : 'Page duplicated as a draft')
      }
      onClose()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }
  return (
    <Modal title={label} onClose={onClose} width={creating ? 540 : 445}>
      <form onSubmit={submit} className="stack">
        {deleting ? (
          <p className="sub">
            Delete <strong>{page.title}</strong>, its analytics and QR codes? This can’t be undone.
          </p>
        ) : (
          <>
            <Field
              label="Page name"
              data-focus
              maxLength={120}
              placeholder="e.g. My portfolio"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value)
                if (!changed && !renaming) setSlug(slugify(e.target.value))
              }}
            />
            <label className="form-row">
              Page link
              <span className="slug">
                <span>{location.host}/p/</span>
                <input
                  required
                  value={slug}
                  onChange={(e) => {
                    setChanged(true)
                    setSlug(e.target.value.toLowerCase())
                  }}
                  pattern="[a-z0-9]+(-[a-z0-9]+)*"
                  title="Use lowercase letters and numbers separated by single dashes"
                  maxLength={80}
                  placeholder="my-portfolio"
                />
              </span>
            </label>
            {renaming && page.live && page.slug !== slug && (
              <p className="sub">
                Your old page link will stop working. QR codes will follow the new address. Your permanent
                link stays the same.
              </p>
            )}
            {creating && (
              <fieldset className="choices">
                <legend>Start with</legend>
                {[
                  ['links', 'Link in bio', Link2],
                  ['cv', 'Mini CV', FileText],
                  ['blank', 'Blank', SquareDashed],
                ].map(([key, text, Icon]) => (
                  <button type="button" key={key} aria-pressed={choice === key} onClick={() => choose(key)}>
                    <Icon />
                    {text}
                  </button>
                ))}
              </fieldset>
            )}
            {creating && (
              <details className="templates">
                <summary>
                  Use a designed template <ChevronDown size={16} />
                </summary>
                <div>
                  {demoPages.map((sample, i) => (
                    <button
                      key={i}
                      type="button"
                      aria-label={sample.title}
                      aria-pressed={choice === String(i)}
                      onClick={() => choose(String(i))}
                    >
                      <div inert>
                        <Bio content={sample.content} staticView />
                      </div>
                      {choice === String(i) && <Check size={18} />}
                    </button>
                  ))}
                </div>
              </details>
            )}
          </>
        )}
        <Alert error={error} />
        <div className="actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className={`btn ${deleting ? 'danger' : 'primary'}`} disabled={busy}>
            {busy ? 'Working…' : renaming ? 'Save changes' : label}
          </button>
        </div>
      </form>
    </Modal>
  )
}
function Card({ page, open, upsert, notify, guest }) {
  const { live, title, slug, id, content } = page
  const demo = guest && page.sample && !page.views
  const url = publicURL(page)
  const edit = () => go('/edit/' + id)
  const qr = () => go('/qr/' + id)
  const analytics = () => go('/analytics/' + id)
  const copyURL = () => {
    copy(url, notify)
  }
  async function toggle() {
    try {
      upsert(await api('/pages/' + id, { action: live ? 'unpublish' : 'publish' }))
      notify(live ? 'Page unpublished' : 'Your page is live')
    } catch (e) {
      notify(e.message)
    }
  }
  return (
    <article className="page-card">
      <div className="thumbnail">
        <div className="miniature" aria-hidden inert>
          <Bio content={content} staticView />
        </div>
        <span className={'badge' + (live ? ' live' : '')}>{live ? 'Live' : 'Draft'}</span>
        {page.unpublishedChanges && (
          <span className="pending-edits" title="Unpublished changes">
            <PenLine size={13} />
            <span>Unpublished edits</span>
          </span>
        )}
        <button className="open-design" onClick={edit} aria-label={'Edit ' + title}>
          <span>
            <PenLine size={16} />
            Edit page
          </span>
        </button>
      </div>
      <div className="page-info">
        <div className="page-meta">
          <h2>
            <button onClick={edit} title={title}>
              {title}
            </button>
          </h2>
          <Menu
            label={'Actions for ' + title}
            trigger={<Ellipsis size={21} />}
            options={[
              ['Edit page', PenLine, edit],
              ['Page settings', Globe, () => open('rename', page)],
              live && ['View live page', ExternalLink, () => window.open(url, '_blank', 'noopener')],
              live && ['Share page', Share2, () => open('share', page)],
              live && ['Copy link', Link2, copyURL],
              ['Manage QR', QrCode, qr],
              ['Analytics', ChartNoAxesColumn, analytics],
              ['Duplicate', CopyPlus, () => open('duplicate', page)],
              [live ? 'Unpublish' : 'Publish', live ? EyeOff : Globe, toggle],
              ['Delete', Trash2, () => open('delete', page), 'danger-text'],
            ]}
          />
        </div>
        <button
          className="url-copy"
          title={live ? `Copy ${url}` : 'Edit draft address'}
          onClick={live ? copyURL : () => open('rename', page)}
        >
          <span>
            {location.hostname === 'localhost' || location.hostname === '127.0.0.1' ? '' : location.hostname}
            /p/{slug}
          </span>
          {live ? <Copy size={14} /> : <PenLine size={14} />}
        </button>
        <div className="metrics">
          <button onClick={analytics} title={demo ? 'Sample views and clicks' : 'Page views and clicks'}>
            <span>
              <Eye size={16} />
              {compact(demo ? page.sampleViews : page.views)}
              <span className="sr-only"> views</span>
            </span>
            <span>
              <MousePointerClick size={16} />
              {compact(demo ? page.sampleClicks : page.clicks)}
              <span className="sr-only"> clicks</span>
            </span>
          </button>
          <button className="icon-btn" onClick={qr} title="Manage QR" aria-label={'Manage QR for ' + title}>
            <QrCode size={18} />
          </button>
          <button
            className="icon-btn"
            onClick={analytics}
            title="Analytics"
            aria-label={'Analytics for ' + title}
          >
            <ChartNoAxesColumn size={18} />
          </button>
        </div>
      </div>
    </article>
  )
}

export default function Dashboard({ pages, groups = [], guest, notify, upsert, remove, apply }) {
  const [query, search] = useState('')
  const [status, filter] = useState('All statuses')
  const [sort, order] = useState('Last edited')
  const [view, setView] = useState(() => localStorage.getItem('bloom-view') || 'Grid')
  const [dialog, show] = useState(null)
  const [groupName, setGroupName] = useState('')
  const [groupError, setGroupError] = useState('')
  const [groupBusy, setGroupBusy] = useState(false)
  const open = (mode, page) => show({ mode, page })
  async function createGroup(e) {
    e.preventDefault()
    setGroupBusy(true)
    setGroupError('')
    try {
      const result = await api('/groups', { name: groupName.trim() })
      apply(result)
      setGroupName('')
      show(null)
      go('/group/' + result.group.id)
    } catch (err) {
      setGroupError(err.message)
      setGroupBusy(false)
    }
  }
  const create = (
    <div className="headline-actions">
      <Menu
        className="create-menu"
        label="Create"
        align="right"
        buttonClass="btn primary create-btn"
        trigger={
          <>
            <Plus size={18} />
            Create
            <ChevronDown size={16} />
          </>
        }
        options={[
          [
            'Create page',
            FileText,
            () => open('create'),
            null,
            false,
            'A link page, CV, or blank canvas with its own design.',
          ],
          [
            'Create Page Series',
            Layers,
            () => {
              setGroupError('')
              setGroupName('')
              show({ mode: 'group' })
            },
            null,
            false,
            'Many pages that share one design, each with its own address.',
          ],
        ]}
      />
    </div>
  )
  const loose = pages.filter((page) => !page.groupId)
  const needle = query.trim().toLowerCase()
  const visibleGroups = groups.filter((group) => {
    const names = pages.filter((page) => page.groupId === group.id).map((page) => `${page.title} ${page.slug}`).join(' ')
    const matches = `${group.name} ${names}`.toLowerCase().includes(needle)
    if (!matches) return false
    if (status === 'All statuses') return true
    return pages.some((page) => page.groupId === group.id && page.live === (status === 'Live'))
  })
  const visible = loose.filter(
    (p) =>
      (status === 'All statuses' || p.live === (status === 'Live')) &&
      `${p.title} ${p.slug}`.toLowerCase().includes(needle),
  )
  function views(p) {
    return p.views || (guest && p.sampleViews) || 0
  }
  visible.sort((a, b) =>
    sort === 'Name A–Z'
      ? a.title.localeCompare(b.title)
      : sort === 'Most viewed'
        ? views(b) - views(a)
        : b.updated - a.updated,
  )
  return (
    <main className="shell gallery">
      <div className="headline">
        <h1>
          My pages <span>{pages.length}</span>
        </h1>
        {create}
      </div>
      <div className="toolbar">
        <SearchBox placeholder="Search pages..." value={query} onChange={search} />
        <Dropdown
          label="Filter by status"
          value={status}
          onChange={filter}
          options={['All statuses', 'Live', 'Draft']}
        />
        <div className="sort">
          <Dropdown
            label="Sort pages"
            icon={ArrowDownWideNarrow}
            value={sort}
            onChange={order}
            options={['Last edited', 'Name A–Z', 'Most viewed']}
            align="left"
          />
        </div>
        <div className="segmented">
          {[
            ['Grid', LayoutGrid],
            ['List', List],
          ].map(([name, Icon]) => (
            <button
              key={name}
              title={name + ' view'}
              aria-label={name + ' view'}
              aria-pressed={view === name}
              onClick={() => {
                setView(name)
                localStorage.setItem('bloom-view', name)
              }}
            >
              <Icon size={18} />
            </button>
          ))}
        </div>
      </div>
      <div className={'pages ' + (view === 'List' ? 'list' : '')}>
        {visibleGroups.map((group) => {
          const count = pages.filter((page) => page.groupId === group.id).length
          return (
            <article className="page-card" key={group.id}>
              <div className="thumbnail">
                <div className="miniature" aria-hidden inert>
                  <Bio content={group.content} staticView />
                </div>
                <span className="badge live">Group</span>
                <button className="open-design" onClick={() => go('/group/' + group.id)} aria-label={'Open ' + group.name}>
                  <span>
                    <Folder size={16} />
                    Open group
                  </span>
                </button>
              </div>
              <div className="page-info">
                <div className="page-meta">
                  <h2>
                    <button onClick={() => go('/group/' + group.id)} title={group.name}>
                      {group.name}
                    </button>
                  </h2>
                </div>
                <p className="group-count">{count === 1 ? '1 page' : `${count} pages`} · shared design</p>
              </div>
            </article>
          )
        })}
        {visible.map((page) => (
          <Card key={page.id} {...{ page, guest, open, notify, upsert }} />
        ))}
      </div>
      {!visible.length && !visibleGroups.length &&
        (loose.length || groups.length ? (
          <Empty icon={SearchX} title="No matching pages" description="Try a different name or status.">
            <button
              className="btn"
              onClick={() => {
                filter('All statuses')
                search('')
              }}
            >
              Clear filters
            </button>
          </Empty>
        ) : (
          <Empty
            icon={Files}
            title="Create your first page"
            description="Start with a link in bio, a mini CV or a blank page."
          >
            {create}
          </Empty>
        ))}
      {guest && (
        <p className="sample-note">
          Guest workspace · Starter pages include example stats.{' '}
          <button onClick={() => go('/signup')}>Create an account</button> for your own pages.
        </p>
      )}
      {dialog?.mode === 'group' ? (
        <Modal title="Page series" onClose={() => show(null)} width={445}>
          <form className="stack" onSubmit={createGroup}>
            <p className="sub">
              Pages in a series share one design. Each one still has its own address, QR code, and analytics.
            </p>
            <Field
              label="Series name"
              data-focus
              required
              maxLength={120}
              placeholder="e.g. Design team"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
            />
            <Alert error={groupError} />
            <div className="actions">
              <button type="button" className="btn" onClick={() => show(null)}>
                Cancel
              </button>
              <button className="btn primary" disabled={groupBusy}>
                {groupBusy ? 'Working…' : 'Create series'}
              </button>
            </div>
          </form>
        </Modal>
      ) : dialog?.mode === 'share' ? (
        <Modal title="Share page" onClose={() => show(null)}>
          <div className="stack">
            {dialog.page.unpublishedChanges && (
              <p className="sub">
                Visitors will see the last published version. Choose Update in the editor to include your
                latest changes.
              </p>
            )}
            <PageLinks page={dialog.page} onEdit={() => open('rename', dialog.page)} />
          </div>
        </Modal>
      ) : (
        dialog && <PageDialog {...dialog} {...{ upsert, remove, notify }} onClose={() => show(null)} />
      )}
    </main>
  )
}

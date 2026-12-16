import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowLeft,
  ChartNoAxesColumn,
  Copy,
  Download,
  ExternalLink,
  EyeOff,
  FileSpreadsheet,
  Globe,
  ImagePlus,
  MoreHorizontal,
  Palette,
  Plus,
  QrCode,
  Trash2,
  X,
} from 'lucide-react'
import { api, copy, go, publicURL } from './api'
import { BioIcon } from './Bio'
import { iconLabel } from './icons'
import { COLUMN_IDS, SHEET_COLUMNS, normalizeColumns } from './columns'
import { normalizeEmail, normalizeLink, normalizePhone, normalizePhoto, parseDelimited, rowsToPeople, socialIcon, socialIcons, templateCsv } from './sheet'
import { Alert, Modal } from './ui'

function Sheet({ children }) {
  const wrap = useRef(null)
  const track = useRef(null)
  const [thumb, setThumb] = useState({ width: 0, left: 0 })
  const measure = useCallback(() => {
    const el = wrap.current
    const bar = track.current
    if (!el || !bar) return
    const { scrollWidth, clientWidth, scrollLeft } = el
    const trackWidth = bar.clientWidth
    const width = scrollWidth <= clientWidth + 1 ? trackWidth : Math.max(28, (clientWidth / scrollWidth) * trackWidth)
    const max = Math.max(0, trackWidth - width)
    const left = scrollWidth <= clientWidth + 1 ? 0 : (scrollLeft / (scrollWidth - clientWidth)) * max
    setThumb({ width, left })
  }, [])
  useLayoutEffect(() => {
    const el = wrap.current
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    const table = el.querySelector('table')
    if (table) observer.observe(table)
    el.addEventListener('scroll', measure, { passive: true })
    return () => {
      observer.disconnect()
      el.removeEventListener('scroll', measure)
    }
  }, [measure])
  function onPointerDown(event) {
    if (event.button !== 0) return
    const el = wrap.current
    const bar = track.current
    const rect = bar.getBoundingClientRect()
    const thumbWidth = bar.querySelector('span').getBoundingClientRect().width
    const pointer = (clientX) => {
      const max = rect.width - thumbWidth
      const ratio = max <= 0 ? 0 : (clientX - rect.left - thumbWidth / 2) / max
      el.scrollLeft = Math.min(1, Math.max(0, ratio)) * (el.scrollWidth - el.clientWidth)
    }
    pointer(event.clientX)
    event.currentTarget.setPointerCapture(event.pointerId)
    function move(next) {
      pointer(next.clientX)
    }
    function up() {
      event.currentTarget.removeEventListener('pointermove', move)
      event.currentTarget.removeEventListener('pointerup', up)
    }
    event.currentTarget.addEventListener('pointermove', move)
    event.currentTarget.addEventListener('pointerup', up)
  }
  return (
    <div className="group-sheet">
      <div className="group-table-wrap" ref={wrap}>
        {children}
      </div>
      <div className="sheet-bar" ref={track} onPointerDown={onPointerDown} aria-hidden="true">
        <span style={{ width: thumb.width, transform: `translateX(${thumb.left}px)` }} />
      </div>
    </div>
  )
}

function RowMenu({ page, label, notify, onToggle, onRemove }) {
  const [open, setOpen] = useState(false)
  const button = useRef(null)
  const panel = useRef(null)
  const [box, setBox] = useState(null)
  const url = publicURL(page)
  useLayoutEffect(() => {
    if (!open || !button.current) return
    const rect = button.current.getBoundingClientRect()
    const height = panel.current?.offsetHeight ?? 240
    const below = rect.bottom + 6
    const top = below + height > innerHeight - 8 ? Math.max(8, rect.top - height - 6) : below
    setBox({ top, right: Math.max(8, innerWidth - rect.right) })
  }, [open])
  useEffect(() => {
    if (!open) return
    function outside(event) {
      if (button.current?.contains(event.target) || panel.current?.contains(event.target)) return
      setOpen(false)
    }
    function escape(event) {
      if (event.key === 'Escape') {
        setOpen(false)
        button.current?.focus()
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])
  const items = [
    [`Copy /p/${page.slug}`, Copy, () => copy(url, notify)],
    page.live && ['View page', ExternalLink, () => window.open(url, '_blank', 'noopener')],
    ['QR code', QrCode, () => go('/qr/' + page.id)],
    ['Analytics', ChartNoAxesColumn, () => go('/analytics/' + page.id)],
    [page.live ? 'Deactivate' : 'Activate', page.live ? EyeOff : Globe, () => onToggle(page)],
    ['Remove', Trash2, () => onRemove(), 'danger-text'],
  ].filter(Boolean)
  return (
    <>
      <button
        ref={button}
        type="button"
        className="icon-btn"
        aria-label={'More for ' + label}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((current) => !current)}
      >
        <MoreHorizontal size={16} />
      </button>
      {open &&
        createPortal(
          <div
            ref={panel}
            className="menu-panel right row-menu"
            role="menu"
            style={{ position: 'fixed', top: box?.top ?? -9999, right: box?.right ?? 8 }}
          >
            {items.map(([text, Icon, fn, cls]) => (
              <button
                key={text}
                type="button"
                role="menuitem"
                className={cls || ''}
                onClick={() => {
                  setOpen(false)
                  button.current?.focus()
                  fn()
                }}
              >
                <Icon size={17} />
                {text}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  )
}

function ColumnMenu({ columns, onAdd }) {
  const [open, setOpen] = useState(false)
  const button = useRef(null)
  const panel = useRef(null)
  const [box, setBox] = useState(null)
  const available = SHEET_COLUMNS.filter((column) => !columns.includes(column.id))
  useLayoutEffect(() => {
    if (!open || !button.current) return
    const rect = button.current.getBoundingClientRect()
    const height = panel.current?.offsetHeight ?? 280
    const below = rect.bottom + 6
    const top = below + height > innerHeight - 8 ? Math.max(8, rect.top - height - 6) : below
    setBox({ top, right: Math.max(8, innerWidth - rect.right) })
  }, [open, available.length])
  useEffect(() => {
    if (!open) return
    function outside(event) {
      if (button.current?.contains(event.target) || panel.current?.contains(event.target)) return
      setOpen(false)
    }
    function escape(event) {
      if (event.key === 'Escape') {
        setOpen(false)
        button.current?.focus()
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])
  return (
    <>
      <button
        ref={button}
        type="button"
        className="icon-btn"
        aria-label="Add column"
        title="Add column"
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={!available.length}
        onClick={() => setOpen((current) => !current)}
      >
        <Plus size={16} />
      </button>
      {open &&
        available.length > 0 &&
        createPortal(
          <div
            ref={panel}
            className="menu-panel right row-menu"
            role="menu"
            aria-label="Add column"
            style={{ position: 'fixed', top: box?.top ?? -9999, right: box?.right ?? 8 }}
          >
            {available.map((column) => (
              <button
                key={column.id}
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false)
                  button.current?.focus()
                  onAdd(column.id)
                }}
              >
                {column.label}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  )
}

function emptyPerson() {
  return { name: '', role: '', location: '', email: '', work: '', mobile: '', photo: '', linkTitle: '', link: '', socials: [] }
}

function personFrom(page) {
  const fields = page?.fields ?? {}
  return {
    ...emptyPerson(),
    ...fields,
    name: fields.name || page?.title || '',
    socials: Array.isArray(fields.socials)
      ? fields.socials.map((item) => ({ icon: item.icon || 'Globe', url: item.url || '' }))
      : [],
  }
}

function personPayload(fields) {
  return {
    name: fields.name.trim(),
    role: fields.role.trim(),
    location: fields.location.trim(),
    photo: normalizePhoto(fields.photo) ?? fields.photo.trim(),
    email: normalizeEmail(fields.email) ?? fields.email.trim(),
    work: normalizePhone(fields.work) ?? fields.work.trim(),
    mobile: normalizePhone(fields.mobile) ?? fields.mobile.trim(),
    linkTitle: fields.linkTitle.trim(),
    link: normalizeLink(fields.link) ?? fields.link.trim(),
    socials: (fields.socials ?? [])
      .filter((item) => item.url.trim())
      .slice(0, 8)
      .map((item) => ({
        icon: socialIcon(item.icon) || item.icon,
        url: normalizeLink(item.url) ?? item.url.trim(),
      })),
  }
}

function signature(fields) {
  return JSON.stringify(personPayload(fields))
}

function hasDetails(fields) {
  const payload = personPayload(fields)
  return Boolean(
    payload.role ||
      payload.location ||
      payload.photo ||
      payload.email ||
      payload.work ||
      payload.mobile ||
      payload.link ||
      payload.linkTitle ||
      payload.socials.length,
  )
}

function orderedMembers(group, pages, hiddenId) {
  const mine = pages.filter((page) => page.groupId === group.id)
  const byId = new Map(mine.map((page) => [page.id, page]))
  const ordered = []
  const seen = new Set()
  for (const id of group.members ?? []) {
    const page = byId.get(id)
    if (!page || page.id === hiddenId) continue
    seen.add(page.id)
    ordered.push(page)
  }
  for (const page of mine) {
    if (seen.has(page.id) || page.id === hiddenId) continue
    ordered.push(page)
  }
  return ordered
}

function downloadTemplate() {
  const blob = new Blob([templateCsv()], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'bloom-people.csv'
  link.click()
  URL.revokeObjectURL(url)
}

async function rowsFromFile(file) {
  const lower = file.name.toLowerCase()
  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
    const { readSheet } = await import('read-excel-file/browser')
    return readSheet(file)
  }
  return parseDelimited(await file.text())
}

function SocialPop({ anchor, initial, onDismiss }) {
  const [items, setItems] = useState(initial.length ? initial : [{ icon: 'Instagram', url: '' }])
  const [box, setBox] = useState(null)
  const pop = useRef(null)
  const latest = useRef(items)
  const dismiss = useRef(onDismiss)
  latest.current = items
  dismiss.current = onDismiss
  useLayoutEffect(() => {
    function place() {
      const rect = anchor.getBoundingClientRect()
      const width = Math.min(360, window.innerWidth - 24)
      setBox({
        top: Math.min(rect.bottom + 6, window.innerHeight - 280),
        left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)),
      })
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [anchor])
  useEffect(() => {
    const node = pop.current
    node?.querySelector('input')?.focus()
    function outside(event) {
      if (node?.contains(event.target) || anchor.contains(event.target)) return
      dismiss.current(cleaned(latest.current))
    }
    function escape(event) {
      if (event.key === 'Escape') {
        event.stopPropagation()
        dismiss.current(cleaned(latest.current))
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [anchor])
  function update(index, partial) {
    setItems((current) => current.map((item, i) => (i === index ? { ...item, ...partial } : item)))
  }
  return createPortal(
    <div ref={pop} className="social-pop" style={box ?? { visibility: 'hidden' }} role="dialog" aria-label="Social links">
      {items.map((item, index) => (
        <div className="social-pop-row" key={index}>
          <BioIcon name={item.icon} size={18} />
          <select aria-label={`Social icon ${index + 1}`} value={item.icon} onChange={(e) => update(index, { icon: e.target.value })}>
            {socialIcons.map((name) => (
              <option key={name} value={name}>
                {iconLabel(name)}
              </option>
            ))}
          </select>
          <input
            aria-label={`Social link ${index + 1}`}
            value={item.url}
            placeholder="https://"
            spellCheck={false}
            onChange={(e) => update(index, { url: e.target.value })}
          />
          <button
            type="button"
            className="icon-btn"
            aria-label={`Remove social link ${index + 1}`}
            onClick={() => setItems((current) => current.filter((_, i) => i !== index))}
          >
            <X size={16} />
          </button>
        </div>
      ))}
      <button
        type="button"
        className="btn"
        disabled={items.length >= 8}
        onClick={() => {
          const icon = ['Instagram', 'Linkedin', 'Mail', 'Github', 'Youtube', 'TikTok', 'Globe', 'X'].find(
            (name) => !items.some((item) => item.icon === name),
          )
          setItems((current) => [...current, { icon: icon || 'Globe', url: '' }])
        }}
      >
        <Plus size={16} /> Add social
      </button>
      <button type="button" className="btn primary" onClick={() => dismiss.current(cleaned(items))}>
        Done
      </button>
    </div>,
    document.body,
  )
}

function cleaned(items) {
  return items
    .filter((item) => item.url.trim())
    .slice(0, 8)
    .map((item) => ({ icon: socialIcon(item.icon) || item.icon, url: item.url.trim() }))
}

export default function GroupPage({ group, pages, pickMedia, notify, apply }) {
  const [fresh, setFresh] = useState(emptyPerson)
  const [drafts, setDrafts] = useState({})
  const [draftPageId, setDraftPageId] = useState(null)
  const [dialog, setDialog] = useState(null)
  const [preview, setPreview] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [socialFor, setSocialFor] = useState(null)
  const [composing, setComposing] = useState(false)
  const freshRef = useRef(fresh)
  const draftsRef = useRef(drafts)
  const createdRef = useRef(null)
  const lastFields = useRef(new Map())
  const savedRef = useRef(new Map())
  const queues = useRef(new Map())
  const anchors = useRef(new Map())
  const newName = useRef(null)
  freshRef.current = fresh
  draftsRef.current = drafts
  useEffect(() => {
    if (composing) newName.current?.focus()
  }, [composing])
  const members = orderedMembers(group, pages, draftPageId)
  for (const page of pages) {
    if (page.groupId !== group.id || lastFields.current.has(page.id)) continue
    lastFields.current.set(page.id, personFrom(page))
    savedRef.current.set(page.id, signature(personFrom(page)))
  }

  function editFresh(next) {
    const fields = typeof next === 'function' ? next(freshRef.current) : next
    freshRef.current = fields
    setFresh(fields)
  }

  function edit(page, next) {
    const fields = typeof next === 'function' ? next(readFields(page)) : next
    draftsRef.current = { ...draftsRef.current, [page.id]: fields }
    lastFields.current.set(page.id, fields)
    setDrafts(draftsRef.current)
  }

  function readFields(page) {
    return draftsRef.current[page.id] ?? lastFields.current.get(page.id) ?? personFrom(page)
  }

  function enqueue(key, task) {
    const previous = queues.current.get(key) ?? Promise.resolve()
    const next = previous.then(task, task)
    queues.current.set(key, next)
    return next
  }

  function finishNew() {
    createdRef.current = null
    setDraftPageId(null)
    const blank = emptyPerson()
    freshRef.current = blank
    setFresh(blank)
    setComposing(false)
  }

  function clearDraft(pageId) {
    if (!draftsRef.current[pageId]) return
    const next = { ...draftsRef.current }
    delete next[pageId]
    draftsRef.current = next
    setDrafts(next)
  }

  function saveNew(reset) {
    return enqueue('new', async () => {
      try {
        for (;;) {
          const fields = freshRef.current
          const payload = personPayload(fields)
          if (!payload.name) {
            if (reset && hasDetails(fields)) setError('Enter a name to add this person.')
            else if (reset) finishNew()
            return false
          }
          const mark = signature(fields)
          const target = createdRef.current
          if (!(target && savedRef.current.get(target) === mark)) {
            const result = await api('/groups/' + group.id, {
              action: target ? 'update' : 'add',
              ...(target && { pageId: target }),
              person: payload,
            })
            const saved = result.pages[0]
            createdRef.current = saved.id
            setDraftPageId(saved.id)
            lastFields.current.set(saved.id, personFrom(saved))
            savedRef.current.set(saved.id, signature(personFrom(saved)))
            apply(result)
            setError('')
          }
          if (signature(freshRef.current) !== mark) continue
          const row = newName.current?.closest('tr')
          if (reset || !row?.contains(document.activeElement)) finishNew()
          return true
        }
      } catch (err) {
        setError(err.message)
        return false
      }
    })
  }

  function saveExisting(page) {
    return enqueue(page.id, async () => {
      try {
        for (;;) {
          const fields = readFields(page)
          const payload = personPayload(fields)
          if (!payload.name) {
            setError('Enter a name.')
            return false
          }
          const mark = signature(fields)
          if (savedRef.current.get(page.id) === mark) {
            clearDraft(page.id)
            return true
          }
          const result = await api('/groups/' + group.id, { action: 'update', pageId: page.id, person: payload })
          const saved = result.pages[0]
          lastFields.current.set(page.id, personFrom(saved))
          savedRef.current.set(page.id, signature(personFrom(saved)))
          apply(result)
          setError('')
          if (draftsRef.current[page.id] && signature(draftsRef.current[page.id]) !== mark) continue
          clearDraft(page.id)
          return true
        }
      } catch (err) {
        setError(err.message)
        return false
      }
    })
  }

  function commit(page, reset) {
    return page ? saveExisting(page) : saveNew(reset)
  }

  function onRowBlur(event, page) {
    const next = event.relatedTarget
    if (next && (event.currentTarget.contains(next) || next.closest('dialog, .social-pop'))) return
    commit(page, true)
  }

  function onTableKey(event) {
    if (event.key !== 'Enter') return
    const target = event.target
    if (target.closest('.social-pop') || target.tagName === 'BUTTON' || target.tagName === 'SELECT') return
    event.preventDefault()
    const col = target.getAttribute('data-col')
    const nextRow = target.closest('tr')?.nextElementSibling
    const next = col && nextRow?.querySelector(`[data-col="${col}"]`)
    if (next) next.focus()
    else target.blur()
  }

  function choosePhoto(page) {
    pickMedia((asset) => {
      const latest = page ? readFields(page) : freshRef.current
      const next = { ...latest, photo: asset.url }
      if (page) edit(page, next)
      else editFresh(next)
      commit(page, false)
    })
  }

  function applySocials(page, socials) {
    setSocialFor(null)
    const latest = page ? readFields(page) : freshRef.current
    const next = { ...latest, socials }
    if (page) edit(page, next)
    else editFresh(next)
    commit(page, false)
  }

  async function toggle(page) {
    const ok = await commit(page, false)
    if (!ok) return
    try {
      const updated = await api('/pages/' + page.id, { action: page.live ? 'unpublish' : 'publish' })
      apply({ pages: [updated] })
      notify(page.live ? 'Page unpublished' : 'Your page is live')
    } catch (err) {
      notify(err.message)
    }
  }

  async function removePerson() {
    setBusy(true)
    setError('')
    try {
      apply(await api('/groups/' + group.id, { action: 'remove', pageId: dialog.page.id }))
      lastFields.current.delete(dialog.page.id)
      savedRef.current.delete(dialog.page.id)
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

  async function onFile(file) {
    if (!file) return
    setError('')
    const lower = file.name.toLowerCase()
    const excel = lower.endsWith('.xlsx') || lower.endsWith('.xls')
    const text = lower.endsWith('.csv') || lower.endsWith('.tsv') || lower.endsWith('.txt') || file.type.startsWith('text/')
    if (!excel && !text) {
      setError('Upload a CSV or an Excel workbook (.xlsx).')
      return
    }
    if (file.size > 1024 * 1024) {
      setError('That file is larger than 1 MB.')
      return
    }
    try {
      const parsed = rowsToPeople(await rowsFromFile(file))
      setPreview({
        ...parsed,
        people: parsed.people.map((person) => ({ ...person, include: !person.example })),
      })
    } catch {
      setError('That file could not be read. Download the template and save it as CSV or .xlsx.')
    }
  }

  async function runImport() {
    const chosen = preview.people.filter((person) => person.include)
    if (!chosen.length) return
    setBusy(true)
    setError('')
    try {
      let count = 0
      for (let index = 0; index < chosen.length; index += 20) {
        const people = chosen.slice(index, index + 20).map((person) => ({
          name: person.name,
          role: person.role,
          location: person.location,
          photo: person.photo,
          email: person.email,
          work: person.work,
          mobile: person.mobile,
          linkTitle: person.linkTitle,
          link: person.link,
          socials: person.socials,
        }))
        apply(await api('/groups/' + group.id, { action: 'import', people }))
        count += people.length
      }
      setDialog(null)
      setPreview(null)
      notify(count === 1 ? '1 person added' : `${count} people added`)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  function rowFields(page) {
    return drafts[page.id] ?? personFrom(page)
  }

  const columnIds = Array.isArray(group.columns) ? normalizeColumns(group.columns) : COLUMN_IDS
  const columns = SHEET_COLUMNS.filter((column) => columnIds.includes(column.id))

  async function changeColumns(next) {
    setError('')
    try {
      apply(await api('/groups/' + group.id, { columns: next }))
    } catch (err) {
      setError(err.message)
    }
  }

  function renderRow(page, fields, isNew) {
    const label = fields.name || 'new person'
    const write = (key, value) => (page ? edit(page, { ...fields, [key]: value }) : editFresh({ ...fields, [key]: value }))
    const input = (key, props = {}) => (
      <input
        className="sheet-input"
        data-col={key}
        value={fields[key]}
        onChange={(event) => write(key, event.target.value)}
        {...props}
      />
    )
    const cells = {
      name: input('name', {
        ref: isNew ? newName : undefined,
        id: isNew ? 'new-person-name' : undefined,
        'aria-label': `Name for ${label}`,
        placeholder: isNew ? 'New person' : '',
      }),
      role: input('role', { 'aria-label': `Role for ${label}` }),
      location: input('location', { 'aria-label': `Location for ${label}` }),
      email: input('email', {
        type: 'email',
        'aria-label': `Email for ${label}`,
        placeholder: isNew ? 'name@example.com' : '',
        spellCheck: false,
      }),
      work: input('work', {
        type: 'tel',
        'aria-label': `Work phone for ${label}`,
        placeholder: isNew ? '(202) 555-0100' : '',
        spellCheck: false,
      }),
      mobile: input('mobile', {
        type: 'tel',
        'aria-label': `Mobile phone for ${label}`,
        placeholder: isNew ? '(202) 555-0199' : '',
        spellCheck: false,
      }),
      photo: (
        <div className="photo-cell">
          {/^(https:\/\/|\/)/.test(fields.photo) && <img src={fields.photo} alt="" />}
          {input('photo', {
            'aria-label': `Photo for ${label}`,
            placeholder: isNew ? 'https://' : '',
            spellCheck: false,
          })}
          <button type="button" className="icon-btn" aria-label={`Choose photo for ${label}`} onClick={() => choosePhoto(page)}>
            <ImagePlus size={16} />
          </button>
          {fields.photo && (
            <button type="button" className="icon-btn" aria-label={`Remove photo for ${label}`} onClick={() => write('photo', '')}>
              <X size={16} />
            </button>
          )}
        </div>
      ),
      socials: (
        <button
          type="button"
          className="social-pills"
          data-col="socials"
          aria-label={`Social links for ${label}`}
          aria-expanded={socialFor === (page?.id || 'new')}
          ref={(node) => {
            const key = page?.id || 'new'
            if (node) anchors.current.set(key, node)
            else anchors.current.delete(key)
          }}
          onClick={() => setSocialFor((current) => (current === (page?.id || 'new') ? null : page?.id || 'new'))}
        >
          {fields.socials.length ? (
            fields.socials.map((item) => <BioIcon key={item.icon + item.url} name={item.icon} size={16} />)
          ) : (
            <span className="cell-placeholder">Add</span>
          )}
        </button>
      ),
      linkTitle: input('linkTitle', {
        'aria-label': `Link label for ${label}`,
        placeholder: isNew ? 'Portfolio' : '',
      }),
      link: input('link', {
        'aria-label': `Link for ${label}`,
        placeholder: isNew ? 'https://' : '',
        spellCheck: false,
      }),
    }
    return (
      <tr key={page?.id || 'new'} className={isNew ? 'new-row' : undefined} onBlur={(event) => onRowBlur(event, page)}>
        {columns.map((column) => (
          <td key={column.id}>{cells[column.id]}</td>
        ))}
        <td className="row-menu">
          {page && (
            <RowMenu
              page={page}
              label={label}
              notify={notify}
              onToggle={toggle}
              onRemove={() => {
                setError('')
                setDialog({ remove: page })
              }}
            />
          )}
        </td>
      </tr>
    )
  }

  const socialKey = socialFor
  const socialPage = socialKey && socialKey !== 'new' ? members.find((page) => page.id === socialKey) || pages.find((page) => page.id === socialKey) : null
  const socialInitial = socialKey === 'new' ? fresh.socials : socialPage ? rowFields(socialPage).socials : null
  const chosenCount = preview?.people.filter((person) => person.include).length ?? 0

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
          <button
            className="btn"
            onClick={() => {
              setError('')
              setPreview(null)
              setDialog({ import: true })
            }}
          >
            <FileSpreadsheet size={18} /> Import
          </button>
          <button className="btn primary" onClick={() => { setComposing(true); requestAnimationFrame(() => newName.current?.focus()) }}>
            <Plus size={18} /> Add person
          </button>
        </div>
      </div>
      <p className="sub group-note">
        Name, role, location, email, phones, and photo belong to each person. Add column turns on Socials or a link,
        and that block shows up in Edit design. Saving the design updates every live page.
      </p>
      <p className="sub sheet-hint">Each row is a person. Edit a cell, then click away or press Enter to save. Add row adds someone new.</p>
      <Alert error={dialog ? '' : error} />
      <Sheet>
        <table className="group-table" onKeyDown={onTableKey} style={{ minWidth: columns.length * 168 + 56 }}>
          <caption className="sr-only">People in {group.name}</caption>
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column.id}>
                  <span className="col-head">
                    {column.label}
                    {!column.locked && (
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Remove ${column.label} column`}
                        title="Remove column"
                        onClick={() => changeColumns(columnIds.filter((id) => id !== column.id))}
                      >
                        <X size={14} />
                      </button>
                    )}
                  </span>
                </th>
              ))}
              <th className="row-menu">
                <ColumnMenu columns={columnIds} onAdd={(id) => changeColumns([...columnIds, id])} />
              </th>
            </tr>
          </thead>
          <tbody>
            {members.map((page) => renderRow(page, rowFields(page), false))}
            {composing ? (
              renderRow(null, fresh, true)
            ) : (
              <tr className="add-row">
                <td>
                  <button type="button" className="add-row-btn" onClick={() => setComposing(true)}>
                    Add row
                  </button>
                </td>
                {columns.slice(1).map((column) => (
                  <td key={column.id} />
                ))}
                <td className="row-menu" />
              </tr>
            )}
          </tbody>
        </table>
      </Sheet>
      <button className="text-btn danger-text" onClick={() => { setError(''); setDialog({ drop: true }) }}>
        <Trash2 size={16} /> Remove group
      </button>

      {socialKey && socialInitial && anchors.current.get(socialKey) && (
        <SocialPop
          key={socialKey}
          anchor={anchors.current.get(socialKey)}
          initial={socialInitial}
          onDismiss={(socials) => applySocials(socialPage, socials)}
        />
      )}

      {dialog?.import && (
        <Modal title="Import people" onClose={() => { setDialog(null); setPreview(null) }} width={720}>
          <div className="stack">
            <p className="sub">
              Download the template and add one person per row. It opens in Excel, Google Sheets, and Numbers. Social
              columns take an icon name such as Instagram, Linkedin, or Mail, plus a link. Upload the CSV or Excel file
              when it is filled in.
            </p>
            <button type="button" className="btn" onClick={downloadTemplate}>
              <Download size={16} /> Download template
            </button>
            <div
              className="drop-sheet"
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault()
                onFile(event.dataTransfer.files?.[0])
              }}
            >
              <strong>Drop a CSV or Excel file</strong>
              <label className="btn">
                Choose file
                <input
                  type="file"
                  accept=".csv,.tsv,.txt,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  hidden
                  onChange={(event) => {
                    onFile(event.target.files?.[0])
                    event.target.value = ''
                  }}
                />
              </label>
            </div>
            {preview && (
              <>
                {preview.errors.length > 0 && <Alert error={preview.errors.map((item) => item.message).join(' ')} />}
                {preview.people.length > 0 && (
                  <div className="import-checks">
                    {preview.people.map((person) => (
                      <label key={person.row}>
                        <input
                          type="checkbox"
                          checked={person.include}
                          onChange={() =>
                            setPreview((current) => ({
                              ...current,
                              people: current.people.map((item) =>
                                item.row === person.row ? { ...item, include: !item.include } : item,
                              ),
                            }))
                          }
                        />
                        <span>
                          {person.name}
                          {person.role ? ` · ${person.role}` : ''}
                          {person.location ? ` · ${person.location}` : ''}
                          {person.email ? ` · ${person.email}` : ''}
                          {person.socials.length ? ` · ${person.socials.map((item) => item.icon).join(', ')}` : ''}
                          {person.example ? ' · example row' : ''}
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </>
            )}
            <Alert error={error} />
            <div className="actions">
              <button type="button" className="btn" onClick={() => { setDialog(null); setPreview(null) }}>
                Cancel
              </button>
              <button type="button" className="btn primary" disabled={busy || !chosenCount} onClick={runImport}>
                {busy ? 'Working…' : chosenCount ? `Add ${chosenCount} ${chosenCount === 1 ? 'person' : 'people'}` : 'Add people'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {dialog?.remove && (
        <Modal title="Delete page" onClose={() => setDialog(null)}>
          <div className="stack">
            <p className="sub">Delete {dialog.remove.title}, its analytics and QR codes? This can’t be undone.</p>
            <Alert error={error} />
            <div className="actions">
              <button type="button" className="btn" onClick={() => setDialog(null)}>Cancel</button>
              <button type="button" className="btn danger" disabled={busy} onClick={removePerson}>
                {busy ? 'Working…' : 'Delete page'}
              </button>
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
              <button type="button" className="btn danger" disabled={busy} onClick={removeGroup}>
                {busy ? 'Working…' : 'Remove group'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </main>
  )
}

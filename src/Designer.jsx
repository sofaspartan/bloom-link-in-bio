import { useEffect, useRef, useState } from 'react'
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Briefcase,
  ChartNoAxesCombined,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  ClipboardPaste,
  CloudCheck,
  CloudUpload,
  Copy,
  CopyPlus,
  Crop,
  Eye,
  EyeOff,
  FileText,
  GripVertical,
  Grid2X2,
  Image,
  ImagePlus,
  Images,
  Layers3,
  LayoutDashboard,
  Link2,
  LoaderCircle,
  Minus,
  Monitor,
  MoveVertical,
  NotebookText,
  Palette,
  PencilLine,
  Phone,
  Plus,
  QrCode,
  Redo2,
  Rocket,
  Rss,
  Search,
  Shapes,
  Share2,
  Smartphone,
  Trash2,
  Type,
  Undo2,
  UserRound,
  Video,
  X,
} from 'lucide-react'
import { Bio, BioIcon, arrows, galleryRatios } from './Bio'
import {
  CONTACT_KINDS,
  contactItems,
  defaultContactIcon,
  newContactItem,
  nextContactLabel,
} from './contact'
import { buttonIconNames, iconLabel, socialIconNames } from './icons'
import CropDialog from './CropDialog'
import PageLinks from './PageLinks'
import './designer.css'

const library = {
  profile: [
    'Profile',
    UserRound,
    { title: 'Your name', description: 'A little about you', image: '', shape: 'circle' },
  ],
  link: ['Button', Link2, { title: 'New button', url: '', icon: '', action: 'url' }],
  socials: ['Socials', Share2, { items: [{ icon: 'Instagram', url: '' }] }],
  contact: ['Contact', Phone, { title: 'Contact', layout: 'list', email: '', work: '', mobile: '' }],
  text: ['Text', Type, { title: 'Heading', description: 'Write something here.' }],
  image: ['Image', Image, { image: '', title: '', url: '' }],
  gallery: ['Gallery', Images, { items: [], columns: 2 }],
  video: ['Video', Video, { url: '', title: 'Watch my video' }],
  file: ['File', FileText, { title: 'Download file', url: '' }],
  experience: ['Experience', Briefcase, { title: 'Your role', description: 'Company', date: 'Present' }],
  post: ['Post', NotebookText, { title: 'New post', description: '', url: '', image: '' }],
  rss: ['RSS feed', Rss, { title: 'Latest posts', url: '' }],
  divider: ['Divider', Minus, {}],
  spacer: ['Spacer', MoveVertical, { height: 24 }],
}
const sections = {
  Essentials: ['profile', 'link', 'socials', 'contact', 'text'],
  Media: ['image', 'gallery', 'video', 'file'],
  Content: ['experience', 'post', 'rss'],
  Layout: ['divider', 'spacer'],
}
const tabs = { blocks: ['Blocks', Shapes], layers: ['Layers', Layers3], design: ['Design', Palette] }
const fonts = ['Inter', 'DM Sans', 'Georgia', 'Space Grotesk', 'Courier New']
const fontFamily = (font) =>
  ['Inter', 'DM Sans', 'Space Grotesk'].includes(font)
    ? `${font} Variable`
    : font === 'Georgia'
      ? 'Georgia, "Lora Variable", serif'
      : '"Courier New", monospace'
const themes = [
  ['Lilac', '#eee9ff', '#261c45', '#7046ed', '#ffffff', 'DM Sans', 16],
  ['Minimal', '#ffffff', '#191923', '#191923', '#ffffff', 'Inter', 8],
  ['Dusk', '#20202c', '#ffffff', '#ded4ff', '#201833', 'Space Grotesk', 36],
  ['Peach', '#ffebe3', '#5b2d25', '#ac412e', '#ffffff', 'Georgia', 36],
  ['Sage', '#e3efe4', '#1f4034', '#ffffff', '#1f4034', 'DM Sans', 12],
  ['Butter', '#fff1b5', '#262416', '#262416', '#fff1b5', 'Space Grotesk', 0],
  ['Lagoon', '#d2f6f6', '#093d4a', '#086477', '#ffffff', 'DM Sans', 32],
  ['Berry', '#521a3d', '#ffeaf4', '#ffb0d2', '#40142e', 'Georgia', 12],
  ['Cobalt', '#2341c2', '#ffffff', '#ffffff', '#1b339c', 'Space Grotesk', 4],
  ['Clay', '#f3dfd0', '#462d20', '#853d25', '#fffaf4', 'Georgia', 8],
  ['Matcha', '#dceeaa', '#263411', '#31431e', '#f8ffe8', 'Inter', 20],
  ['Ink', '#131517', '#ffffff', '#e6ff64', '#131517', 'Space Grotesk', 36],
  ['Linen', '#f8f3e9', '#473d32', '#e3d8c4', '#3a3025', 'Georgia', 0],
  ['Orchid', '#f6dbff', '#421c4d', '#762c8f', '#ffffff', 'DM Sans', 24],
  ['Marine', '#102940', '#edfbff', '#86deef', '#102940', 'Inter', 10],
  ['Rose', '#ffe4e7', '#601529', '#a61e42', '#ffffff', 'Georgia', 36],
  ['Forest', '#153b32', '#e8fff9', '#d0e4ba', '#17382d', 'DM Sans', 6],
  ['Paper', '#f1f0ec', '#242421', '#30302e', '#ffffff', 'Courier New', 0],
]
const perPage = 6
const themePages = Math.ceil(themes.length / perPage)
const themeOptions = themes.map(([name, bg, text, button, buttonText, font, radius]) => ({
  name,
  settings: { bg, text, button, buttonText, font, radius, image: '' },
}))

// Keep undo snapshots independent of publishing state. Merge rapid edits to the same input.
function useDraft(page, save, notify) {
  const [doc, setDoc] = useState(() => ({ title: page.title, content: page.content }))
  const current = useRef(doc)
  const saved = useRef(doc)
  const past = useRef([])
  const future = useRef([])
  const group = useRef({})
  const queue = useRef(Promise.resolve())
  const timer = useRef()
  const [status, setStatus] = useState('saved')
  const [busy, setBusy] = useState(false)
  const [live, setLive] = useState(page.live)
  const [slug, setSlug] = useState(page.slug)
  const [error, setError] = useState('')
  const writer = useRef(save)
  useEffect(() => {
    writer.current = save
  }, [save])

  function enqueue(extra) {
    const task = queue.current.then(async () => {
      const snapshot = current.current
      setError('')
      if (!extra && snapshot === saved.current) {
        setStatus('saved')
        return true
      }
      setStatus('saving')
      try {
        const result = await writer.current({
          ...snapshot,
          title: snapshot.title.trim() || 'Untitled',
          ...extra,
        })
        saved.current = snapshot
        setLive(result.live)
        setSlug(result.slug)
        setStatus(snapshot === current.current ? 'saved' : 'dirty')
        return true
      } catch (error) {
        setError(error.message || 'Could not save. Please try again.')
        setStatus(current.current === saved.current ? 'saved' : 'error')
        notify(error.message || 'Could not save. Please try again.')
        return false
      }
    })
    queue.current = task
    return task
  }

  function apply(next) {
    current.current = next
    setDoc(next)
    setStatus('dirty')
    clearTimeout(timer.current)
    timer.current = setTimeout(() => enqueue(), 550)
  }

  function edit(partial, key) {
    const now = Date.now()
    if (!key || key !== group.current.key || now - group.current.at > 800) {
      past.current = [...past.current.slice(-79), current.current]
    }
    group.current = { key, at: now }
    future.current = []
    apply({ ...current.current, ...partial })
  }

  function step(redo = false) {
    const [from, to] = redo ? [future, past] : [past, future]
    if (!from.current.length) return
    group.current = {}
    to.current.push(current.current)
    apply(from.current.pop())
  }

  async function flush(extra) {
    clearTimeout(timer.current)
    setBusy(true)
    const ok = await enqueue(extra)
    setBusy(false)
    return ok
  }

  useEffect(() => {
    function warn(e) {
      if (current.current === saved.current) return
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => {
      window.removeEventListener('beforeunload', warn)
      clearTimeout(timer.current)
      if (current.current !== saved.current) enqueue()
    }
  }, [])

  return {
    doc,
    edit,
    step,
    flush,
    busy,
    status,
    unpublishedChanges: live && (page.unpublishedChanges || status !== 'saved'),
    live,
    slug,
    error,
    canUndo: !!past.current.length,
    canRedo: !!future.current.length,
  }
}

function Tool({ icon: Icon, label, ...props }) {
  return (
    <button type="button" className="ds-tool" title={label} aria-label={label} {...props}>
      <Icon size={17} />
    </button>
  )
}

function Field({ label, value, change, area, ...props }) {
  const Input = area ? 'textarea' : 'input'
  return (
    <label className="ds-field">
      {label}
      <Input className="field" value={value ?? ''} onChange={(e) => change(e.target.value)} {...props} />
    </label>
  )
}

function Range({ label, value, min = 0, max, change, suffix = 'px' }) {
  return (
    <label className="ds-range">
      <span>{label}</span>
      <output>
        {value}
        {suffix}
      </output>
      <input type="range" min={min} max={max} value={value} onChange={(e) => change(+e.target.value)} />
    </label>
  )
}

function Choices({ label, value, options, change }) {
  return (
    <div className="ds-field">
      {label}
      <div className="ds-choices" role="group" aria-label={label}>
        {options.map(([val, name, Icon]) => (
          <button key={String(val)} aria-pressed={val === value} onClick={() => change(val)}>
            {Icon && <Icon size={16} />}
            {name}
          </button>
        ))}
      </div>
    </div>
  )
}

function MediaField({ label, value, change, pickMedia, file = false, onCrop }) {
  return (
    <div className="ds-field">
      {label}
      <div className="ds-media">
        <button
          aria-label={`${value ? 'Replace' : 'Choose'} ${file ? 'file' : 'image'}: ${label}`}
          onClick={() => pickMedia((asset) => change(asset.url), file ? 'file' : 'image')}
        >
          {value && !file ? (
            <img src={value} alt="" />
          ) : file ? (
            <FileText size={20} />
          ) : (
            <ImagePlus size={20} />
          )}
          {value ? 'Replace' : 'Choose'} {file ? 'file' : 'image'}
        </button>
        {value && onCrop && <Tool label={`Crop ${label.toLowerCase()}`} icon={Crop} onClick={onCrop} />}
        {value && <Tool label={`Remove ${label.toLowerCase()}`} icon={X} onClick={() => change('')} />}
      </div>
    </div>
  )
}

function Color({ label, value, change }) {
  const [hex, setHex] = useState(value)
  useEffect(() => setHex(value), [value])
  return (
    <div className="ds-color">
      <span>{label}</span>
      <div>
        <input type="color" aria-label={label} value={value} onChange={(e) => change(e.target.value)} />
        <input
          type="text"
          aria-label={`${label} hex code`}
          maxLength={7}
          value={hex}
          onBlur={() => setHex(value)}
          onChange={(e) => {
            setHex(e.target.value)
            if (/^#?[\da-f]{6}$/i.test(e.target.value)) change('#' + e.target.value.replace('#', ''))
          }}
        />
      </div>
    </div>
  )
}

function DesignPanel({ style, update, pickMedia }) {
  const field = (key) => ({ value: style[key], change: (value) => update({ [key]: value }, key) })
  const selected = themeOptions.findIndex(({ settings }) =>
    Object.entries(settings).every(([key, val]) => (style[key] ?? '') === val),
  )
  const [page, setPage] = useState(() => Math.max(0, Math.floor(selected / perPage)))
  const start = page * perPage
  return (
    <div className="ds-panel-body">
      <section className="ds-section">
        <h3>Page themes</h3>
        <div className="ds-themes">
          {themeOptions.slice(start, start + perPage).map(({ name, settings }, index) => {
            const { bg, text, button, font, radius } = settings
            return (
              <button key={name} aria-pressed={selected === start + index} onClick={() => update(settings)}>
                <span style={{ backgroundColor: bg, color: text, fontFamily: fontFamily(font) }}>
                  Aa
                  <i style={{ backgroundColor: button, borderRadius: radius }} />
                </span>
                {name}
              </button>
            )
          })}
        </div>
        <nav className="ds-theme-nav" aria-label="Theme pages">
          <Tool
            label="Previous themes"
            icon={ChevronLeft}
            onClick={() => setPage((page + themePages - 1) % themePages)}
          />
          {Array.from({ length: themePages }, (_, i) => (
            <button
              key={i}
              aria-label={`Theme page ${i + 1}`}
              aria-current={i === page ? 'page' : undefined}
              onClick={() => setPage(i)}
            />
          ))}
          <span className="sr-only" aria-live="polite">
            Theme page {page + 1} of {themePages}
          </span>
          <Tool label="Next themes" icon={ChevronRight} onClick={() => setPage((page + 1) % themePages)} />
        </nav>
      </section>
      <section className="ds-section">
        <h3>Background</h3>
        <Color label="Page color" {...field('bg')} />
        <MediaField label="Background image" pickMedia={pickMedia} {...field('image')} />
        {style.image && <Range label="Dark overlay" suffix="%" max={100} {...field('shade')} />}
      </section>
      <section className="ds-section">
        <h3>Typography</h3>
        <label className="ds-field">
          Font
          <select
            className="field"
            value={style.font}
            style={{ fontFamily: fontFamily(style.font) }}
            onChange={(e) => update({ font: e.target.value })}
          >
            {fonts.map((font) => (
              <option key={font} style={{ fontFamily: fontFamily(font) }}>
                {font}
              </option>
            ))}
          </select>
        </label>
        <Range label="Font size" min={14} max={20} {...field('size')} />
        <Color label="Text color" {...field('text')} />
      </section>
      <section className="ds-section">
        <h3>Link buttons</h3>
        <Color label="Button color" {...field('button')} />
        <Color label="Label color" {...field('buttonText')} />
        <Range label="Corner radius" max={40} {...field('radius')} />
      </section>
      <section className="ds-section">
        <h3>Layout</h3>
        <Range label="Space between blocks" max={48} {...field('gap')} />
        <Range label="Top padding" max={160} {...field('top')} />
      </section>
    </div>
  )
}

const iconsPerPage = 18

function IconPicker({ value, change, label = 'Icon', options = ['', ...buttonIconNames] }) {
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(() => {
    const index = options.indexOf(value || '')
    return index < 0 ? 0 : Math.floor(index / iconsPerPage)
  })
  const needle = query.trim().toLowerCase()
  const filtered = options.filter((icon) => iconLabel(icon).toLowerCase().includes(needle))
  const pages = Math.max(1, Math.ceil(filtered.length / iconsPerPage))
  const current = Math.min(page, pages - 1)
  const visible = filtered.slice(current * iconsPerPage, current * iconsPerPage + iconsPerPage)
  const dots =
    pages <= 5
      ? Array.from({ length: pages }, (_, i) => i)
      : Array.from({ length: 5 }, (_, i) => Math.min(pages - 5, Math.max(0, current - 2)) + i)
  return (
    <div className="ds-field">
      {label}
      {options.length > iconsPerPage && (
        <input
          className="field"
          type="search"
          placeholder="Search icons"
          aria-label={`Search ${label.toLowerCase()}`}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setPage(0)
          }}
        />
      )}
      {visible.length ? (
        <div className="ds-icon-grid" role="group" aria-label={label}>
          {visible.map((icon) => (
            <button
              className="ds-tool"
              key={icon || 'none'}
              title={iconLabel(icon)}
              aria-label={iconLabel(icon)}
              aria-pressed={(icon || '') === (value || '')}
              onClick={() => change(icon)}
            >
              {icon ? <BioIcon name={icon} size={17} /> : <X size={17} />}
            </button>
          ))}
        </div>
      ) : (
        <p className="ds-note">No matching icons.</p>
      )}
      {pages > 1 && (
        <nav className="ds-theme-nav" aria-label={`${label} pages`}>
          <Tool
            label="Previous icons"
            icon={ChevronLeft}
            onClick={() => setPage((current + pages - 1) % pages)}
          />
          {dots.map((i) => (
            <button
              key={i}
              aria-label={`Icon page ${i + 1}`}
              aria-current={i === current ? 'page' : undefined}
              onClick={() => setPage(i)}
            />
          ))}
          <span className="ds-page-count">
            {current + 1} / {pages}
          </span>
          <span className="sr-only" aria-live="polite">
            Icon page {current + 1} of {pages}
          </span>
          <Tool label="Next icons" icon={ChevronRight} onClick={() => setPage((current + 1) % pages)} />
        </nav>
      )}
    </div>
  )
}

function ItemList({ block, setItems, pickMedia }) {
  const { items } = block
  const social = block.type === 'socials'
  const name = social ? 'social link' : 'image'
  function add() {
    if (social) {
      const network = ['Instagram', 'Youtube', 'TikTok', 'Twitter', 'Facebook', 'Linkedin'].find(
        (net) => !items.some((item) => item.icon === net),
      )
      setItems([...items, { icon: network || 'Globe', url: '' }])
    } else {
      pickMedia((asset) => setItems([...items, { image: asset.url, url: '', title: '' }]))
    }
  }
  return (
    <>
      {items.map((item, index) => {
        const update = (partial) =>
          setItems(
            items.map((old, i) => (i === index ? { ...old, ...partial } : old)),
            index + Object.keys(partial)[0],
          )
        function move(offset) {
          const next = [...items]
          next.splice(index, 1)
          next.splice(index + offset, 0, item)
          setItems(next)
        }
        return (
          <div className="ds-item" key={index}>
            <div className="ds-row">
              <strong>
                {social ? 'Link' : 'Image'} {index + 1}
              </strong>
              <Tool icon={ArrowUp} label={`Move ${name} up`} disabled={!index} onClick={() => move(-1)} />
              <Tool
                icon={ArrowDown}
                label={`Move ${name} down`}
                disabled={index === items.length - 1}
                onClick={() => move(1)}
              />
              <Tool
                icon={Trash2}
                label={`Remove ${name}`}
                onClick={() => setItems(items.filter((_, i) => index !== i))}
              />
            </div>
            {social ? (
              <label className="ds-network">
                <BioIcon name={item.icon} size={20} />
                <select
                  aria-label="Social icon"
                  className="field"
                  value={item.icon}
                  onChange={(e) => update({ icon: e.target.value })}
                >
                  {socialIconNames.map((key) => (
                    <option key={key}>{key}</option>
                  ))}
                </select>
              </label>
            ) : (
              <>
                <MediaField
                  pickMedia={pickMedia}
                  label="Photo"
                  value={item.image}
                  change={(image) => update({ image })}
                />
                <Field label="Caption" value={item.title} change={(title) => update({ title })} />
              </>
            )}
            <Field label="URL" value={item.url} placeholder="https://" change={(url) => update({ url })} />
          </div>
        )
      })}
      <button className="btn ds-add-item" onClick={add}>
        <Plus size={16} /> Add {name}
      </button>
    </>
  )
}

function ProfileFields({ block, update, pickMedia, layout }) {
  const [cropping, setCropping] = useState(null)
  const shape = block.shape ?? 'circle'
  function photo(key, label) {
    return (
      <MediaField
        label={label}
        pickMedia={pickMedia}
        value={block[key]}
        change={(src) => update({ [key]: src, [`${key}Crop`]: undefined })}
        onCrop={() => setCropping(key)}
      />
    )
  }
  return (
    <>
      <Choices
        label="Profile layout"
        value={!!block.withCover}
        options={[
          [false, 'Profile'],
          [true, 'With cover'],
        ]}
        change={(withCover) => update({ withCover })}
      />
      {block.withCover && photo('cover', 'Cover photo')}
      <Choices
        label="Photo shape"
        value={shape}
        options={[
          ['circle', 'Circle'],
          ['square', 'Square'],
          ['none', 'Hidden'],
        ]}
        change={(shape) => update({ shape })}
      />
      {(layout || shape !== 'none') && photo('image', 'Profile photo')}
      {layout && (
        <p className="ds-note">
          Each person's photo in the group sheet fills this profile photo. It does not change the cover.
        </p>
      )}
      {shape === 'square' && (
        <Range
          label="Photo corner radius"
          max={50}
          suffix="%"
          value={block.avatarRadius ?? 16}
          change={(avatarRadius) => update({ avatarRadius }, 'avatarRadius')}
        />
      )}
      {((shape !== 'none' && block.image) || (block.withCover && block.cover)) && (
        <p className="ds-note">
          <Crop size={14} /> Use the crop button to zoom and reposition each photo.
        </p>
      )}
      {cropping && (
        <CropDialog
          src={block[cropping]}
          cover={cropping === 'cover'}
          shape={shape}
          radius={block.avatarRadius}
          value={block[`${cropping}Crop`]}
          onClose={() => setCropping(null)}
          onApply={(crop) => {
            update({ [`${cropping}Crop`]: crop })
            setCropping(null)
          }}
        />
      )}
    </>
  )
}

function ContactMethods({ block, update, layout }) {
  const [adding, setAdding] = useState('phone')
  const buttons = block.layout === 'buttons'
  const items = contactItems(block)
  function commit(next, key) {
    const valueOf = (id) => {
      const match = next.find((item) => item.id === id)
      return typeof match?.value === 'string' ? match.value : ''
    }
    update({ items: next, email: valueOf('email'), work: valueOf('work'), mobile: valueOf('mobile') }, key)
  }
  function patch(index, partial, key) {
    commit(
      items.map((item, i) => (i === index ? { ...item, ...partial } : item)),
      key || Object.keys(partial)[0],
    )
  }
  function move(index, offset) {
    const next = [...items]
    const [item] = next.splice(index, 1)
    next.splice(index + offset, 0, item)
    commit(next)
  }
  return (
    <>
      <label className="ds-check">
        <input
          type="checkbox"
          checked={block.showTitle !== false}
          onChange={(e) => update({ showTitle: e.target.checked }, 'showTitle')}
        />
        Show title
      </label>
      <Choices
        label="Contact style"
        value={buttons ? 'buttons' : 'list'}
        options={[
          ['list', 'List'],
          ['buttons', 'Buttons'],
        ]}
        change={(mode) => update({ layout: mode }, 'layout')}
      />
      {items.map((item, index) => {
        const kind = CONTACT_KINDS.some(([id]) => id === item.kind)
          ? item.kind
          : item.id === 'email'
            ? 'email'
            : item.id === 'work' || item.id === 'mobile'
              ? 'phone'
              : 'other'
        const fromSheet = layout && (item.id === 'email' || item.id === 'work' || item.id === 'mobile')
        const valueLabel = kind === 'email' ? 'Email' : kind === 'phone' ? 'Phone number' : 'Link'
        const valueMode = kind === 'email' ? 'email' : kind === 'phone' ? 'tel' : 'url'
        const valueHint =
          kind === 'email' ? 'name@example.com' : kind === 'phone' ? '(202) 555-0100' : 'https://'
        return (
          <div className="ds-item" key={item.id || index}>
            <div className="ds-row">
              <strong>{item.label || 'Contact'}</strong>
              <Tool icon={ArrowUp} label="Move contact method up" disabled={!index} onClick={() => move(index, -1)} />
              <Tool
                icon={ArrowDown}
                label="Move contact method down"
                disabled={index === items.length - 1}
                onClick={() => move(index, 1)}
              />
              <Tool
                icon={Trash2}
                label="Remove contact method"
                onClick={() => commit(items.filter((_, i) => i !== index))}
              />
            </div>
            <label className="ds-field">
              Type
              <select
                className="field"
                aria-label={`Type for ${item.label || 'contact method'}`}
                value={kind}
                onChange={(e) => {
                  const nextKind = e.target.value
                  patch(index, {
                    kind: nextKind,
                    icon: defaultContactIcon(nextKind),
                    label: nextContactLabel(item, nextKind),
                  })
                }}
              >
                {CONTACT_KINDS.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <Field
              label="Label"
              placeholder="Work, Mobile, Studio…"
              value={item.label || ''}
              change={(label) => patch(index, { label }, 'label')}
            />
            <Field
              label={valueLabel}
              inputMode={valueMode}
              autoComplete={kind === 'email' ? 'email' : kind === 'phone' ? 'tel' : 'url'}
              placeholder={valueHint}
              value={item.value || ''}
              change={(value) => patch(index, { value }, 'value')}
            />
            {fromSheet && (
              <p className="ds-note">This row is filled from each person's matching column on the group sheet.</p>
            )}
            {buttons && (
              <>
                <IconPicker
                  label="Icon"
                  value={item.icon || ''}
                  change={(icon) => patch(index, { icon }, 'icon')}
                />
                <IconPicker
                  label="Arrow icon"
                  options={['', ...Object.keys(arrows)]}
                  value={item.showArrow === false ? '' : item.arrow || 'ArrowUpRight'}
                  change={(arrow) => patch(index, arrow ? { arrow, showArrow: true } : { showArrow: false }, 'arrow')}
                />
              </>
            )}
            {!buttons && (
              <label className="ds-field">
                Icon
                <select
                  className="field"
                  aria-label={`Icon for ${item.label || 'contact method'}`}
                  value={item.icon || defaultContactIcon(kind)}
                  onChange={(e) => patch(index, { icon: e.target.value }, 'icon')}
                >
                  {[
                    ...new Set(
                      [item.icon, 'Mail', 'Phone', 'Smartphone', 'MessageCircle', 'Globe', ...socialIconNames].filter(Boolean),
                    ),
                  ].map((name) => (
                      <option key={name} value={name}>
                        {iconLabel(name)}
                      </option>
                    ))}
                </select>
              </label>
            )}
          </div>
        )
      })}
      <label className="ds-field">
        Add a method
        <select className="field" aria-label="Contact method to add" value={adding} onChange={(e) => setAdding(e.target.value)}>
          {CONTACT_KINDS.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <button type="button" className="btn ds-add-item" onClick={() => commit([...items, newContactItem(adding)])}>
        Add method
      </button>
      <p className="ds-note">
        Email opens a message and a phone number starts a call. A link, social profile, or other method opens its address.
      </p>
      {layout && (
        <p className="ds-note">
          Dropping Email, Work, or Mobile here removes that row from every page. Other methods stay as you set them.
        </p>
      )}
    </>
  )
}

function BlockPanel({ block, update, pickMedia, actions, index, count, pageRadius, pageText, pageAlign, layout }) {
  const { type, hidden } = block
  const defaults = library[type][2]
  const field = (key, fallback) => ({
    value: block[key] ?? defaults[key] ?? fallback,
    change: (value) => update({ [key]: value }, key),
  })
  const isProfile = type === 'profile'
  const urlLabel = { video: 'YouTube URL', rss: 'Feed URL', file: 'File URL' }
  return (
    <>
      <div className="ds-actions">
        <Tool label="Move up" icon={ArrowUp} onClick={() => actions.move(index - 1)} disabled={!index} />
        <Tool
          label="Move down"
          icon={ArrowDown}
          onClick={() => actions.move(index + 1)}
          disabled={index === count - 1}
        />
        <Tool
          label={hidden ? 'Show block' : 'Hide block'}
          icon={hidden ? EyeOff : Eye}
          onClick={actions.toggle}
          aria-pressed={!!hidden}
        />
        <span />
        <Tool label="Copy block" icon={Copy} onClick={actions.copy} />
        <Tool label="Duplicate block" icon={CopyPlus} onClick={actions.duplicate} />
        <Tool label="Delete block" icon={Trash2} onClick={actions.remove} />
      </div>
      <div className="ds-panel-body">
        <section className="ds-section">
          {hidden && <p className="ds-note">This block is hidden from visitors.</p>}
          {type !== 'spacer' && (
            <Choices
              label="Alignment"
              options={[
                ['left', 'Left', AlignLeft],
                ['center', 'Center', AlignCenter],
                ['right', 'Right', AlignRight],
              ]}
              value={block.align === 'left' || block.align === 'center' || block.align === 'right' ? block.align : pageAlign}
              change={(align) => update({ align }, 'align')}
            />
          )}
          {isProfile && <ProfileFields {...{ block, update, pickMedia, layout }} />}
          {'title' in defaults && <Field label={isProfile ? 'Name' : 'Title'} {...field('title')} />}
          {type === 'contact' && <ContactMethods block={block} update={update} layout={layout} />}
          {type === 'experience' && <Field label="Date" {...field('date')} />}
          {'description' in defaults && (
            <Field area rows={4} label={isProfile ? 'Bio' : 'Description'} {...field('description')} />
          )}
          {type === 'file' && <MediaField label="File" file pickMedia={pickMedia} {...field('url')} />}
          {type === 'link' && (
            <Choices
              label="Button type"
              value={['email', 'phone', 'social'].includes(block.action) ? block.action : 'url'}
              options={[
                ['url', 'Link'],
                ['email', 'Email'],
                ['phone', 'Phone'],
                ['social', 'Social'],
              ]}
              change={(action) => {
                const icons = { url: '', email: 'Mail', phone: 'Phone', social: 'Instagram' }
                const keep = action === 'social' && socialIconNames.includes(block.icon)
                update({ action, icon: keep ? block.icon : icons[action] }, 'action')
              }}
            />
          )}
          {'url' in defaults && (
            <Field
              label={
                type === 'link'
                  ? { email: 'Email', phone: 'Phone number', social: 'Profile URL' }[block.action] || 'Link URL'
                  : urlLabel[type] || 'Link URL'
              }
              inputMode={
                type === 'link' ? { email: 'email', phone: 'tel', social: 'url' }[block.action] || 'url' : 'url'
              }
              autoComplete={type === 'link' && block.action === 'email' ? 'email' : type === 'link' && block.action === 'phone' ? 'tel' : undefined}
              placeholder={
                type === 'link'
                  ? { email: 'name@example.com', phone: '(202) 555-0100', social: 'https://' }[block.action] || 'https://'
                  : 'https://'
              }
              {...field('url')}
            />
          )}
          {type === 'rss' && (
            <p className="ds-note">
              Use an HTTPS RSS or Atom feed that allows browser access (CORS). If the source blocks access,
              visitors see a link to the feed instead.
            </p>
          )}
          {type === 'link' && <IconPicker {...field('icon')} />}
          {['link', 'file'].includes(type) && (
            <IconPicker
              label="Arrow icon"
              options={['', ...Object.keys(arrows)]}
              value={
                block.showArrow === false
                  ? ''
                  : block.arrow || (type === 'file' ? 'Download' : 'ArrowUpRight')
              }
              change={(arrow) => update(arrow ? { arrow, showArrow: true } : { showArrow: false })}
            />
          )}
          {type === 'link' && layout && (
            <p className="ds-note">
              On a group, the sheet's link label and link fill the first button. Choose the type that matches those links.
            </p>
          )}
          {['image', 'link', 'post'].includes(type) && (
            <MediaField
              label={type === 'link' ? 'Thumbnail' : 'Image'}
              pickMedia={pickMedia}
              {...field('image')}
            />
          )}
          {type === 'gallery' && (
            <>
              <Choices
                label="Gallery layout"
                options={[
                  ['grid', 'Grid', Grid2X2],
                  ['masonry', 'Masonry', LayoutDashboard],
                ]}
                {...field('layout', 'grid')}
              />
              {block.layout !== 'masonry' && (
                <label className="ds-field">
                  Image ratio
                  <select
                    className="field"
                    value={block.ratio ?? '1 / 1'}
                    onChange={(e) => update({ ratio: e.target.value })}
                  >
                    {Object.entries(galleryRatios).map(([ratio, name]) => (
                      <option key={ratio} value={ratio}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <Choices
                label="Columns"
                options={[
                  [1, '1'],
                  [2, '2'],
                  [3, '3'],
                  [4, '4'],
                ]}
                {...field('columns')}
              />
              <Range
                label="Image corner radius"
                max={40}
                {...field('galleryRadius', Math.min(pageRadius ?? 14, 14))}
              />
            </>
          )}
          {'items' in defaults && (
            <ItemList block={block} pickMedia={pickMedia} setItems={(items, key) => update({ items }, key)} />
          )}
          {type === 'spacer' && <Range label="Spacer height" min={4} max={160} {...field('height')} />}
          {type === 'divider' && (
            <>
              <Range label="Thickness" min={1} max={12} {...field('thickness', 1)} />
              <Choices
                label="Line style"
                options={[
                  ['solid', 'Solid'],
                  ['dashed', 'Dashed'],
                  ['dotted', 'Dotted'],
                ]}
                {...field('lineStyle', 'solid')}
              />
              <Color
                label="Line color"
                value={/^#[\da-f]{6}$/i.test(block.lineColor || '') ? block.lineColor : pageText || '#191923'}
                change={(lineColor) => update({ lineColor })}
              />
              {block.lineColor && (
                <button className="btn" onClick={() => update({ lineColor: '' })}>
                  Match page text
                </button>
              )}
              <Range label="Opacity" min={8} max={100} suffix="%" {...field('lineOpacity', 25)} />
              <Choices
                label="Line length"
                options={[
                  ['full', 'Full'],
                  ['medium', 'Medium'],
                  ['short', 'Short'],
                ]}
                {...field('lineWidth', 'full')}
              />
            </>
          )}
        </section>
      </div>
    </>
  )
}

function Card({ type, add }) {
  const [label, Icon] = library[type]
  const { listeners, attributes, setNodeRef, isDragging } = useDraggable({
    id: `add-${type}`,
    data: { type },
  })
  return (
    <button
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={`ds-card ds-${type}`}
      onClick={() => add(type)}
      aria-label={`Add ${label}`}
      data-dragging={isDragging}
    >
      <Icon size={23} />
      <span>{label}</span>
      <Plus className="ds-plus" size={14} />
    </button>
  )
}

function Library({ add }) {
  const [query, setQuery] = useState('')
  const match = (type) => library[type][0].toLowerCase().includes(query.trim().toLowerCase())
  return (
    <div className="ds-panel-body ds-library">
      <label className="ds-search">
        <Search size={17} />
        <input
          aria-label="Search blocks"
          type="search"
          placeholder="Search blocks"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <p className="ds-help">Drag or click a block to add it.</p>
      {Object.entries(sections).map(([name, types]) => {
        const visible = types.filter(match)
        return (
          visible.length > 0 && (
            <section key={name}>
              <h3>{name}</h3>
              <div className="ds-card-grid">
                {visible.map((type) => (
                  <Card key={type} add={add} type={type} />
                ))}
              </div>
            </section>
          )
        )
      })}
      {!Object.keys(library).some(match) && <p className="ds-note">No matching blocks.</p>}
    </div>
  )
}

function Layers({ blocks, select, selected, update, open, move }) {
  return (
    <div className="ds-panel-body ds-layers">
      {!blocks.length && (
        <button className="btn" onClick={open}>
          <Plus size={16} />
          Add your first block
        </button>
      )}
      {blocks.map((block, index) => {
        const [name, Icon] = library[block.type]
        return (
          <div key={block.id} className="ds-layer" data-active={selected === block.id}>
            <button title={block.title || name} onClick={() => select(block.id)}>
              <Icon size={17} />
              <span>{block.title || name}</span>
            </button>
            <Tool
              icon={ArrowUp}
              label={`Move ${name} up`}
              disabled={!index}
              onClick={() => move(index, index - 1)}
            />
            <Tool
              icon={ArrowDown}
              label={`Move ${name} down`}
              disabled={index === blocks.length - 1}
              onClick={() => move(index, index + 1)}
            />
            <Tool
              icon={block.hidden ? EyeOff : Eye}
              label={`${block.hidden ? 'Show' : 'Hide'} ${name}`}
              onClick={() => update(block.id, { hidden: !block.hidden })}
            />
          </div>
        )
      })}
    </div>
  )
}

function EditableBlock({ block, node, select, active, drop }) {
  const [label] = library[block.type]
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: block.id,
    data: { type: block.type, blockId: block.id },
  })
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className="ds-block"
      data-builder-id={block.id}
      data-active={active}
      data-dragging={isDragging}
      data-drop={drop}
      aria-label={`Edit ${label}: ${[block.date, block.title, block.description].filter(Boolean).join(' ')}`}
      onClickCapture={(e) => {
        e.preventDefault()
        e.stopPropagation()
        select(block.id)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          select(block.id)
        }
      }}
    >
      <div inert>
        {block.hidden ? (
          <span className="ds-hidden">
            <EyeOff size={14} /> {block.title || label}
          </span>
        ) : (
          node
        )}
      </div>
      <span className="ds-grip">
        <GripVertical size={15} />
      </span>
    </div>
  )
}

function Canvas({ content, selected, select, dropAt, canvas, addFirst, reserveProfile }) {
  const { setNodeRef, isOver } = useDroppable({ id: 'canvas' })
  return (
    <div className="ds-frame">
      <div className="ds-scroll" ref={canvas}>
        <div className="ds-sheet" ref={setNodeRef} data-over={isOver}>
          <Bio
            content={content}
            reserveProfile={reserveProfile}
            wrapBlock={(block, node, index) => {
              const last = content.blocks.length - 1
              const drop = dropAt === index ? 'before' : index === last && dropAt === last + 1 ? 'after' : ''
              return (
                <EditableBlock
                  key={block.id}
                  block={block}
                  node={node}
                  select={select}
                  active={selected === block.id}
                  drop={drop}
                />
              )
            }}
          />
          {!content.blocks.length && (
            <button className="ds-empty" onClick={addFirst}>
              <span>
                <Plus size={24} />
              </span>
              Add your first block
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

function DragBadge({ type }) {
  const [label, Icon] = library[type]
  return (
    <div className="ds-badge">
      <Icon size={17} />
      {label}
    </div>
  )
}

function Share({ page, draft, visit, close, publish, success }) {
  const dialog = useRef(null)
  const { live, slug, flush, busy, error } = draft
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(slug)
  const [confirm, setConfirm] = useState(false)
  const valid = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)

  useEffect(() => {
    const node = dialog.current
    node.showModal()
    return () => node.close()
  }, [])

  async function saveSlug(e) {
    e.preventDefault()
    if (valid && (await flush({ slug: value }))) {
      setEditing(false)
    }
  }

  return (
    <dialog
      ref={dialog}
      className="ds-share"
      aria-label="Share page"
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
    >
      <div>
        <div className="ds-row">
          <h2>{live && success ? 'Your page is live!' : 'Share page'}</h2>
          <Tool label="Close sharing" icon={X} onClick={close} />
        </div>
        <p>
          {!live
            ? 'Publish your page to make this link available.'
            : draft.unpublishedChanges
              ? 'Visitors see the last published version. Update the page to share your latest changes.'
              : 'Anyone with either link can see your published page.'}
        </p>
        {editing ? (
          <form onSubmit={saveSlug}>
            <Field
              label="Page address"
              value={value}
              maxLength={80}
              autoFocus
              change={(v) => setValue(v.toLowerCase())}
            />
            <p>
              {!valid
                ? 'Use letters, numbers and single hyphens between words.'
                : live
                  ? 'Your old page address will stop working. Your permanent link and QR codes stay the same.'
                  : `Your link will end in /p/${value}.`}
            </p>
            <div className="ds-row">
              <button className="btn" type="button" onClick={() => setEditing(false)}>
                Cancel
              </button>
              <button className="btn primary" disabled={busy || !valid}>
                Save URL
              </button>
            </div>
          </form>
        ) : (
          <>
            {(!live || draft.unpublishedChanges) && (
              <button className="btn primary" disabled={busy} onClick={publish}>
                <Rocket size={16} />
                {live ? 'Update live page' : 'Publish page'}
              </button>
            )}
            <PageLinks
              page={page}
              onEdit={() => {
                setValue(slug)
                setEditing(true)
              }}
            />
            <div className="ds-links">
              <button disabled={busy} onClick={() => visit('/qr/')}>
                <QrCode size={18} />
                QR codes
                <ChevronRight size={16} />
              </button>
              <button disabled={busy} onClick={() => visit('/analytics/')}>
                <ChartNoAxesCombined size={18} />
                Analytics
                <ChevronRight size={16} />
              </button>
            </div>
            {live &&
              (confirm ? (
                <>
                  <p>Unpublish this page? Visitors will lose access, but your draft will be kept.</p>
                  <div className="ds-row">
                    <button className="btn" onClick={() => setConfirm(false)}>
                      Cancel
                    </button>
                    <button
                      className="btn danger"
                      disabled={busy}
                      onClick={async () => {
                        if (await flush({ action: 'unpublish' })) close()
                      }}
                    >
                      Unpublish
                    </button>
                  </div>
                </>
              ) : (
                <button className="ds-unpublish" onClick={() => setConfirm(true)}>
                  Unpublish page
                </button>
              ))}
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    </dialog>
  )
}

function Preview({ content, close }) {
  const [device, setDevice] = useState('mobile')
  return (
    <div className="ds-preview">
      <header className="ds-bar">
        <button className="btn" onClick={close} autoFocus>
          <ArrowLeft size={17} />
          Back to editor
        </button>
        <Choices
          label="Preview"
          options={[
            ['mobile', 'Mobile', Smartphone],
            ['desktop', 'Desktop', Monitor],
          ]}
          value={device}
          change={setDevice}
        />
      </header>
      <div className="ds-workspace" data-device={device}>
        <div className="ds-frame">
          <div className="ds-scroll">
            <Bio content={content} />
          </div>
        </div>
      </div>
    </div>
  )
}

function Toolbar({ draft, visit, publish, preview, share, layout }) {
  const { busy, doc, edit, status, flush, canUndo, canRedo, step, live } = draft
  const [StatusIcon, statusText] = {
      saved: [
      CloudCheck,
      layout ? 'Design saved' : live ? (draft.unpublishedChanges ? 'Unpublished edits' : 'Published') : 'Draft saved',
    ],
    dirty: [CloudUpload, 'Saving…'],
    saving: [LoaderCircle, 'Saving…'],
    error: [CircleAlert, 'Retry save'],
  }[status]
  return (
    <header className="ds-bar">
      <Tool
        icon={ArrowLeft}
        label={layout ? 'Back to group' : 'Back to pages'}
        disabled={busy}
        onClick={() => visit(layout ? 'group' : '/')}
      />
      <span className="ds-rule" />
      <div className="ds-heading">
        <label>
          <span aria-hidden>{doc.title || 'Untitled'}</span>
          <input
            aria-label={layout ? 'Group name' : 'Page title'}
            placeholder="Untitled"
            value={doc.title}
            maxLength={120}
            size={1}
            onChange={(e) => edit({ title: e.target.value }, 'pageTitle')}
            onBlur={() => {
              const title = doc.title.trim() || 'Untitled'
              if (title !== doc.title) edit({ title }, 'pageTitle')
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.target.blur()
            }}
          />
          <PencilLine size={14} />
        </label>
        <button
          className="ds-status"
          aria-live="polite"
          disabled={status !== 'error'}
          onClick={() => flush()}
        >
          <StatusIcon size={15} />
          {statusText}
        </button>
      </div>
      <div className="ds-history">
        <Tool icon={Undo2} label="Undo" disabled={!canUndo || busy} onClick={() => step()} />
        <Tool icon={Redo2} label="Redo" disabled={!canRedo || busy} onClick={() => step(true)} />
      </div>
      <span className="ds-rule" />
      <button className="btn" onClick={preview} aria-label="Preview">
        <Eye size={17} />
        <span>Preview</span>
      </button>
      {!layout && (
        <button className="btn" onClick={share} aria-label="Share">
          <Share2 size={16} />
          <span>Share</span>
        </button>
      )}
      {layout ? (
        <button
          className="btn primary"
          onClick={() => flush({}).then((ok) => ok && visit('group'))}
          disabled={busy}
        >
          Done
        </button>
      ) : (
        <button className="btn primary" onClick={publish} disabled={busy}>
          {busy ? <LoaderCircle size={16} /> : <Rocket size={16} />}
          {live ? 'Update' : 'Publish'}
        </button>
      )}
    </header>
  )
}

// Return the slot between two blocks, including above the first and below the last.
function insertionPoint(viewport, pointer) {
  if (!viewport || !pointer) return null
  const { x, y } = pointer
  const bounds = viewport.getBoundingClientRect()
  if (x < bounds.left || y < bounds.top || x > bounds.right || y > bounds.bottom) return null
  const nodes = viewport.querySelectorAll('[data-builder-id]')
  for (let i = 0; i < nodes.length; i++) {
    const rect = nodes[i].getBoundingClientRect()
    if (y < rect.top + rect.height / 2) return i
  }
  return nodes.length
}

function dragOffset({ transform, activatorEvent, activeNodeRect }) {
  if (!activatorEvent || !activeNodeRect) return transform
  const start = activatorEvent.touches?.[0] || activatorEvent
  return {
    ...transform,
    x: transform.x + start.clientX - activeNodeRect.left + 10,
    y: transform.y + start.clientY - activeNodeRect.top + 10,
  }
}

export default function Designer({ page, save, go, notify, pickMedia, layout }) {
  const draft = useDraft(page, save, notify)
  const {
    doc: { content },
    edit,
    step,
    flush,
    live,
    busy,
  } = draft
  const { blocks, style } = content
  const [selected, setSelected] = useState(null)
  const [clipboard, setClipboard] = useState(null)
  const [tab, setTab] = useState('blocks')
  const [side, setSide] = useState('left')
  const [sheet, setSheet] = useState(false)
  const [modal, setModal] = useState(null)
  const [dragging, setDragging] = useState(null)
  const [dropAt, setDropAt] = useState(null)
  const pointer = useRef(null)
  const canvas = useRef(null)
  const searchPanel = useRef(null)
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 240, tolerance: 7 } }),
  )
  const index = blocks.findIndex((b) => b.id === selected)
  const block = blocks[index]

  async function publish() {
    if (await flush({ action: 'publish' })) {
      setModal('published')
      if (live) notify('Published changes')
    }
  }
  async function visit(path) {
    if (!(await flush())) return
    if (path === 'group') go('/group/' + page.id)
    else if (path === '/') go('/')
    else go(path + page.id)
  }

  function showTab(name) {
    setSelected(null)
    setSide(name === 'design' ? 'right' : 'left')
    if (name !== 'design') setTab(name)
    setSheet(true)
  }

  function close() {
    setSheet(false)
    setSide('left')
    setSelected(null)
  }

  function revealBlock(id) {
    requestAnimationFrame(() => {
      if (!canvas.current) return
      const target = [...canvas.current.querySelectorAll('[data-builder-id]')].find(
        (el) => el.dataset.builderId === id,
      )
      target?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    })
  }
  function select(id, reveal = false) {
    setSelected(id)
    setSide('right')
    setSheet(true)
    if (reveal) revealBlock(id)
  }

  function saveBlocks(next, group) {
    edit({ content: { ...content, blocks: next } }, group)
  }
  function update(id, attrs, field) {
    saveBlocks(
      blocks.map((b) => (b.id === id ? { ...b, ...attrs } : b)),
      field && `${id}-${field}`,
    )
  }
  function changeStyle(attrs, key) {
    edit({ content: { ...content, style: { ...style, ...attrs } } }, key)
  }
  function insert(data, at = block ? index + 1 : blocks.length) {
    const next = [...blocks]
    const id = crypto.randomUUID()
    next.splice(at, 0, { ...data, id })
    saveBlocks(next)
    select(id, true)
  }
  function add(type, at) {
    insert({ type, ...library[type][2] }, at)
  }
  function move(from, to, inLayers = false) {
    if (from < 0 || from === to || to < 0 || to >= blocks.length) return
    const next = [...blocks]
    next.splice(to, 0, ...next.splice(from, 1))
    saveBlocks(next)
    if (inLayers) revealBlock(blocks[from].id)
    else select(blocks[from].id, true)
  }
  const actions = {
    move: (to) => move(index, to),
    remove: () => {
      saveBlocks(blocks.filter((b) => b.id !== selected))
      close()
    },
    duplicate: () => insert(block),
    toggle: () => update(selected, { hidden: !block.hidden }),
    copy: () => {
      setClipboard(block)
      notify('Block copied')
    },
  }

  useEffect(() => {
    function keys(e) {
      if (e.defaultPrevented || busy || dragging) return
      if (modal) {
        if (modal === 'preview' && e.key === 'Escape') setModal(null)
        return
      }
      if (!e.target.closest('.ds-editor') && e.target !== document.body) return
      if (e.key === 'Escape') return close()
      if (e.target.closest('input, textarea, select, [contenteditable]')) return
      const key = e.key.toLowerCase()
      if (e.ctrlKey || e.metaKey) {
        if (key === 'z' || key === 'y') step(e.shiftKey || key === 'y')
        else if (key === 'c' && block) actions.copy()
        else if (key === 'd' && block) actions.duplicate()
        else if (key === 'v' && clipboard) insert(clipboard)
        else if (key === 's') flush()
        else return
        e.preventDefault()
      } else if (block && (key === 'delete' || key === 'backspace')) {
        e.preventDefault()
        actions.remove()
      }
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  })

  function clearDrag() {
    setDragging(null)
    setDropAt(null)
    pointer.current = null
  }
  function onDrop({ active }) {
    const at = insertionPoint(canvas.current, pointer.current)
    clearDrag()
    if (at == null) return
    const { type, blockId } = active.data.current
    if (!blockId) return add(type, at)
    const from = blocks.findIndex((b) => b.id === blockId)
    move(from, at > from ? at - 1 : at)
  }

  return (
    <div className="ds-editor">
      <div className="ds-shell" inert={modal === 'preview' || busy}>
        <Toolbar
          draft={draft}
          visit={visit}
          publish={publish}
          preview={() => setModal('preview')}
          share={() => setModal('share')}
          layout={layout}
        />
        <DndContext
          sensors={sensors}
          collisionDetection={(args) => {
            pointer.current = args.pointerCoordinates
            return pointerWithin(args)
          }}
          onDragStart={(e) => setDragging(e.active.data.current.type)}
          onDragCancel={clearDrag}
          onDragMove={() => setDropAt(insertionPoint(canvas.current, pointer.current))}
          onDragEnd={onDrop}
        >
          <div className="ds-layout" data-side={side} data-sheet={sheet} data-drag={!!dragging}>
            <nav className="ds-tabs" aria-label="Editor panels">
              {Object.entries(tabs).map(([name, [label, Icon]]) => (
                <button
                  key={name}
                  aria-pressed={name === 'design' ? side === 'right' && !block : tab === name}
                  onClick={() => showTab(name)}
                >
                  <Icon size={17} />
                  {label}
                </button>
              ))}
            </nav>
            <button className="ds-shade" aria-label="Close panel" onClick={close} />
            <aside className="ds-left" ref={searchPanel}>
              <header className="ds-panel-head ds-mobile">
                <h2>{tabs[tab][0]}</h2>
                <Tool icon={X} label="Close panel" onClick={close} />
              </header>
              {tab === 'blocks' ? (
                <Library add={add} />
              ) : (
                <Layers
                  blocks={blocks}
                  select={(id) => select(id, true)}
                  selected={selected}
                  update={update}
                  move={(from, to) => move(from, to, true)}
                  open={() => showTab('blocks')}
                />
              )}
              {clipboard && (
                <button className="ds-paste" onClick={() => insert(clipboard)}>
                  <ClipboardPaste size={16} />
                  Paste {library[clipboard.type][0].toLowerCase()}
                </button>
              )}
            </aside>
            <main className="ds-workspace" onClick={close}>
              <Canvas
                content={content}
                reserveProfile={!!layout}
                selected={selected}
                select={select}
                canvas={canvas}
                dropAt={dropAt}
                addFirst={(e) => {
                  e.stopPropagation()
                  showTab('blocks')
                  requestAnimationFrame(() => searchPanel.current.querySelector('input')?.focus())
                }}
              />
            </main>
            <aside className="ds-right">
              <header className="ds-panel-head">
                {block ? (
                  <>
                    <Tool icon={ChevronLeft} label="Back to design" onClick={close} />
                    <h2>Edit {library[block.type][0].toLowerCase()}</h2>
                    <button className="ds-done" onClick={close}>
                      Done
                    </button>
                  </>
                ) : (
                  <>
                    <Palette size={18} />
                    <h2>Page design</h2>
                    <span className="ds-mobile">
                      <Tool icon={X} label="Close design" onClick={close} />
                    </span>
                  </>
                )}
              </header>
              {block ? (
                <BlockPanel
                  key={block.id}
                  block={block}
                  pageRadius={style.radius}
                  pageText={style.text}
                  pageAlign={style.align === 'left' || style.align === 'right' ? style.align : 'center'}
                  layout={layout}
                  index={index}
                  count={blocks.length}
                  update={(attrs, key) => update(selected, attrs, key)}
                  pickMedia={pickMedia}
                  actions={actions}
                />
              ) : (
                <DesignPanel style={style} update={changeStyle} pickMedia={pickMedia} />
              )}
            </aside>
          </div>
          <DragOverlay modifiers={[dragOffset]} dropAnimation={null}>
            {dragging && <DragBadge type={dragging} />}
          </DragOverlay>
        </DndContext>
      </div>
      {modal === 'preview' ? (
        <Preview content={content} close={() => setModal(null)} />
      ) : (
        modal && (
          <Share
            page={page}
            draft={draft}
            visit={visit}
            close={() => setModal(null)}
            publish={publish}
            success={modal === 'published'}
          />
        )
      )}
    </div>
  )
}

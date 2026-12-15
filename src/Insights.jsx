import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronRight,
  Clock3,
  Copy,
  Download,
  Eye,
  Link2,
  MousePointer2,
  MousePointerClick,
  Pencil,
  Plus,
  QrCode,
  RefreshCw,
  Trash2,
  CornerUpLeft,
} from 'lucide-react'
import QRCode from 'qrcode'
import { api } from './api'
import { Bio } from './Bio'
import { Modal } from './ui'
import './insights.css'

function PageHeading({ page, go, title, children }) {
  const qr = title === 'QR codes'
  return (
    <header className="ins-head">
      <nav aria-label="Page tools">
        <button onClick={() => go('/')}>
          <ArrowLeft size={16} /> My pages
        </button>
        <ChevronRight size={14} />
        <strong>{page.title}</strong>
        <button onClick={() => go('/edit/' + page.id)} title="Edit page">
          <Pencil size={15} />
          <span>Edit page</span>
        </button>
        {qr ? (
          <button onClick={() => go('/analytics/' + page.id)} title="Analytics">
            <ChartNoAxesCombined size={16} />
            <span>Analytics</span>
          </button>
        ) : (
          <button onClick={() => go('/qr/' + page.id)} title="QR codes">
            <QrCode size={16} />
            <span>QR codes</span>
          </button>
        )}
      </nav>
      <div className="ins-row">
        <h1>{title}</h1>
        {children}
      </div>
    </header>
  )
}

function CodeCard({ code, destination, disabled, onToggle, onEdit, onDelete, onCopy }) {
  const url = location.origin + '/q/' + code.id
  const [png, setPng] = useState()
  useEffect(() => {
    let current = true
    QRCode.toDataURL(url, { width: 1200, margin: 4, color: { dark: '#191923' } })
      .then((data) => current && setPng(data))
      .catch(() => current && setPng(null))
    return () => {
      current = false
    }
  }, [url])
  const downloadName = (code.name.replace(/[^\p{Letter}\p{Number} _-]/gu, '') || 'Bloom') + '-QR.png'
  return (
    <article className="ins-card ins-code">
      <div className="ins-row">
        <h2>{code.name}</h2>
        <div className="ins-actions">
          <button
            disabled={disabled}
            className="icon-btn"
            onClick={onEdit}
            aria-label={'Edit ' + code.name}
            title="Edit QR code"
          >
            <Pencil size={17} />
          </button>
          <button
            disabled={disabled}
            className="icon-btn ins-delete"
            onClick={onDelete}
            aria-label={'Delete ' + code.name}
            title="Delete QR code"
          >
            <Trash2 size={17} />
          </button>
        </div>
      </div>
      <div className="ins-qr">
        {png ? (
          <img src={png} alt={'QR code for ' + code.name} />
        ) : (
          <p role="status">{png === null ? 'QR image unavailable' : 'Generating QR code…'}</p>
        )}
      </div>
      <div className="ins-row">
        <div className="ins-destination">
          <span>Destination</span>
          <strong>{destination?.title || 'Page unavailable'}</strong>
        </div>
        <button
          type="button"
          className="ins-switch"
          role="switch"
          aria-label={'Activate ' + code.name}
          aria-checked={code.active}
          disabled={disabled}
          onClick={onToggle}
        >
          {code.active ? 'Active' : 'Inactive'}
          <span />
        </button>
      </div>
      {!destination?.live && (
        <p className="ins-note">
          {destination
            ? 'Publish the destination to receive scans.'
            : 'Edit this code to choose a new destination.'}
        </p>
      )}
      <div className="ins-actions ins-download">
        <button className="btn" onClick={() => onCopy(url)}>
          <Copy size={16} />
          Copy link
        </button>
        {png ? (
          <a className="btn" download={downloadName} href={png}>
            <Download size={16} />
            Download PNG
          </a>
        ) : (
          <button disabled className="btn">
            <Download size={16} />
            Download PNG
          </button>
        )}
      </div>
    </article>
  )
}

export function QRCodes(props) {
  return <CodeManager key={props.page.id} {...props} />
}

function CodeManager({ page, pages, save, go, notify }) {
  const codes = page.codes || []
  const [dialog, setDialog] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const destination = (id) => pages.find((p) => p.id === id)
  function open(next) {
    setError('')
    setDialog(next)
  }
  function close() {
    if (!busy) open(null)
  }
  async function update(next, message) {
    setBusy(true)
    setError('')
    try {
      await save({ codes: next })
      open(null)
      notify(message)
    } catch (err) {
      const text = err.message || 'Could not save QR codes. Please try again.'
      if (dialog) setError(text)
      else notify(text)
    } finally {
      setBusy(false)
    }
  }
  function submit(event) {
    event.preventDefault()
    const name = dialog.name.trim()
    if (!name) return setError('Give this code a name.')
    const code = { name, target: dialog.target, active: dialog.active, id: dialog.id || crypto.randomUUID() }
    if (dialog.id)
      update(
        codes.map((item) => (item.id === code.id ? code : item)),
        'QR code updated',
      )
    else update([...codes, code], 'QR code created')
  }
  async function copy(url) {
    try {
      await navigator.clipboard.writeText(url)
      notify('QR link copied')
    } catch {
      open({ url })
    }
  }
  const create = (
    <button
      className="btn primary"
      disabled={busy || codes.length >= 50}
      title={codes.length >= 50 ? 'You can have up to 50 QR codes per page.' : undefined}
      onClick={() => open({ name: '', target: page.id, active: true })}
    >
      <Plus size={18} />
      Create QR code
    </button>
  )
  return (
    <main className="ins-root">
      <PageHeading title="QR codes" page={page} go={go}>
        {codes.length > 0 && create}
      </PageHeading>
      {!codes.length ? (
        <section className="ins-card ins-empty">
          <span>
            <QrCode size={38} />
          </span>
          <h2>Create your first QR code</h2>
          <p>
            Send people to a Bloom page with a scan. You can change the destination later without reprinting
            the code.
          </p>
          {create}
        </section>
      ) : (
        <div className="ins-grid">
          {codes.map((code) => (
            <CodeCard
              key={code.id}
              code={code}
              disabled={busy}
              destination={destination(code.target)}
              onEdit={() => open({ ...code, target: destination(code.target) ? code.target : '' })}
              onDelete={() => open({ remove: code })}
              onToggle={() =>
                update(
                  codes.map((c) => (c.id === code.id ? { ...c, active: !c.active } : c)),
                  code.active ? 'QR code deactivated' : 'QR code activated',
                )
              }
              onCopy={copy}
            />
          ))}
        </div>
      )}
      {dialog?.url ? (
        <Modal title="Copy QR link" onClose={close}>
          <input
            className="field"
            data-focus
            readOnly
            aria-label="QR link"
            value={dialog.url}
            onFocus={(e) => e.target.select()}
          />
        </Modal>
      ) : dialog?.remove ? (
        <Modal title="Delete QR code?" onClose={close}>
          <div className="ins-form">
            <p>
              Printed copies of “{dialog.remove.name}” will stop working permanently. You can deactivate the
              code instead to pause scans.
            </p>
            {error && <p role="alert">{error}</p>}
            <div className="ins-actions">
              <button className="btn" onClick={close} disabled={busy}>
                Cancel
              </button>
              <button
                className="btn danger"
                disabled={busy}
                onClick={() =>
                  update(
                    codes.filter((c) => c.id !== dialog.remove.id),
                    'QR code deleted',
                  )
                }
              >
                Delete QR code
              </button>
            </div>
          </div>
        </Modal>
      ) : (
        dialog && (
          <Modal title={dialog.id ? 'Edit QR code' : 'Create QR code'} onClose={close}>
            <form className="ins-form" onSubmit={submit}>
              <label>
                Name
                <input
                  className="field"
                  data-focus
                  value={dialog.name}
                  placeholder="e.g. Business card"
                  required
                  maxLength={100}
                  onChange={(e) => setDialog({ ...dialog, name: e.target.value })}
                />
              </label>
              <label>
                Destination
                <select
                  className="field"
                  value={dialog.target}
                  required
                  onChange={(e) => setDialog({ ...dialog, target: e.target.value })}
                >
                  {!dialog.target && <option value="">Choose a page</option>}
                  {pages.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title} · /p/{p.slug}
                      {p.live ? '' : ' (Draft)'}
                    </option>
                  ))}
                </select>
              </label>
              {dialog.target && !destination(dialog.target)?.live ? (
                <p className="ins-note">This page is a draft. Publish it before sharing this code.</p>
              ) : (
                <p>Changing the destination won’t change the QR image or link.</p>
              )}
              {error && <p role="alert">{error}</p>}
              <div className="ins-actions">
                <button type="button" className="btn" onClick={close} disabled={busy}>
                  Cancel
                </button>
                <button className="btn primary" disabled={busy}>
                  {busy ? 'Saving…' : dialog.id ? 'Save changes' : 'Create QR code'}
                </button>
              </div>
            </form>
          </Modal>
        )
      )}
    </main>
  )
}

const number = (value) => value.toLocaleString()
const axis = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })
const duration = (seconds) => `${Math.floor(seconds / 60)}m ${seconds % 60}s`
const DAY = 86400000

// Use the visitor's calendar day, not elapsed 24-hour intervals across DST.
function dayOf(at) {
  const date = new Date(at)
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY
}

const dateLabel = (day) =>
  new Date(day * DAY).toLocaleDateString('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
  })

// Seed examples locally so changing the filter doesn't reshuffle the preview.
function sampleSessions(page, blocks) {
  let seed = 173
  const random = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const now = Date.now()
  const links = blocks.filter((block) => block.type === 'link' || block.url)
  const codes = page.codes?.filter((c) => c.target === page.id && c.active) || []
  const samples = Array.from({ length: page.views }, () => {
    const day = Math.floor(60 * random() ** 1.4)
    const x = 50 + (random() - 0.5) * 55
    const y = 20 + random() * 65
    return {
      at: now - day * DAY,
      seconds: Math.round(8 + random() * 84),
      qr: random() < 0.12 ? codes[Math.floor(random() * codes.length)]?.id : null,
      taps: [],
      moves: [
        [x, y],
        [x + 3, y + 3],
      ],
      clicks: {},
    }
  })
  if (samples.length && links.length) {
    for (let i = 0; i < page.clicks; i++) {
      const row = samples[Math.floor(random() * samples.length)]
      const index = Math.floor(random() ** 2 * links.length)
      const { id } = links[index]
      row.clicks[id] = (row.clicks[id] || 0) + 1
      row.taps.push([50 + (random() - 0.5) * 50, 35 + ((index + 0.5) * 55) / links.length + random() * 3])
    }
  }
  return samples
}

function summarize(sessions, range) {
  const end = dayOf(Date.now())
  const first = sessions.reduce((min, s) => Math.min(min, dayOf(s.at)), end)
  const start = range === 'all' ? first : end - Number(range) + 1
  const step = Math.ceil((end - start + 1) / 120)
  const series = Array.from({ length: Math.ceil((end - start + 1) / step) }, (_, i) => {
    const day = start + i * step
    const last = Math.min(day + step - 1, end)
    return { day, last, views: 0, clicks: 0, scans: 0 }
  })
  const links = new Map()
  const qr = new Map()
  const taps = []
  const moves = []
  let views = 0,
    clicks = 0,
    seconds = 0,
    scans = 0,
    bounces = 0
  for (const session of sessions) {
    const day = dayOf(session.at)
    if (day < start || day > end) continue
    const bucket = series[Math.floor((day - start) / step)]
    views++
    bucket.views++
    seconds += session.seconds
    if (!Object.values(session.clicks).some(Boolean)) bounces++
    for (const [id, count] of Object.entries(session.clicks)) {
      if (!count) continue
      links.set(id, (links.get(id) || 0) + count)
      clicks += count
      bucket.clicks += count
    }
    if (session.qr) {
      qr.set(session.qr, (qr.get(session.qr) || 0) + 1)
      scans++
      bucket.scans++
    }
    taps.push(...session.taps)
    moves.push(...session.moves)
  }
  const average = views ? Math.round(seconds / views) : 0
  const bounceRate = views ? `${Math.round((100 * bounces) / views)}%` : '—'
  return { views, clicks, average, scans, bounceRate, series, links, qr, taps, moves }
}

function Metrics({ data }) {
  const cards = [
    ['Page views', Eye, number(data.views)],
    ['Link clicks', MousePointerClick, number(data.clicks)],
    ['Avg. time on page', Clock3, duration(data.average)],
    ['Bounce rate', CornerUpLeft, data.bounceRate],
    ['QR scans', QrCode, number(data.scans)],
  ]
  return (
    <section className="ins-metrics" aria-label="Summary">
      {cards.map(([label, Icon, value]) => (
        <div className="ins-card" key={label}>
          <span title={label === 'Bounce rate' ? 'Visits without a link click' : undefined}>
            <Icon size={17} />
            {label}
          </span>
          <strong>{value}</strong>
        </div>
      ))}
    </section>
  )
}

function Switcher({ label, options, value, onChange }) {
  return (
    <div className="ins-options" role="group" aria-label={label}>
      {Object.entries(options).map(([key, name]) => (
        <button key={key} aria-pressed={key === value} onClick={() => onChange(key)}>
          {name}
        </button>
      ))}
    </div>
  )
}

const chartOptions = { views: 'Views', clicks: 'Clicks', scans: 'QR scans' }

function Activity({ series }) {
  const [metric, setMetric] = useState('views')
  const [hover, setHover] = useState(null)
  const max = Math.max(...series.map((day) => day[metric]), 4)
  const unit = 10 ** Math.floor(Math.log10(max / 4))
  const top = Math.ceil(max / (4 * unit)) * unit * 4
  const x = (i) => (series.length > 1 ? (100 * i) / (series.length - 1) : 50)
  const y = (i) => 100 - (series[i][metric] / top) * 100
  const points = series.map((day, i) => `${x(i)},${y(i)}`).join(' ')
  const index = Math.min(hover ?? series.length - 1, series.length - 1)
  const current = series[index]
  const count = Math.min(series.length, 7)
  const date = dateLabel(current.day) + (current.last === current.day ? '' : ' – ' + dateLabel(current.last))
  const label = `${date}: ${number(current[metric])} ${chartOptions[metric].toLowerCase()}`
  return (
    <section className="ins-card ins-chart">
      <div className="ins-row">
        <h2>Activity</h2>
        <Switcher label="Chart metric" options={chartOptions} value={metric} onChange={setMetric} />
      </div>
      <div className="ins-plot">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="ins-line" style={{ top: `${i * 25}%` }}>
            <span>{axis.format(top - (top * i) / 4)}</span>
          </div>
        ))}
        <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
          <polygon
            points={`0,100 ${points} 100,100`}
            fill="currentColor"
            opacity={series.length === 1 ? 0 : 0.065}
          />
          <polyline
            points={points}
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {Array.from({ length: count }, (_, n) => {
          const i = Math.round((n * (series.length - 1)) / Math.max(count - 1, 1))
          return (
            <span key={i} className="ins-date" style={{ left: `${x(i)}%` }}>
              {dateLabel(series[i].day)}
            </span>
          )
        })}
        {(hover !== null || series.length === 1) && (
          <i style={{ left: `${x(index)}%`, top: `${y(index)}%` }} />
        )}
        {hover !== null && (
          <div className="ins-tooltip" style={{ left: `clamp(80px, ${x(index)}%, 100% - 80px)` }}>
            {label}
          </div>
        )}
        <input
          type="range"
          min={0}
          max={series.length - 1}
          value={index}
          aria-label="Activity by date"
          aria-valuetext={label}
          onChange={(e) => setHover(Number(e.target.value))}
          onFocus={() => setHover(index)}
          onBlur={() => setHover(null)}
          onPointerMove={(e) => {
            const bounds = e.currentTarget.getBoundingClientRect()
            const ratio = Math.max(0, Math.min(1, (e.clientX - bounds.left) / bounds.width))
            setHover(Math.round(ratio * (series.length - 1)))
          }}
          onPointerLeave={() => setHover(null)}
        />
      </div>
    </section>
  )
}

function Ranking({ title, Icon, items, names, empty, fallback }) {
  const [expanded, setExpanded] = useState(false)
  const sorted = [...items].sort((a, b) => b[1] - a[1])
  return (
    <section className="ins-card ins-ranking">
      <div className="ins-row">
        <h2>
          <Icon size={18} />
          {title}
        </h2>
        {sorted.length > 5 && (
          <button onClick={() => setExpanded(!expanded)}>{expanded ? 'Show less' : 'Show all'}</button>
        )}
      </div>
      {!sorted.length && <p>{empty}</p>}
      <ol>
        {sorted.slice(0, expanded ? sorted.length : 5).map(([id, count]) => (
          <li key={id}>
            <div className="ins-row">
              <span>{names.get(id) || fallback}</span>
              <strong>{number(count)}</strong>
            </div>
            <div className="ins-track">
              <div style={{ width: `${(count / sorted[0][1]) * 100}%` }} />
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}

const heatColors = ['#5846f4', '#1794ff', '#06e0cb', '#ffe449', '#ff8828', '#fa2947']

function drawHeat(canvas, points) {
  // Accumulate a smooth, circular footprint in a half-resolution density map.
  // The percentages refer to the whole page, including the part below the fold.
  const width = (canvas.width = 195)
  const height = (canvas.height = Math.min(
    4096,
    Math.round((width * canvas.clientHeight) / canvas.clientWidth),
  ))
  if (!height || !points.length) return
  const bins = new Uint32Array(width * height)
  const density = new Float32Array(width * height)
  for (const [x, y] of points) {
    const cx = Math.round(((width - 1) * x) / 100)
    const cy = Math.round(((height - 1) * y) / 100)
    bins[cy * width + cx]++
  }
  let peak = 0
  const radius = 13
  bins.forEach((count, index) => {
    if (!count) return
    const cx = index % width
    const cy = Math.floor(index / width)
    for (let j = Math.max(0, cy - radius); j <= Math.min(height - 1, cy + radius); j++) {
      for (let i = Math.max(0, cx - radius); i <= Math.min(width - 1, cx + radius); i++) {
        const weight = 1 - ((i - cx) ** 2 + (j - cy) ** 2) / radius ** 2
        if (weight > 0) {
          const offset = j * width + i
          density[offset] += count * weight ** 2
          peak = Math.max(peak, density[offset])
        }
      }
    }
  })
  const ctx = canvas.getContext('2d')
  const image = ctx.createImageData(width, height)
  const palette = heatColors.map((color) => parseInt(color.slice(1), 16))
  density.forEach((value, i) => {
    if (!value) return
    const intensity = Math.sqrt(value / peak)
    const color = palette[Math.min(palette.length - 1, Math.floor(intensity * palette.length))]
    image.data[4 * i] = color >> 16
    image.data[4 * i + 1] = (color >> 8) & 255
    image.data[4 * i + 2] = color & 255
    image.data[4 * i + 3] = Math.min(228, intensity * 540)
  })
  ctx.putImageData(image, 0, 0)
}

function Heatmap({ content, data }) {
  const [mode, setMode] = useState('taps')
  const canvas = useRef(null)
  const points = data[mode]
  const label = mode === 'taps' ? 'clicks and taps' : 'pointer movements'
  useEffect(() => {
    const node = canvas.current
    const observer = new ResizeObserver(() => drawHeat(node, points))
    observer.observe(node)
    return () => observer.disconnect()
  }, [points])
  return (
    <section className="ins-card ins-heat">
      <div>
        <h2>Interaction heatmap</h2>
        <p>See where visitors clicked or moved their pointer, mapped onto your latest page layout.</p>
        <Switcher
          label="Heatmap type"
          value={mode}
          onChange={setMode}
          options={{
            taps: (
              <>
                <MousePointerClick size={16} />
                Clicks
              </>
            ),
            moves: (
              <>
                <MousePointer2 size={16} />
                Movement
              </>
            ),
          }}
        />
        <p role="status">
          {points.length
            ? `${number(points.length)} recorded ${label}`
            : `No ${label} recorded in this period.`}
        </p>
        <div className="ins-scale">
          Low{' '}
          {heatColors.map((color) => (
            <span key={color} style={{ backgroundColor: color }} />
          ))}{' '}
          High
        </div>
      </div>
      <div className="ins-preview" tabIndex={0} role="region" aria-label={'Heatmap of ' + label}>
        <div className="ins-overlay" inert>
          <Bio content={content} />
          <canvas ref={canvas} />
        </div>
      </div>
    </section>
  )
}

function Report({ page, pages, sessions, range, demo, go }) {
  const content = page.published || page.content
  const blocks = content.blocks || []
  const example = demo && !sessions.length && page.views > 0
  const rows = useMemo(
    () => (example ? sampleSessions(page, blocks) : sessions),
    [example, page, sessions, blocks],
  )
  const data = useMemo(() => summarize(rows, range), [rows, range])
  const links = new Map(blocks.map((b) => [b.id, b.title || b.description || b.url || b.type]))
  for (const block of blocks) {
    block.items?.forEach((item, index) =>
      links.set(`${block.id}:${index}`, item.icon || item.title || `Photo ${index + 1}`),
    )
  }
  const codes = new Map(pages.flatMap((p) => (p.codes || []).map((c) => [c.id, c.name])))
  return (
    <>
      {example && (
        <p className="ins-example">
          <strong>Example data</strong> · Sample sessions illustrate this demo page until its first visit.
        </p>
      )}
      {sessions.length >= 500 && (
        <p className="ins-example">
          Analytics use the 500 most recent visits. Older activity is included only in your page totals.
        </p>
      )}
      <Metrics data={data} />
      {!data.views ? (
        <section className="ins-card ins-empty">
          <span>
            <ChartNoAxesCombined size={36} />
          </span>
          <h2>{page.live ? 'No visits during this period' : 'Your page is a draft'}</h2>
          <p>
            {page.live
              ? 'Try a wider date range or share your page to start seeing activity.'
              : 'Publish your page to start tracking visits, clicks and scans.'}
          </p>
          {!page.live && (
            <button className="btn primary" onClick={() => go('/edit/' + page.id)}>
              Edit page
            </button>
          )}
        </section>
      ) : (
        <>
          <Activity series={data.series} />
          <div className="ins-rankings">
            <Ranking
              title="Top links"
              Icon={Link2}
              items={data.links}
              names={links}
              empty="No link clicks in this period."
              fallback="Removed link"
            />
            <Ranking
              title="QR scans"
              Icon={QrCode}
              items={data.qr}
              names={codes}
              empty="No QR scans in this period."
              fallback="Removed code"
            />
          </div>
          <Heatmap content={content} data={data} />
        </>
      )}
    </>
  )
}

export function Analytics({ page, pages, go, demo }) {
  const [range, setRange] = useState('30')
  const [request, setRequest] = useState(0)
  const [result, setResult] = useState(null)
  const loading = result?.id !== page.id || request !== result?.request
  useEffect(() => {
    let current = true
    const id = page.id
    async function load() {
      try {
        const { sessions } = await api('/stats/' + id)
        if (current) setResult({ id, request, sessions })
      } catch {
        if (current) setResult({ id, request, error: true })
      }
    }
    load()
    return () => {
      current = false
    }
  }, [page.id, request])
  return (
    <main className="ins-root">
      <PageHeading title="Analytics" page={page} go={go}>
        <div className="ins-actions">
          <button
            className="icon-btn"
            aria-label="Refresh analytics"
            title="Refresh analytics"
            disabled={loading}
            onClick={() => setRequest(request + 1)}
          >
            <RefreshCw size={16} />
          </button>
          <label className="ins-range">
            <CalendarDays size={16} />
            <select
              className="field"
              aria-label="Date range"
              value={range}
              onChange={(e) => setRange(e.target.value)}
            >
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
              <option value="all">All available</option>
            </select>
          </label>
        </div>
      </PageHeading>
      {loading ? (
        <div className="ins-card ins-empty" role="status">
          Loading analytics…
        </div>
      ) : result.error ? (
        <div className="ins-card ins-empty" role="alert">
          <h2>Couldn’t load analytics</h2>
          <button className="btn" onClick={() => setRequest(request + 1)}>
            Try again
          </button>
        </div>
      ) : (
        <Report page={page} pages={pages} sessions={result.sessions} range={range} demo={demo} go={go} />
      )}
    </main>
  )
}

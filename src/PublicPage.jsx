import { useEffect, useRef, useState } from 'react'
import { api } from './api'
import { Bio } from './Bio'
import { Logo } from './ui'

// One anonymous snapshot per visit, updated periodically and when leaving.
// Normalized positions refer to the entire page, not the visible viewport.
function useVisit(page, root) {
  useEffect(() => {
    if (!page || navigator.doNotTrack === '1' || navigator.globalPrivacyControl) return
    const data = {
      session: crypto.randomUUID(),
      seconds: 0,
      taps: [],
      moves: [],
      clicks: Object.create(null),
    }
    const qr = new URLSearchParams(location.search).get('qr')
    if (qr && /^[0-9a-f-]{36}$/.test(qr)) data.qr = qr
    const node = root.current
    let since = document.hidden ? null : Date.now(),
      duration = 0,
      lastMove = 0
    function flush() {
      const now = Date.now()
      if (since !== null) {
        duration += now - since
        since = now
      }
      data.seconds = Math.min(604800, Math.round(duration / 1000))
      fetch('/api/events/' + page.id, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: JSON.stringify(data),
      }).catch(() => {})
    }
    function visibility() {
      if (document.hidden) {
        flush()
        since = null
      } else since = Date.now()
    }
    function point(e) {
      const rect = node.getBoundingClientRect()
      const pct = (x) => Math.max(0, Math.min(100, Math.round(x * 100)))
      return [pct((e.clientX - rect.left) / rect.width), pct((e.clientY - rect.top) / rect.height)]
    }
    function move(e) {
      if (Date.now() - lastMove < 250) return
      lastMove = Date.now()
      data.moves.push(point(e))
      if (data.moves.length > 200) data.moves.shift()
    }
    function click(e) {
      if (e.detail && data.taps.length < 100) data.taps.push(point(e))
      const id = e.target.closest('a')?.closest('[data-block]')?.dataset.block
      if (id && id.length <= 100 && (data.clicks[id] || Object.keys(data.clicks).length < 45)) {
        data.clicks[id] = (data.clicks[id] || 0) + 1
        flush()
      }
    }
    flush()
    const timer = setInterval(() => {
      if (!document.hidden) flush()
    }, 20000)
    node.addEventListener('click', click)
    node.addEventListener('pointermove', move)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      node.removeEventListener('click', click)
      node.removeEventListener('pointermove', move)
      document.removeEventListener('visibilitychange', visibility)
      clearInterval(timer)
    }
  }, [page, root])
}
export default function PublicPage({ path }) {
  const [page, set] = useState(null)
  const [error, fail] = useState(false)
  const root = useRef()
  useEffect(() => {
    const [, kind, id] = path.split('/')
    if (!id || !/^[a-z0-9-]+$/.test(id)) {
      fail(true)
      return
    }
    const endpoint = { q: '/qr/', l: '/link/', p: '/public/' }[kind]
    api(endpoint + id)
      .then((result) => {
        if (kind === 'q') {
          location.replace(`/p/${result.slug}?qr=${id}`)
          return
        }
        document.title = result.title
        set(result)
      })
      .catch(() => fail(true))
  }, [path])
  useVisit(page, root)
  if (error)
    return (
      <main className="center-message">
        <Logo />
        <h1>This page isn’t available</h1>
        <p>The link may have changed or been deactivated.</p>
      </main>
    )
  if (!page)
    return (
      <div className="center-message" role="status">
        Opening page…
      </div>
    )
  return (
    <main ref={root} className="published">
      <Bio content={page.content} />
    </main>
  )
}

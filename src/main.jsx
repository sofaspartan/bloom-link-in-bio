import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { CircleHelp, ChevronDown, Images, Layers, LogIn, LogOut, UserRound, UserPlus } from 'lucide-react'
import '@fontsource-variable/inter'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/space-grotesk'
import './styles.css'
import { api, go } from './api'
import { Menu, Modal, Logo } from './ui'
import Dashboard from './Dashboard'
import GroupPage from './Group'
import Media from './Media'
import { Account, Auth } from './Account'
import PublicPage from './PublicPage'
const Designer = lazy(() => import('./Designer'))
const Analytics = lazy(() => import('./Insights').then((m) => ({ default: m.Analytics })))
const QRCodes = lazy(() => import('./Insights').then((m) => ({ default: m.QRCodes })))

function Header({ route, user, logout }) {
  const [help, show] = useState(false)
  return (
    <header className="top">
      <div className="top-inner">
        <button aria-label="Bloom home" onClick={() => go('/')}>
          <Logo />
        </button>
        <nav aria-label="Workspace">
          <button
            aria-current={route !== 'media' && route !== 'account' ? 'page' : undefined}
            onClick={() => go('/')}
          >
            <Layers size={18} />
            Pages
          </button>
          <button aria-current={route === 'media' ? 'page' : undefined} onClick={() => go('/media')}>
            <Images size={18} />
            Media library
          </button>
        </nav>
        <div className="account-controls">
          {user.guest && (
            <button className="signup-link" onClick={() => go('/signup')}>
              Sign up
            </button>
          )}
          <button className="icon-btn" title="Help" aria-label="Help" onClick={() => show(true)}>
            <CircleHelp size={21} />
          </button>
          <span className="separator" />
          <Menu
            label={`${user.guest ? 'Guest' : user.name} account menu`}
            buttonClass="profile-button"
            trigger={
              <>
                {user.guest ? (
                  <img alt="" src="/gallery/alex.webp" />
                ) : (
                  <span aria-hidden="true" className="initial">
                    {user.name[0].toUpperCase()}
                  </span>
                )}
                <span>{user.guest ? 'Guest' : user.name}</span>
                <ChevronDown size={15} />
              </>
            }
            options={[
              user.guest && ['Sign up', UserPlus, () => go('/signup')],
              user.guest && ['Log in', LogIn, () => go('/login')],
              ['Account settings', UserRound, () => go('/account')],
              !user.guest && ['Log out', LogOut, logout],
            ]}
          />
        </div>
      </div>
      {help && (
        <Modal title="Getting started" onClose={() => show(false)} width={500}>
          <div className="guide stack">
            <p>
              <strong>Design a page</strong>Choose Create page, or open a page to edit. Drag in blocks, or
              select one to add it. In Layers you can reorder or hide them.
            </p>
            <p>
              <strong>Share your work</strong>Edits save as a draft. Publish when you want visitors to see
              them. Copy your link, or open Manage QR on a card to download a scannable code.
            </p>
            <p>
              <strong>Check performance</strong>Open Analytics to see visits, popular links, and where
              visitors interact with your page.
            </p>
            {user.guest && (
              <>
                <p>
                  <strong>Guest workspace</strong>These starter pages include sample analytics. Your session
                  is tied to this browser. Sign up or log in for your own account. A new account does not
                  include these sample pages.
                </p>
                <button
                  className="btn primary"
                  onClick={() => {
                    show(false)
                    go('/signup')
                  }}
                >
                  Create an account
                </button>
              </>
            )}
          </div>
        </Modal>
      )}
    </header>
  )
}

const loading = (
  <div className="center-message" role="status">
    <Logo />
    Loading…
  </div>
)
function Workspace({ path }) {
  const [, route, id, extra] = path.split('/')
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')
  const [picker, setPicker] = useState(null)
  const timer = useRef()
  const auth = ['signup', 'login', 'recover'].includes(route)
  const notify = useCallback((message) => {
    setToast(message)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setToast(''), 3000)
  }, [])
  async function refresh() {
    const result = await api('/me')
    setData(result)
    return result
  }
  useEffect(() => {
    document.title = (route ? route[0].toUpperCase() + route.slice(1) : 'My pages') + ' · Bloom'
    setPicker(null)
    async function load() {
      if (data?.user && !(data.guestDisabled && data.user.guest)) return
      let result = await api('/me')
      if (result.guestDisabled && result.user?.guest) {
        result = { user: null, pages: [], media: [], groups: [], guestDisabled: true }
      }
      if (!auth && !result.user) {
        if (result.guestDisabled || localStorage.getItem('bloom-user')) return go('/login')
        await api('/demo', {})
        result = await api('/me')
        if (!result.user) throw Error('Allow cookies to open your workspace.')
      }
      setData(result)
    }
    load().catch((e) => setError(e.message))
  }, [path])
  useEffect(() => {
    if (data?.user && !data.user.guest) localStorage.setItem('bloom-user', 'yes')
  }, [data?.user])
  useEffect(() => {
    if (route || !data?.user) return
    // Returning from a public page in another tab may change its counters.
    let active = true
    function sync() {
      api('/me')
        .then(({ pages, user }) => {
          if (!active) return
          if (!user || user.email !== data.user.email) return location.reload()
          const counts = new Map(pages.map((p) => [p.id, { views: p.views, clicks: p.clicks }]))
          setData((old) => ({ ...old, pages: old.pages.map((p) => ({ ...p, ...counts.get(p.id) })) }))
        })
        .catch(() => {})
    }
    window.addEventListener('focus', sync)
    return () => {
      active = false
      window.removeEventListener('focus', sync)
    }
  }, [route, data?.user])
  function signout() {
    localStorage.removeItem('bloom-user')
    setData(null)
    go('/login')
  }
  async function logout() {
    try {
      await api('/logout', {})
      signout()
    } catch (e) {
      notify(e.message)
    }
  }
  if (error)
    return (
      <main className="center-message">
        <Logo />
        <p>{error}</p>
        <button className="btn primary" onClick={() => location.reload()}>
          Try again
        </button>
      </main>
    )
  if (!data || (!data.user && !auth)) return loading
  const { pages, media, user, groups = [] } = data
  function apply(result) {
    setData((old) => {
      const currentGroups = old.groups ?? []
      const nextGroups = result.removedGroup
        ? currentGroups.filter((group) => group.id !== result.removedGroup)
        : result.group
          ? currentGroups.some((group) => group.id === result.group.id)
            ? currentGroups.map((group) => (group.id === result.group.id ? result.group : group))
            : [result.group, ...currentGroups]
          : currentGroups
      const replaced = new Map((result.pages ?? []).map((page) => [page.id, page]))
      let nextPages = old.pages.filter((page) => page.id !== result.removed).map((page) => replaced.get(page.id) ?? page)
      for (const page of result.pages ?? []) {
        if (!nextPages.some((item) => item.id === page.id)) nextPages = [page, ...nextPages]
      }
      return { ...old, groups: nextGroups, pages: nextPages }
    })
  }
  const current = pages.find((p) => p.id === id)
  const demo = !!(user?.guest && current?.sample && !current.views)
  const page = demo ? { ...current, views: current.sampleViews, clicks: current.sampleClicks } : current
  const upsert = (item) =>
    setData((old) => ({ ...old, pages: [item, ...old.pages.filter((p) => p.id !== item.id)] }))
  const remove = (key) =>
    setData((old) => ({
      ...old,
      pages: old.pages
        .filter((p) => p.id !== key)
        .map((p) => ({ ...p, codes: p.codes.filter((c) => c.target !== key) })),
    }))
  async function save(changes) {
    const result = await api('/pages/' + page.id, changes)
    upsert(result)
    return result
  }
  const assets = {
    media,
    notify,
    onAdd: (item) => setData((old) => ({ ...old, media: [item, ...old.media] })),
    onRemove: (key) => setData((old) => ({ ...old, media: old.media.filter((a) => a.id !== key) })),
  }
  const tools = { page, pages, go, save, notify, demo }
  function screen() {
    if (auth)
      return <Auth key={route} guestDisabled={data.guestDisabled} {...{ route, refresh, user, notify }} />
    if (route === 'account') return <Account {...{ user, notify, refresh, signout }} />
    if (route === 'media') return <Media {...assets} />
    if (!route) return <Dashboard guest={user.guest} {...{ pages, groups, upsert, remove, notify, apply }} />
    if (route === 'group') {
      const group = groups.find((item) => item.id === id)
      if (group && extra === 'design') {
        const template = { id: group.id, title: group.name, content: group.content, live: false, slug: '' }
        return (
          <Designer
            key={id}
            layout
            page={template}
            go={go}
            notify={notify}
            media={media}
            pickMedia={(callback, accept = 'image') => setPicker({ callback, accept })}
            save={async (changes) => {
              const result = await api('/groups/' + group.id, { title: changes.title, content: changes.content })
              apply(result)
              return { live: false, slug: '', title: result.group.name }
            }}
          />
        )
      }
      if (group)
        return (
          <GroupPage
            group={group}
            pages={pages}
            notify={notify}
            apply={apply}
            pickMedia={(callback) => setPicker({ callback, accept: 'image' })}
          />
        )
    }
    if (page) {
      if (route === 'edit')
        return (
          <Designer
            key={id}
            {...tools}
            media={media}
            pickMedia={(callback, accept = 'image') => setPicker({ callback, accept })}
          />
        )
      if (route === 'analytics') return <Analytics key={id} {...tools} />
      if (route === 'qr') return <QRCodes key={id} {...tools} />
    }
    return (
      <main className="center-message">
        <h1>Page not found</h1>
        <button className="btn primary" onClick={() => go('/')}>
          Back to pages
        </button>
      </main>
    )
  }
  return (
    <>
      {!auth && route !== 'edit' && extra !== 'design' && <Header {...{ user, route, logout }} />}
      <Suspense fallback={loading}>{screen()}</Suspense>
      {picker && <Media {...assets} picker={picker} onClose={() => setPicker(null)} />}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </>
  )
}
function App() {
  const [path, setPath] = useState(location.pathname)
  useEffect(() => {
    const change = () => setPath(location.pathname)
    window.addEventListener('popstate', change)
    return () => window.removeEventListener('popstate', change)
  }, [])
  return /^\/(p|q|l)\//.test(path) ? <PublicPage key={path} path={path} /> : <Workspace path={path} />
}
createRoot(document.getElementById('root')).render(<App />)

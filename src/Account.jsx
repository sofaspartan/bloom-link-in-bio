import { useState } from 'react'
import { Copy, Download, KeyRound, UserRound, Trash2, ArrowLeft, RotateCcw } from 'lucide-react'
import { Field, Alert, Modal, Logo } from './ui'
import { api, go, copy } from './api'

function Codes({ codes, onClose, notify }) {
  const text = codes.join('\n')
  return (
    <Modal title="Save your recovery codes" onClose={onClose}>
      <div className="stack">
        <p className="sub">
          Store these somewhere safe. If you forget your password, a code is the only way to regain access.
          Using one replaces the entire set.
        </p>
        <pre className="codes">{text}</pre>
        <div className="actions">
          <button className="btn" onClick={() => copy(text, notify)}>
            <Copy size={16} />
            Copy
          </button>
          <a
            className="btn"
            href={'data:text/plain;charset=utf-8,' + encodeURIComponent(text)}
            download="bloom-recovery-codes.txt"
          >
            <Download size={16} />
            Download
          </a>
          <button className="btn primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </Modal>
  )
}
function Password({ current = false, label = 'Password', required = true }) {
  return (
    <Field
      type="password"
      required={required}
      label={label}
      name={current ? 'current' : 'password'}
      autoComplete={current ? 'current-password' : 'new-password'}
      minLength={current ? 1 : 8}
      maxLength={128}
      placeholder={current ? '' : 'At least 8 characters'}
    />
  )
}
function Identity({ user }) {
  return (
    <>
      <Field
        label="Screen name"
        name="name"
        autoComplete="nickname"
        maxLength={80}
        defaultValue={user?.name}
      />
      <Field label="Email" name="email" type="email" autoComplete="email" defaultValue={user?.email} />
    </>
  )
}
export function Auth({ route, notify, user, guestDisabled }) {
  const [codes, setCodes] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const signup = route === 'signup',
    recover = route === 'recover'
  async function submit(e) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const result = await api('/' + route, Object.fromEntries(new FormData(e.target)))
      if (result.codes) setCodes(result.codes)
      else await finish()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  async function finish() {
    location.assign('/')
  }
  return (
    <main className="auth">
      <div className="auth-panel">
        <Logo />
        <h1>{signup ? 'Create account' : recover ? 'Recover account' : 'Welcome back'}</h1>
        {signup && user?.guest && (
          <p className="sub">This account starts empty. Guest sample pages are not copied into it.</p>
        )}
        {recover && <p className="sub">Use one of your saved recovery codes to set a new password.</p>}
        <form className="stack" onSubmit={submit}>
          {signup ? <Identity /> : <Field type="email" label="Email" name="email" autoComplete="email" />}
          {recover && <Field name="code" label="Recovery code" autoComplete="one-time-code" />}
          {signup || recover ? (
            <Password label={signup ? 'Password' : 'New password'} />
          ) : (
            <Field type="password" name="password" label="Password" autoComplete="current-password" />
          )}
          <Alert error={error} />
          <button className="btn primary" disabled={busy}>
            {busy ? 'Please wait…' : signup ? 'Sign up' : recover ? 'Reset password' : 'Log in'}
          </button>
        </form>
        <div className="auth-options">
          {!recover && !signup && <button onClick={() => go('/recover')}>Forgot password?</button>}
          <button onClick={() => go(signup || recover ? '/login' : '/signup')}>
            {recover ? 'Back to login' : signup ? 'Already registered? Log in' : 'Create an account'}
          </button>
          {!guestDisabled && (
            <button
              onClick={() => {
                if (!user) localStorage.removeItem('bloom-user')
                go('/')
              }}
            >
              <ArrowLeft size={15} /> {user ? 'Back to pages' : 'Try as a guest'}
            </button>
          )}
        </div>
      </div>
      {codes && <Codes {...{ codes, notify }} onClose={finish} />}
    </main>
  )
}
export function Account({ user, notify, refresh, signout }) {
  const [mode, set] = useState(null)
  const [confirmRestore, setConfirmRestore] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [codes, setCodes] = useState(null)
  const del = mode === 'delete-account'
  function open(key) {
    setError('')
    set(key)
  }
  async function submit(e) {
    e.preventDefault()
    setError('')
    setBusy(true)
    const data = Object.fromEntries(new FormData(e.target))
    if (!data.password) delete data.password
    try {
      const result = await api('/' + (mode || 'account'), data)
      if (del) {
        signout()
        return
      }
      if (result.codes) {
        setCodes(result.codes)
        set(null)
      } else {
        e.target.reset()
        await refresh()
        notify('Account updated')
      }
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  async function restore() {
    setError('')
    setBusy(true)
    try {
      await api('/restore', {})
      await refresh()
      notify('Starter pages restored')
      setConfirmRestore(false)
      go('/')
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="shell gallery account">
      <div className="headline">
        <h1>Account</h1>
      </div>
      {user.guest ? (
        <section className="account-box stack">
          <h2>
            <UserRound size={20} /> Guest workspace
          </h2>
          <p className="sub">
            You’re using a guest session on this browser. Sign up to keep your pages and media across devices.
            Logging in to an existing account will leave this workspace.
          </p>
          <button className="btn" onClick={() => setConfirmRestore(true)}>
            <RotateCcw size={16} /> Restore starter pages
          </button>
          <div className="actions">
            <button className="btn" onClick={() => go('/login')}>
              Log in
            </button>
            <button className="btn primary" onClick={() => go('/signup')}>
              Sign up
            </button>
          </div>
        </section>
      ) : (
        <>
          <form key={user.email + user.name} className="account-box stack" onSubmit={submit}>
            <h2>
              <UserRound size={21} /> Profile & password
            </h2>
            <Identity user={user} />
            <Password label="New password (optional)" required={false} />
            <Password current label="Current password" />
            {!mode && <Alert error={error} />}
            <div className="actions">
              <button className="btn primary" disabled={busy}>
                Save changes
              </button>
            </div>
          </form>
          <section className="account-box stack">
            <h2>
              <KeyRound size={21} /> Recovery codes
            </h2>
            <p className="sub">
              Generate a new set if you’ve lost your codes. This invalidates all previous codes.
            </p>
            <button className="btn" onClick={() => open('codes')}>
              Generate new codes
            </button>
          </section>
          <section className="account-box stack">
            <h2>
              <Trash2 size={20} /> Danger zone
            </h2>
            <p className="sub">Permanently delete your account, pages, media and QR codes.</p>
            <button className="btn danger-text" onClick={() => open('delete-account')}>
              Delete account
            </button>
          </section>
        </>
      )}
      {confirmRestore && (
        <Modal title="Restore starter pages?" onClose={() => setConfirmRestore(false)}>
          <div className="stack">
            <p className="sub">
              This puts the original sample projects back. Pages you added or edited, their QR codes, and
              files you uploaded in this guest workspace are replaced.
            </p>
            <Alert error={error} />
            <div className="actions">
              <button className="btn" type="button" onClick={() => setConfirmRestore(false)}>
                Cancel
              </button>
              <button className="btn primary" disabled={busy} onClick={restore}>
                {busy ? 'Restoring…' : 'Restore'}
              </button>
            </div>
          </div>
        </Modal>
      )}
      {mode && (
        <Modal title={del ? 'Delete your account?' : 'Replace recovery codes?'} onClose={() => open(null)}>
          <form className="stack" onSubmit={submit}>
            <p className="sub">
              {del
                ? 'All your pages, QR codes and media will stop working. This can’t be undone.'
                : 'All previous recovery codes will stop working.'}
            </p>
            <Password current label="Confirm password" />
            <Alert error={error} />
            <div className="actions">
              <button className="btn" type="button" onClick={() => open(null)}>
                Cancel
              </button>
              <button className={'btn ' + (del ? 'danger' : 'primary')} disabled={busy}>
                {del ? 'Delete permanently' : 'Generate codes'}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {codes && <Codes {...{ codes, notify }} onClose={() => setCodes(null)} />}
    </main>
  )
}

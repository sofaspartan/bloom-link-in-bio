import { randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { z } from 'zod'
import { hash, local, remove } from './store.js'
import { check, demoSlug, lookup, newWorkspace, rateLimit, save, workspace } from './workspace.js'

const derive = promisify(scrypt)
const name = z.string().trim().min(1).max(80)
const email = z.string().trim().toLowerCase().max(254).pipe(z.email())
const password = z.string().min(8).max(128)
const current = z.string().min(1).max(128)
const schemas = {
  demo: z.strictObject({}),
  signup: z.strictObject({ name, email, password }),
  login: z.strictObject({ email, password: current }),
  logout: z.strictObject({}),
  recover: z.strictObject({ email, code: z.string().min(1).max(80), password }),
  account: z.strictObject({ name, email, current, password: password.optional() }),
  codes: z.strictObject({ current }),
  'delete-account': z.strictObject({ current }),
}
export const accountRoutes = Object.keys(schemas)

async function digest(password, salt = randomBytes(16).toString('hex')) {
  const key = await derive(password, salt, 64, { N: 65536, r: 8, p: 2, maxmem: 128 * 1024 ** 2 })
  return { salt, key: key.toString('hex') }
}

async function matches(password, secret) {
  // Also do a full password derivation for unknown email addresses.
  const result = await digest(password, secret?.salt)
  return secret && timingSafeEqual(Buffer.from(result.key), Buffer.from(secret.key))
}

const codeHash = (code) => hash(code.toUpperCase().replace(/[-\s]/g, ''))
function reissue(data) {
  const codes = Array.from({ length: 8 }, () =>
    randomBytes(12).toString('hex').toUpperCase().match(/.{4}/g).join('-'),
  )
  data.recovery = codes.map(codeHash)
  return { codes }
}

const cookieName = () => (local() ? 'bloom' : '__Host-bloom')
const lifetime = 30 * 24 * 3600
function cookie(value) {
  return `${cookieName()}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${value ? lifetime : 0}${local() ? '' : '; Secure'}`
}

export async function authenticate(request) {
  const field = request.headers
    .get('cookie')
    ?.split(/;\s*/)
    .find((c) => c.startsWith(`${cookieName()}=`))
  if (!field) return null
  const value = field.slice(cookieName().length + 1)
  if (!/^[0-9a-f-]{36}\.[0-9a-f]{64}$/.test(value)) return null
  const record = await workspace(value.split('.')[0])
  const token = hash(value)
  if (!record?.data.sessions.some((s) => s.token === token && s.expires > Date.now())) return null
  return { ...record, token }
}

async function signIn(record, data, response = {}, keepSessions = false) {
  const value = `${data.id}.${randomBytes(32).toString('hex')}`
  const now = Date.now()
  data.sessions = keepSessions ? data.sessions.filter((s) => s.expires > now).slice(-9) : []
  data.sessions.push({ token: hash(value), expires: now + lifetime * 1000 })
  await save(record, data)
  return Response.json(response, { headers: { 'Set-Cookie': cookie(value) } })
}

async function createGuest(retries = 2) {
  const { demoPages } = await import('../src/samples.js')
  const data = newWorkspace({ guest: true, name: 'Alex Morgan', email: '' })
  let lastUpdated = Date.now() + 1
  data.pages = await Promise.all(
    demoPages.map(async (sample) => {
      const id = randomUUID()
      const updated = (lastUpdated = Math.min(lastUpdated - 1, sample.updated || Date.now()))
      const slug = await demoSlug(sample.slug)
      const codes = sample.live ? [{ id: randomUUID(), name: 'Main QR code', target: id, active: true }] : []
      const page = { ...sample, id, slug, codes, updated, views: 0, clicks: 0 }
      if (sample.sampleViews != null || sample.sampleClicks != null) page.sample = true
      if (page.live) page.published = page.content
      else delete page.published
      return page
    }),
  )
  try {
    return await signIn(null, data)
  } catch (error) {
    if (error.status === 409 && retries > 0) return createGuest(retries - 1)
    throw error
  }
}

export async function account(route, body, record, ip) {
  const input = schemas[route].parse(body)
  if (route === 'logout') {
    if (record) {
      const next = structuredClone(record.data)
      next.sessions = next.sessions.filter((s) => s.token !== record.token)
      await save(record, next)
    }
    return Response.json({}, { headers: { 'Set-Cookie': cookie('') } })
  }
  if (route === 'demo' && record) return Response.json({})
  await rateLimit(`auth:${ip}`, 30)
  if (route === 'demo') return createGuest()
  if (route === 'signup') {
    check(!record || record.data.user.guest, 409, 'Sign out before creating another account.')
    const user = { name: input.name, email: input.email }
    const data = record ? structuredClone(record.data) : newWorkspace(user)
    data.user = user
    data.secret = await digest(input.password)
    return signIn(record, data, reissue(data))
  }
  if (route === 'login' || route === 'recover') {
    await rateLimit(`${route}:${input.email}`, 10)
    const found = await lookup('email', input.email)
    const data = structuredClone(found?.data)
    if (route === 'login') {
      check(await matches(input.password, data?.secret), 401, 'Email or password is incorrect.')
      return signIn(found, data, {}, true)
    }
    check(data?.recovery.includes(codeHash(input.code)), 401, 'Email or recovery code is incorrect.')
    data.secret = await digest(input.password)
    return signIn(found, data, reissue(data))
  }

  check(record && !record.data.user.guest, 401, 'Sign in to your account first.')
  const data = structuredClone(record.data)
  check(await matches(input.current, data.secret), 401, 'Current password is incorrect.')
  if (route === 'delete-account') {
    await save(record, null)
    await Promise.all([
      ...data.media.map((asset) => remove(`file-${asset.id}`)),
      ...data.pages.map((page) => remove(`stats-${page.id}`)),
    ])
    return Response.json({}, { headers: { 'Set-Cookie': cookie('') } })
  }
  if (route === 'codes') {
    const response = reissue(data)
    await save(record, data)
    return Response.json(response)
  }
  data.user = { name: input.name, email: input.email }
  if (input.password) data.secret = await digest(input.password)
  return signIn(record, data)
}

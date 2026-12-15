import { randomUUID } from 'node:crypto'
import { hash, read, write } from './store.js'

export class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export function check(condition, status, message) {
  if (!condition) throw new ApiError(status, message)
}

export function newWorkspace(user) {
  return { id: randomUUID(), user, pages: [], media: [], sessions: [] }
}

export async function workspace(id) {
  const record = await read(`workspace-${id}`)
  return record?.data.deleted ? null : record
}
const indexKey = (kind, value) => `${kind}-${hash(value)}`

export async function demoSlug(slug) {
  if (!(await read(indexKey('slug', slug)))?.data.owner) return slug
  return `${slug.slice(0, 74)}-${randomUUID().slice(0, 5)}`
}

function indexes(data) {
  const keys = new Map()
  if (!data) return keys
  if (data.user.email) keys.set(indexKey('email', data.user.email), data.id)
  for (const asset of data.media) keys.set(indexKey('asset', asset.id), asset.id)
  for (const page of data.pages) {
    keys.set(indexKey('page', page.id), page.id)
    const slug = indexKey('slug', page.slug)
    check(!keys.has(slug), 409, 'That page address is already taken.')
    keys.set(slug, page.id)
    for (const code of page.codes) {
      const key = indexKey('qr', code.id)
      check(!keys.has(key), 409, 'Duplicate QR code ID.')
      check(
        data.pages.some((p) => p.id === code.target),
        400,
        'Invalid QR code target.',
      )
      keys.set(key, page.id)
    }
  }
  return keys
}

// Indexes are routing hints only. Never trust an in-flight reservation, or a
// stale entry left after a write failure, to authorize a read or login.
export async function lookup(kind, value) {
  const key = indexKey(kind, value)
  const link = (await read(key))?.data
  if (!link?.owner) return null
  const record = await workspace(link.owner)
  return indexes(record?.data).get(key) === link.resource ? record : null
}

async function release(key, owner, attempt) {
  const link = await read(key)
  if (link?.data.owner !== owner || (attempt && link.data.attempt !== attempt)) return
  // Printed QR URLs must never be reassigned, even after account deletion.
  const retired = !attempt && key.startsWith('qr-')
  await write(key, { retired }, link.etag)
}

const conflicts = {
  email: 'That email is already registered.',
  slug: 'That page address is already taken.',
  qr: 'That QR code ID is already in use.',
}

export async function save(previous, next) {
  const owner = next?.id ?? previous.data.id
  const before = indexes(previous?.data)
  const after = indexes(next)
  check(Buffer.byteLength(JSON.stringify(next)) <= 4 * 1024 ** 2, 413, 'Workspace is full.')
  const added = [...after.keys()].filter((key) => !before.has(key))
  const removed = [...before.keys()].filter((key) => !after.has(key))
  const attempt = randomUUID()
  const reserved = []
  const results = await Promise.allSettled(
    added.map(async (key) => {
      const old = await read(key)
      const link = { owner, resource: after.get(key), attempt }
      const free = !old?.data.owner && !old?.data.retired
      check(
        free && (await write(key, link, old?.etag)),
        409,
        conflicts[key.split('-')[0]] ?? 'ID already in use.',
      )
      reserved.push(key)
    }),
  )
  const failed = results.find((result) => result.status === 'rejected')
  // A single conditional write commits the whole workspace (or invalidates
  // it on deletion). Don't roll back claims on ambiguous transport failures.
  if (failed || !(await write(`workspace-${owner}`, next ?? { deleted: true }, previous?.etag))) {
    await Promise.all(reserved.map((key) => release(key, owner, attempt)))
    if (failed) throw failed.reason
    throw new ApiError(409, 'Workspace changed. Refresh and try again.')
  }
  await Promise.all(removed.map((key) => release(key, owner)))
}

export async function rateLimit(key, limit, interval = 15 * 60_000) {
  const id = `rate-${hash(key)}`
  for (let retry = 0; retry < 5; retry++) {
    const old = await read(id)
    const now = Date.now()
    const window = old?.data.until > now ? old.data : { count: 0, until: now + interval }
    check(window.count < limit, 429, 'Too many requests. Please try again later.')
    window.count++
    if (await write(id, window, old?.etag)) return
  }
  throw new ApiError(429, 'Too many simultaneous requests. Please try again later.')
}

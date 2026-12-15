import { randomUUID } from 'node:crypto'
import { hash, read, remove, write } from './store.js'

export class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export function check(condition, status, message) {
  if (!condition) throw new ApiError(status, message)
}

// An account, its page directory, each page, and its QR catalog are separate
// documents. Lookup keys stay hints and are trusted only when the record they
// point at still agrees. A legacy workspace-* document is split on read.
const accountKey = (id) => `account-${id}`
const directoryKey = (id) => `directory-${id}`
const pageKey = (id) => `page-${id}`
const codesKey = (id) => `codes-${id}`
const legacyKey = (id) => `workspace-${id}`
const indexKey = (kind, value) => `${kind}-${hash(value)}`

const conflicts = {
  email: 'That email is already registered.',
  slug: 'That page address is already taken.',
  qr: 'That QR code ID is already in use.',
  page: 'ID already in use.',
  asset: 'ID already in use.',
}

export function newWorkspace(user) {
  return { id: randomUUID(), user, media: [], sessions: [] }
}

function sanitize(page) {
  const stored = { ...page }
  delete stored.codes
  delete stored.etag
  return stored
}

export async function readPage(id) {
  const record = await read(pageKey(id))
  if (!record?.data || record.data.deleted) return null
  return { ...record.data, etag: record.etag }
}

async function release(key, owner, attempt) {
  for (let retry = 0; retry < 3; retry++) {
    const link = await read(key)
    if (!link?.data.owner || link.data.owner !== owner) return
    if (attempt && link.data.attempt !== attempt) return
    // Printed QR URLs must never be reassigned, even after the code is removed.
    const retired = !attempt && key.startsWith('qr-')
    if (await write(key, { retired }, link.etag)) return
  }
}

async function rollback(holds) {
  await Promise.all(
    holds.filter(Boolean).map((hold) => release(hold.key, hold.owner, hold.attempt)),
  )
}

async function slugStale(value, link) {
  const page = await readPage(link.resource)
  if (!page || page.owner !== link.owner) return true
  return page.slug !== value && page.pendingSlug !== value
}

async function reserve(kind, value, owner, resource) {
  const key = indexKey(kind, value)
  for (let retry = 0; retry < 3; retry++) {
    const old = await read(key)
    if (old?.data.owner === owner && old.data.resource === resource && !old.data.retired) return null
    if (old?.data.owner && kind === 'slug' && (await slugStale(value, old.data))) {
      const again = await readPage(old.data.resource)
      if (!again || (again.slug !== value && again.pendingSlug !== value)) {
        await release(key, old.data.owner)
        continue
      }
    }
    const attempt = randomUUID()
    const free = !old?.data.owner && !old?.data.retired
    check(free && (await write(key, { owner, resource, attempt }, old?.etag)), 409, conflicts[kind])
    return { key, attempt, owner }
  }
  throw new ApiError(409, conflicts[kind])
}

async function ensureIndex(kind, value, owner, resource) {
  if (!value) return
  const key = indexKey(kind, value)
  const old = await read(key)
  if (old?.data.owner === owner && old.data.resource === resource) return
  if (old?.data.owner || old?.data.retired) return
  await write(key, { owner, resource }, old?.etag)
}

async function mutateDirectory(owner, mutate) {
  const key = directoryKey(owner)
  for (let retry = 0; retry < 5; retry++) {
    const current = await read(key)
    const order = current?.data.order ?? []
    const next = mutate(order)
    if (next.length === order.length && next.every((id, index) => id === order[index])) return next
    if (await write(key, { order: next }, current?.etag)) return next
  }
  throw new ApiError(409, 'Workspace changed. Refresh and try again.')
}

async function readCodes(owner) {
  return (await read(codesKey(owner)))?.data.items ?? []
}

async function mutateCodes(owner, mutate) {
  const key = codesKey(owner)
  for (let retry = 0; retry < 5; retry++) {
    const current = await read(key)
    const items = current?.data.items ?? []
    const next = mutate(items)
    const added = next.filter((code) => !items.some((item) => item.id === code.id))
    const removed = items.filter((code) => !next.some((item) => item.id === code.id))
    const holds = []
    try {
      for (const code of added) holds.push(await reserve('qr', code.id, owner, code.pageId))
      let wrote = false
      try {
        wrote = await write(key, { items: next }, current?.etag)
      } catch (error) {
        // The write may have landed. Leave the claims in place.
        throw error
      }
      if (wrote) {
        await Promise.all(removed.map((code) => release(indexKey('qr', code.id), owner)))
        return next
      }
    } catch (error) {
      if (error instanceof ApiError) await rollback(holds)
      throw error
    }
    await rollback(holds)
  }
  throw new ApiError(409, 'Workspace changed. Refresh and try again.')
}

function present(page, items) {
  const codes = items
    .filter((code) => code.pageId === page.id)
    .map(({ pageId, ...code }) => code)
  const view = { ...page, codes }
  delete view.owner
  delete view.etag
  delete view.pendingSlug
  return view
}

async function migrate(legacy) {
  const data = legacy.data
  const existing = await read(accountKey(data.id))
  if (!existing) {
    const account = {
      id: data.id,
      user: data.user,
      sessions: data.sessions ?? [],
      media: data.media ?? [],
    }
    if (data.secret) account.secret = data.secret
    if (data.recovery) account.recovery = data.recovery
    await write(accountKey(data.id), account)
  }
  const legacyItems = []
  for (const page of data.pages ?? []) {
    for (const code of page.codes ?? []) legacyItems.push({ ...code, pageId: page.id })
    if (!(await read(pageKey(page.id)))) {
      const blob = { ...page, owner: data.id }
      delete blob.codes
      await write(pageKey(page.id), blob)
    }
    await ensureIndex('page', page.id, data.id, page.id)
    await ensureIndex('slug', page.slug, data.id, page.id)
    for (const code of page.codes ?? []) await ensureIndex('qr', code.id, data.id, page.id)
  }
  if (data.user?.email) await ensureIndex('email', data.user.email, data.id, data.id)
  for (const asset of data.media ?? []) await ensureIndex('asset', asset.id, data.id, asset.id)
  const legacyOrder = (data.pages ?? []).map((page) => page.id)
  for (let retry = 0; retry < 5; retry++) {
    const current = await read(directoryKey(data.id))
    const extra = (current?.data.order ?? []).filter((id) => !legacyOrder.includes(id))
    const order = [...legacyOrder, ...extra]
    if (current && current.data.order.length === order.length && current.data.order.every((id, i) => id === order[i]))
      break
    if (await write(directoryKey(data.id), { order }, current?.etag)) break
    if (retry === 4) throw new ApiError(409, 'Workspace changed. Refresh and try again.')
  }
  for (let retry = 0; retry < 5; retry++) {
    const current = await read(codesKey(data.id))
    const extra = (current?.data.items ?? []).filter((code) => !legacyItems.some((item) => item.id === code.id))
    const items = [...legacyItems, ...extra]
    if (current && JSON.stringify(current.data.items) === JSON.stringify(items)) break
    if (await write(codesKey(data.id), { items }, current?.etag)) break
    if (retry === 4) throw new ApiError(409, 'Workspace changed. Refresh and try again.')
  }
  await remove(legacyKey(data.id))
}

async function ensureMigrated(id) {
  const legacy = await read(legacyKey(id))
  if (legacy?.data && !legacy.data.deleted) await migrate(legacy)
}

export async function accountRecord(id) {
  await ensureMigrated(id)
  const account = await read(accountKey(id))
  if (!account?.data || account.data.deleted) return null
  return account
}

export async function workspace(id) {
  return accountRecord(id)
}

export async function assemble(account) {
  await ensureMigrated(account.id)
  const order = (await read(directoryKey(account.id)))?.data.order ?? []
  const items = await readCodes(account.id)
  const pages = []
  for (const id of order) {
    const page = await readPage(id)
    if (page) pages.push(present(page, items))
  }
  return { ...account, pages }
}

export async function demoSlug(slug) {
  if (!(await read(indexKey('slug', slug)))?.data.owner) return slug
  return `${slug.slice(0, 74)}-${randomUUID().slice(0, 5)}`
}

export async function lookup(kind, value) {
  const link = (await read(indexKey(kind, value)))?.data
  if (!link?.owner || link.retired) return null
  const record = await accountRecord(link.owner)
  if (!record) return null
  if (kind === 'email') return record.data.user.email === value ? record : null
  if (kind === 'asset') return record.data.media.some((asset) => asset.id === value) ? record : null
  return null
}

export async function resolve(kind, value) {
  const link = (await read(indexKey(kind, value)))?.data
  if (!link?.owner || link.retired) return null
  await ensureMigrated(link.owner)
  if (kind === 'qr') {
    const code = (await readCodes(link.owner)).find((item) => item.id === value)
    if (!code) return null
    const page = await readPage(code.target)
    if (!page || page.owner !== link.owner) return null
    return { owner: link.owner, page, code }
  }
  const page = await readPage(kind === 'page' ? value : link.resource)
  if (!page || page.owner !== link.owner) return null
  if (kind === 'page' && link.resource !== page.id) return null
  if (kind === 'slug' && page.slug !== value) return null
  return { owner: link.owner, page, code: null }
}

function accountBody(data) {
  const account = { ...data }
  delete account.pages
  delete account.etag
  return account
}

export async function commitAccount(previous, next) {
  const body = accountBody(next)
  const previousEmail = previous?.data.user.email ?? ''
  const nextEmail = body.user.email ?? ''
  const holds = []
  const before = new Map((previous?.data.media ?? []).map((asset) => [asset.id, asset]))
  let reserved = false
  try {
    if (nextEmail && nextEmail !== previousEmail) holds.push(await reserve('email', nextEmail, body.id, body.id))
    for (const asset of body.media ?? []) {
      if (!before.has(asset.id)) holds.push(await reserve('asset', asset.id, body.id, asset.id))
    }
    reserved = true
    const ok = await write(accountKey(body.id), body, previous?.etag)
    if (!ok) throw new ApiError(409, 'Workspace changed. Refresh and try again.')
  } catch (error) {
    // A thrown write can still have landed, so keep those claims.
    if (!reserved || error instanceof ApiError) await rollback(holds)
    throw error
  }
  if (previousEmail && previousEmail !== nextEmail) await release(indexKey('email', previousEmail), body.id)
  for (const id of before.keys()) {
    if (!(body.media ?? []).some((asset) => asset.id === id)) await release(indexKey('asset', id), body.id)
  }
  return accountRecord(body.id)
}

export async function addPages(owner, pages) {
  const holds = []
  const stored = []
  try {
    for (const page of pages) {
      const codes = (page.codes ?? []).map((code) => ({ ...code, pageId: page.id }))
      const blob = sanitize({ ...page, owner })
      delete blob.pendingSlug
      holds.push(await reserve('slug', blob.slug, owner, blob.id))
      holds.push(await reserve('page', blob.id, owner, blob.id))
      check(await write(pageKey(blob.id), blob), 409, 'Workspace changed. Refresh and try again.')
      stored.push({ id: blob.id, codes })
    }
    const codes = stored.flatMap((page) => page.codes)
    if (codes.length) {
      const ids = new Set(codes.map((code) => code.id))
      await mutateCodes(owner, (items) => [...items.filter((code) => !ids.has(code.id)), ...codes])
    }
    await mutateDirectory(owner, (order) => [
      ...stored.map((page) => page.id).filter((id) => !order.includes(id)),
      ...order,
    ])
  } catch (error) {
    await mutateCodes(owner, (items) => items.filter((code) => !stored.some((page) => page.id === code.pageId))).catch(
      () => {},
    )
    await Promise.all(stored.map((page) => remove(pageKey(page.id))))
    await rollback(holds)
    throw error
  }
}

export async function savePage(page) {
  check(await write(pageKey(page.id), sanitize(page), page.etag), 409, 'Workspace changed. Refresh and try again.')
  return readPage(page.id)
}

export async function renamePageSlug(page, slug) {
  const owner = page.owner
  const pending = sanitize(page)
  pending.pendingSlug = slug
  check(await write(pageKey(page.id), pending, page.etag), 409, 'Workspace changed. Refresh and try again.')
  const marked = await readPage(page.id)
  let hold = null
  try {
    hold = await reserve('slug', slug, owner, page.id)
    const renamed = sanitize(marked)
    delete renamed.pendingSlug
    renamed.slug = slug
    check(await write(pageKey(page.id), renamed, marked.etag), 409, 'Workspace changed. Refresh and try again.')
  } catch (error) {
    if (error instanceof ApiError) {
      if (hold) await rollback([hold])
      const latest = await readPage(page.id)
      if (latest?.pendingSlug === slug && latest.slug !== slug) {
        const cleared = sanitize(latest)
        delete cleared.pendingSlug
        await write(pageKey(page.id), cleared, latest.etag)
      }
    }
    throw error
  }
  await release(indexKey('slug', page.slug), owner)
  return readPage(page.id)
}

export async function pageCodes(owner, pageId) {
  return (await readCodes(owner))
    .filter((code) => code.pageId === pageId)
    .map((code) => {
      const view = { ...code }
      delete view.pageId
      return view
    })
}

export async function findCode(owner, codeId) {
  return (await readCodes(owner)).find((code) => code.id === codeId) ?? null
}

export async function replacePageCodes(owner, pageId, codes) {
  const seen = new Set()
  for (const code of codes) {
    check(!seen.has(code.id), 409, 'Duplicate QR code ID.')
    seen.add(code.id)
    const target = await readPage(code.target)
    check(target?.owner === owner, 400, 'Invalid QR code target.')
  }
  const existing = await readCodes(owner)
  for (const code of codes) {
    const other = existing.find((item) => item.id === code.id && item.pageId !== pageId)
    check(!other, 409, 'That QR code ID is already in use.')
  }
  await mutateCodes(owner, (items) => [
    ...items.filter((item) => item.pageId !== pageId && !seen.has(item.id)),
    ...codes.map((code) => ({ ...code, pageId })),
  ])
}

export async function presentPage(owner, page) {
  return present(page, await readCodes(owner))
}

export async function destroyPage(owner, page) {
  const stored = (await readPage(page.id)) ?? page
  await remove(pageKey(stored.id))
  await remove(`stats-${stored.id}`)
  await mutateDirectory(owner, (order) => order.filter((id) => id !== stored.id))
  await mutateCodes(owner, (items) => items.filter((item) => item.pageId !== stored.id && item.target !== stored.id))
  if (stored.pendingSlug && stored.pendingSlug !== stored.slug)
    await release(indexKey('slug', stored.pendingSlug), owner)
  if (stored.slug) await release(indexKey('slug', stored.slug), owner)
  await release(indexKey('page', stored.id), owner)
}

export async function deleteAccount(record) {
  const account = record.data
  const view = await assemble(account)
  check(await write(accountKey(account.id), { deleted: true }, record.etag), 409, 'Workspace changed. Refresh and try again.')
  if (account.user?.email) await release(indexKey('email', account.user.email), account.id)
  for (const asset of account.media ?? []) {
    await release(indexKey('asset', asset.id), account.id)
    await remove(`file-${asset.id}`)
  }
  for (const page of view.pages) await destroyPage(account.id, page)
  const groups = await read(`groups-${account.id}`)
  for (const groupId of groups?.data.order ?? []) await remove(`group-${groupId}`)
  if (groups) await remove(`groups-${account.id}`)
  await remove(directoryKey(account.id))
  await remove(codesKey(account.id))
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

import { randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { z } from 'zod'
import { read, remove, totals, write } from './store.js'
import { ApiError, check, lookup, rateLimit, save } from './workspace.js'

const id = z.uuidv4().toLowerCase()
const create = z.strictObject({
  title: z.string().trim().min(1).max(120),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .max(80)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  content: z.custom((value) => !!value && typeof value === 'object' && !Array.isArray(value)),
})
const update = create.partial().extend({
  action: z.enum(['publish', 'unpublish', 'delete']).optional(),
  codes: z
    .array(
      z.strictObject({
        id,
        name: z.string().trim().min(1).max(100),
        active: z.boolean(),
        target: id,
      }),
    )
    .max(50)
    .optional(),
})

export async function withTotals(page) {
  const counts = await totals(page.id)
  const unpublishedChanges =
    page.live &&
    ((page.publishedTitle ?? page.title) !== page.title || !isDeepStrictEqual(page.content, page.published))
  return {
    ...page,
    unpublishedChanges,
    views: page.views + (counts?.views ?? 0),
    clicks: page.clicks + (counts?.clicks ?? 0),
  }
}

// Treat the editor's document shape as opaque, but ensure it can round-trip
// through JSON and be cloned safely on subsequent workspace edits.
function validateContent(value, depth = 0) {
  check(depth <= 100, 400, 'Page content is nested too deeply.')
  if (typeof value === 'number') check(Number.isFinite(value), 400, 'Invalid content number.')
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) validateContent(child, depth + 1)
  }
}

export function ownedPage(data, pageId) {
  const page = data.pages.find((p) => p.id === pageId)
  check(page, 404, 'Page not found.')
  return page
}

export async function editPage(record, pageId, body) {
  const { action, ...fields } = (pageId ? update : create).parse(body)
  if (fields.content) {
    validateContent(fields.content)
    check(
      Buffer.byteLength(JSON.stringify(fields.content)) <= 200 * 1024,
      413,
      'Page content exceeds 200 KB.',
    )
    check(Array.isArray(fields.content.blocks), 400, 'Page needs a list of blocks.')
  }
  const next = structuredClone(record.data)
  let page
  if (pageId) {
    page = ownedPage(next, pageId)
  } else {
    check(next.pages.length < 50, 409, 'You can have up to 50 pages.')
    page = { id: randomUUID(), live: false, codes: [], views: 0, clicks: 0 }
    next.pages.unshift(page)
  }
  if (action === 'delete') {
    const deleted = await withTotals(page)
    next.pages = next.pages.filter((p) => p !== page)
    for (const p of next.pages) p.codes = p.codes.filter((code) => code.target !== pageId)
    await save(record, next)
    await remove(`stats-${pageId}`)
    return deleted
  }
  if (page.live) page.publishedTitle ??= page.title
  Object.assign(page, fields, { updated: Date.now() })
  if (action === 'publish') {
    if (!page.live && !page.codes.length && !page.qrInitialized) {
      page.codes.push({ id: randomUUID(), name: 'Main QR code', target: page.id, active: true })
    }
    page.qrInitialized = true
    page.live = true
    page.published = page.content
    page.publishedTitle = page.title
  }
  if (action === 'unpublish') {
    page.live = false
    delete page.published
    delete page.publishedTitle
  }
  await save(record, next)
  return withTotals(page)
}

function activeCode(data, codeId) {
  return data?.pages.flatMap((page) => page.codes).find((c) => c.id === codeId && c.active)
}

export async function publicPage(kind, value) {
  const data = (await lookup(kind, value))?.data
  const target = kind === 'qr' ? activeCode(data, value)?.target : value
  const page = data?.pages.find((p) => (kind === 'slug' ? p.slug === value : p.id === target))
  check(page?.live && page.published, 404, 'Page not found.')
  if (kind === 'qr') return { slug: page.slug }
  const content = page.published
  if (Array.isArray(content.blocks)) content.blocks = content.blocks.filter((block) => block && !block.hidden)
  return { title: page.publishedTitle ?? page.title, id: page.id, content }
}

const percent = z.number().min(0).max(100)
const points = z.array(z.tuple([percent, percent])).max(500)
const event = z.strictObject({
  session: z.uuid().toLowerCase(),
  seconds: z.number().min(0).max(604800),
  clicks: z.record(z.string().min(1).max(150), z.int().min(0).max(100000)),
  taps: points,
  moves: points,
  qr: id.optional(),
})
const clickCount = (entry) => Object.values(entry?.clicks ?? {}).reduce((a, b) => a + b, 0)

export async function logEvent(pageId, body, ip) {
  const input = event.parse(body)
  check(Buffer.byteLength(JSON.stringify(input)) < 8192, 413, 'Session event is too large.')
  await rateLimit(`events:${ip}`, 300, 60000)
  const data = (await lookup('page', pageId))?.data
  check(
    data?.pages.some((p) => p.id === pageId && p.live),
    404,
    'Page not found.',
  )
  if (input.qr && activeCode(data, input.qr)?.target !== pageId) delete input.qr
  const key = `stats-${pageId}`
  for (let retry = 0; retry < 5; retry++) {
    const old = await read(key)
    const stats = old?.data ?? { sessions: [], totals: { views: 0, clicks: 0 } }
    const index = stats.sessions.findIndex((s) => s.session === input.session)
    if (index === -1) stats.totals.views++
    else stats.totals.clicks -= clickCount(stats.sessions.splice(index, 1)[0])
    stats.totals.clicks += clickCount(input)
    stats.sessions.unshift({ ...input, at: Date.now() })
    // Limit retained heatmaps without discarding historical page totals.
    if (stats.sessions.length > 500) stats.sessions.pop()
    if (await write(key, stats, old?.etag, stats.totals)) return {}
  }
  throw new ApiError(409, 'Concurrent visits. Please retry.')
}

export async function getStats(data, pageId) {
  ownedPage(data, pageId)
  const result = await read(`stats-${pageId}`)
  return { sessions: result?.data.sessions ?? [] }
}

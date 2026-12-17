import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import { ApiError, check } from './workspace.js'

const limit = 8

function decode(value) {
  return value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (entity, body) => {
    if (body[0] === '#') {
      const code = body[1]?.toLowerCase() === 'x' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10)
      return Number.isFinite(code) ? String.fromCodePoint(code) : entity
    }
    return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[body.toLowerCase()] ?? entity
  })
}

function field(block, tag) {
  const match = block.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'i'))
  if (!match) return ''
  return decode(match[1])
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function linkOf(block) {
  const tags = [...block.matchAll(/<link\b([^>]*)\/?>/gi)].map((match) => match[1])
  const pick =
    tags.find((attr) => /rel=["']alternate["']/i.test(attr)) ||
    tags.find((attr) => !/rel=["']self["']/i.test(attr))
  const href = pick?.match(/\bhref=["']([^"']+)["']/i)?.[1]
  if (href) return decode(href).trim()
  const text = field(block, 'link')
  return /^https?:\/\//i.test(text) ? text : ''
}

function excerpt(block) {
  const text = (field(block, 'description') || field(block, 'summary') || field(block, 'content'))
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\b(?:article|comments)\s+url:\s*/gi, '')
    .replace(/\bpoints:\s*\d+\b/gi, '')
    .replace(/#\s*comments:\s*\d+\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (text.split(' ').filter(Boolean).length < 4) return ''
  if (text.length <= 160) return text
  return `${text.slice(0, 157).replace(/\s+\S*$/, '')}…`
}

function shortDate(value) {
  const time = Date.parse(value)
  if (!time) return ''
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' }).format(time)
}

export function postsFromXml(xml) {
  const tag = /<item\b/i.test(xml) ? 'item' : 'entry'
  return [...xml.matchAll(new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?</${tag}>`, 'gi'))]
    .map((match) => {
      const block = match[0]
      const title = field(block, 'title')
      const url = linkOf(block)
      if (!title || !url) return null
      return {
        title,
        url,
        excerpt: excerpt(block),
        date: shortDate(field(block, 'pubDate') || field(block, 'published') || field(block, 'updated')),
      }
    })
    .filter(Boolean)
    .slice(0, limit)
}

function privateAddress(address) {
  const ip = address.toLowerCase().replace(/^\[|\]$/g, '')
  if (ip === '::1' || ip.startsWith('fe80:') || ip.startsWith('fc') || ip.startsWith('fd')) return true
  const mapped = ip.startsWith('::ffff:') ? ip.slice(7) : ip
  const parts = mapped.split('.').map(Number)
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false
  const [a, b] = parts
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127)
  )
}

async function assertPublic(href) {
  const host = new URL(href).hostname.toLowerCase()
  check(
    host !== 'localhost' && !host.endsWith('.localhost') && !host.endsWith('.local') && !host.endsWith('.internal'),
    400,
    'That feed address is not allowed.',
  )
  if (isIP(host)) {
    check(!privateAddress(host), 400, 'That feed address is not allowed.')
    return
  }
  let records
  try {
    records = await lookup(host, { all: true, verbatim: true })
  } catch {
    throw new ApiError(502, 'This feed could not be read.')
  }
  check(records.length && records.every((record) => !privateAddress(record.address)), 400, 'That feed address is not allowed.')
}

function feedUrl(raw) {
  check(typeof raw === 'string' && raw.trim(), 400, 'Add a feed URL.')
  let parsed
  try {
    parsed = new URL(raw.trim())
  } catch {
    throw new ApiError(400, 'Enter a full https feed URL.')
  }
  check(parsed.protocol === 'https:', 400, 'Use an https feed URL.')
  check(!parsed.username && !parsed.password, 400, 'That feed address is not allowed.')
  return parsed.href
}

export async function readFeed(raw) {
  let current = feedUrl(raw)
  let response
  for (let hop = 0; hop < 3; hop++) {
    await assertPublic(current)
    response = await fetch(current, {
      redirect: 'manual',
      headers: { accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' },
      signal: AbortSignal.timeout(12000),
    })
    if (response.status >= 300 && response.status < 400) {
      const next = response.headers.get('location')
      check(next, 502, 'This feed could not be read.')
      current = new URL(next, current).href
      continue
    }
    break
  }
  check(response?.ok, 502, 'This feed could not be read.')
  const type = response.headers.get('content-type') || ''
  const bytes = Buffer.from(await response.arrayBuffer())
  check(bytes.length && bytes.length <= 700_000, 502, 'This feed could not be read.')
  const xml = bytes.toString('utf8')
  check(/xml|rss|atom|text\/plain/i.test(type) || /<(rss|feed)\b/i.test(xml), 502, 'That address is not an RSS or Atom feed.')
  const posts = postsFromXml(xml)
  check(posts.length, 502, 'This feed has no posts.')
  return { posts }
}

import { ZodError } from 'zod'
import { account, accountRoutes, authenticate, clearCookie } from './account.js'
import { assetResponse, deleteAsset, maxFile, upload } from './media.js'
import { editGroup, listGroups } from './groups.js'
import { editPage, getStats, logEvent, publicPage, withTotals } from './pages.js'
import { readFeed } from './feed.js'
import { local } from './store.js'
import { assemble, ApiError, check, rateLimit } from './workspace.js'

async function readBody(request, limit) {
  let size = 0
  const chunks = []
  check(Number(request.headers.get('Content-Length')) <= limit, 413, 'Request is too large.')
  for await (const chunk of request.body ?? []) {
    size += chunk.length
    check(size <= limit, 413, 'Request is too large.')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

async function jsonBody(request) {
  if (!request.body) return {}
  check(/^application\/json(?:;|$)/i.test(request.headers.get('content-type') ?? ''), 415, 'Expected JSON.')
  const bytes = await readBody(request, 256 * 1024)
  try {
    return JSON.parse(bytes.toString('utf8'))
  } catch {
    throw new ApiError(400, 'Invalid JSON.')
  }
}

async function dispatch(request, ip) {
  const url = new URL(request.url)
  const match = /^\/api\/([a-z-]+)(?:\/([a-z0-9-]{1,80}))?$/.exec(url.pathname)
  check(match, 404, 'Not found.')
  const [, route, id] = match
  const guestDisabled = process.env.BLOOM_REQUIRE_ACCOUNT === '1'
  if (request.method === 'GET') {
    if (route === 'assets' && id) return assetResponse(id)
    if (route === 'public' && id) return Response.json(await publicPage('slug', id))
    if (route === 'link' && id) return Response.json(await publicPage('page', id))
    if (route === 'qr' && id) return Response.json(await publicPage('qr', id))
    if (route === 'feed' && !id) {
      await rateLimit(`feed:${ip || 'unknown'}`, 40, 60000)
      return Response.json(await readFeed(url.searchParams.get('url')))
    }
    const record = await authenticate(request)
    if (route === 'me' && !id) {
      const guestBlocked = guestDisabled && record?.data.user.guest
      if (!record || guestBlocked) {
        return Response.json(
          { user: null, pages: [], media: [], ...(guestDisabled && { guestDisabled: true }) },
          guestBlocked ? { headers: { 'Set-Cookie': clearCookie() } } : undefined,
        )
      }
      const { user, pages, media } = await assemble(record.data)
      return Response.json({
        user,
        pages: await Promise.all(pages.map(withTotals)),
        media,
        groups: await listGroups(record.data.id),
      })
    }
    if (route === 'stats' && id) {
      check(record, 401, 'Please sign in.')
      return Response.json(await getStats(record.data, id))
    }
    throw new ApiError(404, 'Not found.')
  }

  check(request.method === 'POST', 405, 'Method not allowed.')
  const origin = request.headers.get('Origin')
  const site = request.headers.get('Sec-Fetch-Site')
  const sameOrigin = origin === url.origin || (local() && origin === `https://${url.host}`)
  check(
    (!origin || sameOrigin) && (!site || site === 'same-origin' || site === 'none'),
    403,
    'Cross-origin request denied.',
  )

  if (route === 'events' && id) return Response.json(await logEvent(id, await jsonBody(request), ip))
  if (guestDisabled && route === 'demo') throw new ApiError(403, 'Please sign up or log in.')
  const record = await authenticate(request)
  const guestAccount = ['signup', 'login', 'logout', 'recover']
  if (guestDisabled && record?.data.user.guest && !guestAccount.includes(route)) {
    throw new ApiError(401, 'Please sign up or log in.')
  }
  if (accountRoutes.includes(route) && !id) return account(route, await jsonBody(request), record, ip)
  check(record, 401, 'Please sign in.')
  await rateLimit(`edits:${record.data.id}`, 180, 60000)
  if (route === 'media' && !id) {
    const type = request.headers.get('content-type')
    check(/^multipart\/form-data;/i.test(type), 415, 'Expected a file upload.')
    return Response.json(await upload(record, await readBody(request, maxFile + 65536), type))
  }
  if (route === 'media') return Response.json(await deleteAsset(record, id, await jsonBody(request)))
  if (route === 'pages') return Response.json(await editPage(record, id, await jsonBody(request)))
  if (route === 'groups') {
    const result = await editGroup(record, id, await jsonBody(request))
    result.pages = await Promise.all((result.pages ?? []).map(withTotals))
    return Response.json(result)
  }
  throw new ApiError(404, 'Not found.')
}

export async function handle(request, ip) {
  let response
  try {
    response = await dispatch(request, ip)
  } catch (error) {
    if (error instanceof ApiError)
      response = Response.json({ error: error.message }, { status: error.status })
    else if (error instanceof ZodError) {
      const field = error.issues[0]?.path[0]
      response = Response.json({ error: field ? `Invalid ${field}.` : 'Invalid request.' }, { status: 400 })
    } else if (error instanceof RangeError) {
      response = Response.json({ error: 'Invalid value or nesting depth.' }, { status: 400 })
    } else {
      console.error('Bloom API error:', error.name, error.code)
      response = Response.json({ error: 'Unable to process your request.' }, { status: 500 })
    }
  }
  response.headers.set('Cache-Control', 'private, no-store')
  response.headers.set('X-Content-Type-Options', 'nosniff')
  return response
}

import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setEnvironmentContext } from '@netlify/blobs'
import { BlobsServer } from '@netlify/blobs/server'
import api from '../netlify/functions/api.js'
import { hash, read, write } from './store.js'
import { demoPages } from '../src/samples.js'

const cwd = process.cwd()
const temp = mkdtempSync(join(tmpdir(), 'bloom-tests-'))
process.chdir(temp)
process.env.LOCAL_DEV = '1'
after(() => {
  process.chdir(cwd)
  rmSync(temp, { recursive: true, force: true })
})

const account = { name: 'Test User', email: 'user@example.org', password: 'a test password' }
const page = { title: 'A page', slug: 'test-page', content: { blocks: [{ value: 'before' }], style: {} } }
const event = {
  session: randomUUID(),
  seconds: 12,
  clicks: { contact: 3 },
  taps: [[0, 100]],
  moves: [[22, 80]],
}

function client(cookie = '') {
  const ip = randomUUID()
  async function call(path, body, headers = {}) {
    const post = body !== undefined
    const multipart = body instanceof FormData
    const response = await api(
      new Request(`https://example.org/api/${path}`, {
        method: post ? 'POST' : 'GET',
        headers: {
          cookie,
          origin: 'https://example.org',
          ...(post && !multipart && { 'content-type': 'application/json' }),
          ...headers,
        },
        body: multipart ? body : JSON.stringify(body),
      }),
      { ip },
    )
    if (response.headers.has('Set-Cookie')) cookie = response.headers.get('Set-Cookie').split(';')[0]
    return response
  }
  async function json(path, body, status = 200) {
    const response = await call(path, body)
    const result = await response.json()
    assert.equal(response.status, status, `${path}: ${result.error ?? 'request succeeded'}`)
    if (status >= 400) assert.ok(result.error)
    return result
  }
  return { call, json, cookie: () => cookie }
}

test('launch setting can disable anonymous workspace creation', async () => {
  process.env.BLOOM_REQUIRE_ACCOUNT = '1'
  try {
    const a = client()
    assert.equal((await a.json('me')).guestDisabled, true)
    await a.json('demo', {}, 403)
    await a.json('signup', { ...account, email: 'member@example.org' })
    assert.equal((await a.json('me')).user.name, account.name)
  } finally {
    delete process.env.BLOOM_REQUIRE_ACCOUNT
  }
})

test('logged-out signup, session revocation, recovery rotation and account deletion', async () => {
  const a = client()
  assert.deepEqual(await a.json('me'), { user: null, pages: [], media: [] })
  const cross = await a.call('signup', account, { origin: 'https://other.example' })
  assert.equal(cross.status, 403)
  await a.json('signup', { ...account, password: 'bad' }, 400)
  const { codes } = await a.json('signup', account)
  assert.equal(new Set(codes).size, 8)
  const old = client(a.cookie())
  const me = await a.json('me')
  assert.deepEqual(me.user, { name: account.name, email: account.email })
  await client().json('signup', { ...account, email: account.email.toUpperCase() }, 409)
  await a.json('logout', {})
  assert.equal((await old.json('me')).user, null)
  const { email, password } = account
  await a.json('login', { email, password })
  const stale = client(a.cookie())
  await a.json('codes', { current: 'incorrect' }, 401)
  const rotated = await a.json('codes', { current: password })
  const b = client()
  await b.json('recover', { email, code: codes[0], password }, 401)
  const recovered = await b.json('recover', { email, code: rotated.codes[0], password: 'changed password' })
  assert.notDeepEqual(recovered.codes, rotated.codes)
  assert.equal((await stale.json('me')).user, null)
  await b.json('recover', { email, code: rotated.codes[1], password }, 401)
  await b.json('account', {
    name: 'Updated',
    email: 'new@example.org',
    current: 'changed password',
    password,
  })
  await b.json('logout', {})
  await b.json('login', { email, password }, 401)
  await b.json('login', { email: 'new@example.org', password })
  await b.json('delete-account', { current: password })
  assert.equal((await b.json('me')).user, null)
  await b.json('login', { email: 'new@example.org', password }, 401)
})

test('seeded workspaces are separate, ordered, idempotent and upgraded in place', async () => {
  const a = client(),
    b = client()
  await a.json('demo', {})
  const { user, pages } = await a.json('me')
  assert.deepEqual(user, { guest: true, name: 'Alex Morgan', email: '' })
  assert.deepEqual(
    pages.map((p) => p.slug),
    demoPages.map((p) => p.slug),
  )
  for (const [index, item] of pages.entries()) {
    if (index) assert.ok(item.updated < pages[index - 1].updated)
    assert.equal(item.views, 0)
    assert.equal(item.clicks, 0)
    assert.equal(item.sampleViews, demoPages[index].sampleViews)
    if (item.live) {
      assert.deepEqual(item.published, item.content)
      assert.deepEqual(await b.json(`qr/${item.codes[0].id}`), { slug: item.slug })
    }
  }
  await a.json('demo', {})
  assert.deepEqual((await a.json('me')).pages, pages)
  await b.json('demo', {})
  const bPages = (await b.json('me')).pages
  for (const [index, item] of bPages.entries()) {
    assert.ok(item.slug.startsWith(`${pages[index].slug}-`))
    assert.notEqual(item.id, pages[index].id)
  }
  const guest = client(a.cookie())
  await a.json('signup', { ...account, email: 'upgrade@example.org' })
  const upgraded = await a.json('me')
  assert.equal(upgraded.user.email, 'upgrade@example.org')
  assert.equal(upgraded.user.guest, undefined)
  assert.deepEqual(upgraded.pages, [])
  assert.equal((await guest.json('me')).user.guest, true)
  assert.deepEqual(
    (await guest.json('me')).pages.map((page) => page.id),
    pages.map((page) => page.id),
  )
})

test('logging in replaces the guest workspace', async () => {
  const guest = client()
  await guest.json('demo', {})
  const other = client()
  await other.json('signup', { name: 'Other', email: 'other-login@example.org', password: account.password })
  await other.json('pages', { title: 'Other page', slug: 'other-page', content: { blocks: [], style: {} } })
  await guest.json('login', { email: 'other-login@example.org', password: account.password })
  const me = await guest.json('me')
  assert.equal(me.user.email, 'other-login@example.org')
  assert.equal(me.user.guest, undefined)
  assert.deepEqual(
    me.pages.map((page) => page.slug),
    ['other-page'],
  )
})

test('launch setting signs out an existing guest session', async () => {
  const guest = client()
  await guest.json('demo', {})
  assert.equal((await guest.json('me')).user.guest, true)
  process.env.BLOOM_REQUIRE_ACCOUNT = '1'
  try {
    const me = await guest.json('me')
    assert.equal(me.user, null)
    assert.equal(me.guestDisabled, true)
    assert.deepEqual(me.pages, [])
    await guest.json('pages', { title: 'Nope', slug: 'launch-nope', content: { blocks: [], style: {} } }, 401)
    const member = client()
    await member.json('signup', { name: 'Member', email: 'launch-member@example.org', password: account.password })
    assert.equal((await member.json('me')).user.email, 'launch-member@example.org')
    await member.json('pages', { title: 'Mine', slug: 'launch-mine', content: { blocks: [], style: {} } })
  } finally {
    delete process.env.BLOOM_REQUIRE_ACCOUNT
  }
})

test('guest restore puts the original starter pages back', async () => {
  const guest = client()
  const visitor = client()
  await guest.json('demo', {})
  const original = await guest.json('me')
  const first = original.pages[0]
  await guest.json(`pages/${first.id}`, { title: 'Renamed sample', action: 'publish' })
  await guest.json(`pages/${original.pages[1].id}`, { action: 'delete' })
  await guest.json('pages', {
    title: 'Extra project',
    slug: 'extra-project',
    content: { blocks: [], style: {} },
  })
  await guest.json('restore', {})
  const restored = await guest.json('me')
  assert.deepEqual(restored.user, { guest: true, name: 'Alex Morgan', email: '' })
  assert.deepEqual(
    restored.pages.map((page) => page.title),
    demoPages.map((page) => page.title),
  )
  for (const [index, page] of restored.pages.entries()) {
    assert.ok(page.slug === demoPages[index].slug || page.slug.startsWith(`${demoPages[index].slug}-`))
  }
  assert.equal(restored.media.length, 0)
  assert.equal(restored.pages[0].sampleViews, demoPages[0].sampleViews)
  assert.equal((await visitor.json(`public/${restored.pages[0].slug}`)).title, demoPages[0].title)
  await visitor.json('public/extra-project', undefined, 404)
  await guest.json('signup', { name: 'Kept', email: 'kept@example.org', password: 'a test password' })
  await guest.json('restore', {}, 403)
})

test('ownership, publication snapshot, QR redirects, session replacements and deletion', async () => {
  const owner = client(),
    other = client(),
    visitor = client()
  await Promise.all([owner.json('demo', {}), other.json('demo', {})])
  await visitor.json('pages', page, 401)
  await owner.json('pages', { ...page, content: { x: 'x'.repeat(300000) } }, 413)
  const large = await owner.json('pages', {
    ...page,
    slug: 'large-page',
    content: { blocks: [{ value: 'x'.repeat(200000) }], style: {} },
  })
  assert.equal(large.content.blocks[0].value.length, 200000)
  const nested = Array.from({ length: 110 }).reduce((content) => ({ content }), {})
  await owner.json('pages', { ...page, content: nested }, 400)
  const draft = await owner.json('pages', page)
  assert.equal(draft.live, false)
  const edit = `pages/${draft.id}`
  const stats = `stats/${draft.id}`
  const events = `events/${draft.id}`
  const publicPage = `public/${draft.slug}`
  await visitor.json(publicPage, undefined, 404)
  await visitor.json(events, event, 404)
  await other.json(edit, { action: 'publish' }, 404)
  await other.json(stats, undefined, 404)
  await other.json('pages', page, 409)
  const foreign = (await other.json('me')).pages[0]
  const qr = { id: randomUUID(), name: 'Scan', active: true, target: draft.id }
  const scan = `qr/${qr.id}`
  await owner.json(edit, { codes: [{ ...qr, target: foreign.id }] }, 400)
  await owner.json(edit, { action: 'publish', codes: [qr] })
  const steal = { codes: [{ ...qr, target: foreign.id }] }
  await other.json(`pages/${foreign.id}`, steal, 409)
  await owner.json(edit, { title: 'unpublished title', content: { blocks: ['unpublished'] } })
  assert.deepEqual(await visitor.json(publicPage), { title: page.title, content: page.content, id: draft.id })
  assert.deepEqual(await visitor.json(scan), { slug: draft.slug })
  await visitor.json(events, { ...event, taps: [[10, 101]] }, 400)
  await visitor.json(events, event)
  await visitor.json(events, { ...event, clicks: { about: 2 }, qr: qr.id })
  const { sessions } = await owner.json(stats)
  assert.equal(sessions.length, 1)
  assert.equal(sessions[0].qr, qr.id)
  assert.equal(typeof sessions[0].at, 'number')
  const updated = (await owner.json('me')).pages.find((p) => p.id === draft.id)
  assert.equal(updated.views, 1)
  assert.equal(updated.clicks, 2)
  await owner.json(edit, { codes: [{ ...qr, active: false }] })
  await visitor.json(scan, undefined, 404)
  await owner.json(edit, { codes: [qr], action: 'unpublish' })
  await visitor.json(scan, undefined, 404)
  await visitor.json(publicPage, undefined, 404)
  await owner.json(edit, { action: 'delete' })
  await owner.json(stats, undefined, 404)
  await other.json(`pages/${foreign.id}`, steal, 409)
  await other.json('pages', page)
})

test('first publish provisions a QR, excludes hidden blocks and respects QR deletion', async () => {
  const owner = client()
  await owner.json('demo', {})
  const content = { ...page.content, blocks: [...page.content.blocks, { hidden: true, value: 'private' }] }
  const draft = await owner.json('pages', { ...page, content, slug: 'studio-page' })
  const edit = `pages/${draft.id}`
  const live = await owner.json(edit, { action: 'publish' })
  assert.equal(live.codes.length, 1)
  const scan = `qr/${live.codes[0].id}`
  assert.deepEqual((await client().json('public/studio-page')).content, page.content)
  await owner.json(edit, { slug: 'renamed-studio' })
  assert.equal((await client().json(scan)).slug, 'renamed-studio')
  await owner.json(edit, { action: 'unpublish', codes: [] })
  assert.deepEqual((await owner.json(edit, { action: 'publish' })).codes, [])
  await client().json(scan, undefined, 404)
})

test('permanent links follow publication, not renamed or reused slugs', async () => {
  const owner = client()
  const visitor = client()
  await owner.json('demo', {})
  const { id } = await owner.json('pages', { ...page, slug: 'address-one' })
  const edit = `pages/${id}`
  const link = `link/${id}`
  await visitor.json(link, undefined, 404)
  await owner.json(edit, { action: 'publish' })
  const renamed = await owner.json(edit, { slug: 'address-two' })
  assert.equal(renamed.unpublishedChanges, false)
  const replacement = await owner.json('pages', { ...page, slug: 'address-one' })
  await owner.json(`pages/${replacement.id}`, { action: 'publish' })
  const updated = await owner.json(edit, { title: 'Next version' })
  assert.equal(updated.unpublishedChanges, true)
  assert.deepEqual(await visitor.json(link), { id, title: page.title, content: page.content })
  assert.equal((await owner.json(edit, { action: 'publish' })).unpublishedChanges, false)
  assert.equal((await visitor.json(link)).title, 'Next version')
  await owner.json(edit, { action: 'unpublish' })
  await visitor.json(link, undefined, 404)
  await owner.json(edit, { action: 'publish' })
  assert.equal((await visitor.json(link)).id, id)
  await owner.json(edit, { action: 'delete' })
  await visitor.json(link, undefined, 404)
})

test('concurrent slug claims have one winner and release on rename', async () => {
  const a = client(),
    b = client()
  await Promise.all([a.json('demo', {}), b.json('demo', {})])
  const shared = { ...page, slug: 'shared-address' }
  const results = await Promise.all([a.call('pages', shared), b.call('pages', shared)])
  assert.deepEqual(results.map((result) => result.status).sort(), [200, 409])
  const [winner, loser] = results[0].ok ? [a, b] : [b, a]
  const { id } = await results.find((result) => result.ok).json()
  await winner.json(`pages/${id}`, { slug: 'new-address', action: 'publish' })
  await loser.json('pages', shared)
  await loser.json('public/shared-address', undefined, 404)
  assert.equal((await loser.json('public/new-address')).id, id)
})

function upload(text, type) {
  const form = new FormData()
  form.set('file', new File([text], 'upload', { type }))
  return form
}

test('media type, size, public delivery and owner-only deletion', async () => {
  const a = client(),
    b = client()
  await a.json('demo', {})
  await b.json('demo', {})
  await a.json('media', upload('<svg/>', 'image/svg+xml'), 415)
  await a.json('media', upload('not a png', 'image/png'), 415)
  await a.json('media', upload('a'.repeat(4 * 1024 ** 2 + 1), 'text/plain'), 413)
  const asset = await a.json('media', upload('hello!', 'text/plain'))
  assert.deepEqual((await a.json('me')).media, [asset])
  const get = asset.url.slice('/api/'.length)
  const result = await client().call(get)
  assert.equal(await result.text(), 'hello!')
  assert.equal(result.headers.get('X-Content-Type-Options'), 'nosniff')
  await b.json(`media/${asset.id}`, { action: 'delete' }, 404)
  await a.json(`media/${asset.id}`, { action: 'delete' })
  await b.json(get, undefined, 404)
})

test('recovery attempts are rate limited', async () => {
  const a = client()
  const body = { email: 'unknown@example.org', code: 'invalid', password: account.password }
  for (let i = 0; i < 10; i++) await a.json('recover', body, 401)
  await a.json('recover', body, 429)
})

test('page groups share a design and keep each person on their own page', async () => {
  const owner = client()
  const visitor = client()
  await owner.json('demo', {})
  let { group } = await owner.json('groups', { name: 'Design team' })
  assert.equal(group.name, 'Design team')
  const widened = await owner.json(`groups/${group.id}`, {
    columns: ['name', 'role', 'location', 'email', 'work', 'mobile', 'photo', 'socials', 'linkTitle', 'link'],
  })
  group = widened.group
  const mia = await owner.json(`groups/${group.id}`, {
    action: 'add',
    person: {
      name: 'Mia Chen',
      role: 'Designer',
      location: 'Brooklyn',
      linkTitle: 'Portfolio',
      link: 'https://example.com/mia',
      socials: [
        { icon: 'Instagram', url: 'https://instagram.com/mia' },
        { icon: 'email', url: 'mia@example.com' },
      ],
    },
  })
  const jay = await owner.json(`groups/${group.id}`, {
    action: 'add',
    person: { name: 'Jay Ellis', role: 'Producer', location: 'Los Angeles' },
  })
  const miaPage = mia.pages[0]
  const profile = (page) => page.content.blocks.find((block) => block.type === 'profile')
  assert.equal(miaPage.groupId, group.id)
  assert.equal(profile(miaPage).title, 'Mia Chen')
  assert.equal(profile(miaPage).description, 'Designer · Brooklyn')
  const link = miaPage.content.blocks.find((block) => block.type === 'link')
  assert.equal(link.title, 'Portfolio')
  assert.equal(link.url, 'https://example.com/mia')
  const socials = (page) => page.content.blocks.find((block) => block.type === 'socials')
  assert.deepEqual(socials(miaPage).items, [
    { icon: 'Instagram', url: 'https://instagram.com/mia' },
    { icon: 'Mail', url: 'mailto:mia@example.com' },
  ])
  assert.deepEqual(socials(jay.pages[0]).items, [])
  assert.equal(miaPage.live, true)
  assert.equal(miaPage.codes.length, 1)
  assert.equal((await visitor.json(`public/${miaPage.slug}`)).title, 'Mia Chen')
  await owner.json(`groups/${group.id}`, {
    action: 'update',
    pageId: miaPage.id,
    person: {
      name: 'Mia Chen',
      role: 'Lead',
      location: 'Brooklyn',
      linkTitle: 'Portfolio',
      link: 'https://example.com/mia',
      socials: [
        { icon: 'Instagram', url: 'https://instagram.com/mia' },
        { icon: 'email', url: 'mia@example.com' },
      ],
    },
  })
  assert.equal(profile(await visitor.json(`public/${miaPage.slug}`)).description, 'Lead · Brooklyn')
  await owner.json(`groups/${group.id}`, {
    action: 'update',
    pageId: miaPage.id,
    person: {
      name: 'Mia Chen',
      role: 'Designer',
      location: 'Brooklyn',
      linkTitle: 'Portfolio',
      link: 'https://example.com/mia',
      socials: [
        { icon: 'Instagram', url: 'https://instagram.com/mia' },
        { icon: 'email', url: 'mia@example.com' },
      ],
    },
  })
  assert.equal(miaPage.content.style.bg, jay.pages[0].content.style.bg)
  await owner.json(`pages/${miaPage.id}`, { content: { blocks: [] } }, 409)
  const next = structuredClone(group.content)
  next.style = { ...next.style, bg: '#123456' }
  const saved = await owner.json(`groups/${group.id}`, { content: next })
  assert.equal(saved.pages.length, 2)
  for (const page of saved.pages) assert.equal(page.content.style.bg, '#123456')
  const miaSaved = saved.pages.find((page) => page.id === miaPage.id)
  assert.equal(socials(miaSaved).items[0].url, 'https://instagram.com/mia')
  const published = await visitor.json(`public/${miaPage.slug}`)
  assert.equal(published.content.style.bg, '#123456')
  assert.equal(profile(published).description, 'Designer · Brooklyn')
  next.style = { ...next.style, bg: '#abcdef' }
  await owner.json(`groups/${group.id}`, { content: next })
  const republished = await visitor.json(`public/${miaPage.slug}`)
  assert.equal(republished.content.style.bg, '#abcdef')
  assert.equal(profile(republished).description, 'Designer · Brooklyn')
  const live = (await owner.json('me')).pages.find((page) => page.id === miaPage.id)
  assert.equal(live.unpublishedChanges, false)
  await owner.json(`groups/${group.id}`, { action: 'remove', pageId: jay.pages[0].id })
  assert.equal((await owner.json('me')).pages.some((page) => page.id === jay.pages[0].id), false)
  await owner.json(`groups/${group.id}`, { action: 'delete' })
  const after = await owner.json('me')
  assert.equal(after.groups.some((item) => item.id === group.id), false)
  const kept = after.pages.find((page) => page.id === miaPage.id)
  assert.equal(kept.groupId, undefined)
  assert.equal((await visitor.json(`public/${miaPage.slug}`)).title, 'Mia Chen')
})

test('a group photo fills the profile image and leaves the cover alone', async () => {
  const owner = client()
  const visitor = client()
  await owner.json('demo', {})
  const { group } = await owner.json('groups', { name: 'Portraits' })
  const content = structuredClone(group.content)
  const template = content.blocks.find((block) => block.type === 'profile')
  template.shape = 'none'
  template.image = '/gallery/lake.webp'
  template.imageCrop = { x: 10, y: 20, zoom: 180 }
  template.withCover = true
  template.cover = '/gallery/sea.webp'
  template.coverCrop = { x: 1, y: 2, zoom: 110 }
  await owner.json(`groups/${group.id}`, { content })
  const added = await owner.json(`groups/${group.id}`, {
    action: 'add',
    person: { name: 'Mia Chen', photo: '/gallery/mia.webp' },
  })
  const profile = (page) => page.content.blocks.find((block) => block.type === 'profile')
  const block = profile(added.pages[0])
  assert.equal(block.image, '/gallery/mia.webp')
  assert.equal(block.imageCrop, undefined)
  assert.equal(block.shape, 'circle')
  assert.equal(block.cover, '/gallery/sea.webp')
  assert.deepEqual(block.coverCrop, { x: 1, y: 2, zoom: 110 })
  const page = added.pages[0]
  await owner.json(`groups/${group.id}`, {
    action: 'update',
    pageId: page.id,
    person: { name: 'Mia Chen', photo: '/gallery/noah.webp' },
  })
  const live = await visitor.json(`public/${page.slug}`)
  const shown = live.content.blocks.find((item) => item.type === 'profile')
  assert.equal(shown.image, '/gallery/noah.webp')
  assert.equal(shown.imageCrop, undefined)
  assert.equal(shown.shape, 'circle')
  assert.equal(shown.cover, '/gallery/sea.webp')
})

test('group contact details become a clickable contact block', async () => {
  const owner = client()
  const visitor = client()
  await owner.json('demo', {})
  const { group } = await owner.json('groups', { name: 'Desk' })
  const added = await owner.json(`groups/${group.id}`, {
    action: 'add',
    person: {
      name: 'Ada West',
      email: 'mailto:ada@example.com',
      work: '+1 (202) 555-0100',
      mobile: '202.555.0199',
    },
  })
  const contact = (page) => page.content.blocks.find((block) => block.type === 'contact')
  const block = contact(added.pages[0])
  assert.equal(block.email, 'ada@example.com')
  assert.equal(block.work, '+1 (202) 555-0100')
  assert.equal(block.mobile, '202.555.0199')
  assert.equal(block.layout, 'list')
  assert.equal(added.group.content.blocks.some((item) => item.type === 'contact'), true)
  const next = structuredClone(added.group.content)
  next.blocks.find((item) => item.type === 'contact').layout = 'buttons'
  const designed = await owner.json(`groups/${group.id}`, { content: next })
  const drafted = designed.pages.find((page) => page.id === added.pages[0].id)
  assert.equal(contact(drafted).layout, 'buttons')
  const early = await visitor.json(`public/${added.pages[0].slug}`)
  assert.equal(early.content.blocks.find((item) => item.type === 'contact').layout, 'buttons')
  await owner.json(`pages/${added.pages[0].id}`, { action: 'publish' })
  await owner.json(`groups/${group.id}`, {
    action: 'update',
    pageId: added.pages[0].id,
    person: { name: 'Ada West', email: 'ada@example.com', work: '(202) 555-0100', mobile: '' },
  })
  const live = await visitor.json(`public/${added.pages[0].slug}`)
  const shown = live.content.blocks.find((item) => item.type === 'contact')
  assert.equal(shown.layout, 'buttons')
  assert.equal(shown.email, 'ada@example.com')
  assert.equal(shown.work, '(202) 555-0100')
  assert.equal(shown.mobile, '')
  await owner.json(`groups/${group.id}`, { action: 'add', person: { name: 'No Mail', email: 'not-an-email' } }, 400)
  await owner.json(`groups/${group.id}`, { action: 'add', person: { name: 'No Phone', work: 'call me' } }, 400)
  const shaped = structuredClone(designed.group.content)
  const template = shaped.blocks.find((item) => item.type === 'contact')
  template.showTitle = false
  template.align = 'right'
  template.items = [
    { id: 'email', kind: 'email', label: 'Studio', icon: 'Mail', value: '', arrow: 'Send', showArrow: true },
    { id: 'site', kind: 'link', label: 'Site', icon: 'Globe', value: 'https://example.com', arrow: 'ArrowRight', showArrow: true },
  ]
  const custom = await owner.json(`groups/${group.id}`, { content: shaped })
  const customContact = contact(custom.pages.find((page) => page.id === added.pages[0].id))
  assert.equal(customContact.showTitle, false)
  assert.equal(customContact.align, 'right')
  assert.equal(customContact.email, 'ada@example.com')
  assert.equal(customContact.work, '(202) 555-0100')
  assert.deepEqual(
    customContact.items.map((item) => [item.id, item.value, item.label]),
    [
      ['email', 'ada@example.com', 'Studio'],
      ['site', 'https://example.com', 'Site'],
    ],
  )
  assert.equal(customContact.items[0].arrow, 'Send')
  const seen = await visitor.json(`public/${added.pages[0].slug}`)
  const published = seen.content.blocks.find((item) => item.type === 'contact')
  assert.equal(published.items.some((item) => item.id === 'work' || item.id === 'mobile'), false)
  await owner.json(`groups/${group.id}`, {
    action: 'update',
    pageId: added.pages[0].id,
    person: { name: 'Ada West', email: 'ada@example.com', work: '(202) 555-0100', mobile: '2025550199' },
  })
  const kept = await visitor.json(`public/${added.pages[0].slug}`)
  const still = kept.content.blocks.find((item) => item.type === 'contact')
  assert.equal(still.items.some((item) => item.id === 'work' || item.id === 'mobile'), false)
  assert.equal(still.items.find((item) => item.id === 'email').value, 'ada@example.com')
  assert.equal(still.items.find((item) => item.id === 'site').value, 'https://example.com')
})

test('deleting a block from the group design removes it from each live page', async () => {
  const owner = client()
  const visitor = client()
  await owner.json('demo', {})
  const { group } = await owner.json('groups', { name: 'Studio' })
  const added = await owner.json(`groups/${group.id}`, {
    action: 'add',
    person: { name: 'Ada West', role: 'Designer', location: 'Brooklyn', email: 'ada@example.com' },
  })
  const page = added.pages[0]
  const before = await visitor.json(`public/${page.slug}`)
  assert.equal(before.content.blocks.some((block) => block.type === 'experience'), true)
  assert.equal(before.content.blocks.some((block) => block.type === 'text'), true)
  const next = structuredClone(added.group.content)
  next.blocks = next.blocks.filter((block) => block.type !== 'experience' && block.type !== 'text')
  const saved = await owner.json(`groups/${group.id}`, { content: next })
  const member = saved.pages.find((item) => item.id === page.id)
  assert.equal(member.content.blocks.some((block) => block.type === 'experience' || block.type === 'text'), false)
  assert.equal(member.unpublishedChanges, false)
  const live = await visitor.json(`public/${page.slug}`)
  assert.equal(live.content.blocks.some((block) => block.type === 'experience' || block.type === 'text'), false)
  const profile = live.content.blocks.find((block) => block.type === 'profile')
  assert.equal(profile.title, 'Ada West')
  assert.equal(profile.description, 'Designer · Brooklyn')
  assert.equal(live.content.blocks.find((block) => block.type === 'contact').email, 'ada@example.com')
  await owner.json(`groups/${group.id}`, {
    action: 'update',
    pageId: page.id,
    person: { name: 'Ada West', role: 'Lead', location: 'Brooklyn', email: 'ada@example.com' },
  })
  const after = await visitor.json(`public/${page.slug}`)
  assert.equal(after.content.blocks.some((block) => block.type === 'experience' || block.type === 'text'), false)
  assert.equal(after.content.blocks.find((block) => block.type === 'profile').description, 'Lead · Brooklyn')
  const again = await owner.json(`groups/${group.id}`, { content: next })
  assert.equal(again.pages.length, 1)
  assert.equal(again.pages[0].content.blocks.some((block) => block.type === 'experience' || block.type === 'text'), false)
  const republished = await visitor.json(`public/${page.slug}`)
  assert.equal(republished.content.blocks.some((block) => block.type === 'experience' || block.type === 'text'), false)
})

test('sheet columns add and remove the matching block on each live page', async () => {
  const owner = client()
  const visitor = client()
  await owner.json('demo', {})
  const { group } = await owner.json('groups', { name: 'Columns' })
  assert.deepEqual(group.columns, ['name', 'role', 'location', 'email', 'work', 'mobile', 'photo'])
  assert.equal(group.content.blocks.some((block) => block.type === 'socials' || block.type === 'link'), false)
  assert.equal(group.content.blocks.some((block) => block.type === 'contact'), true)
  const added = await owner.json(`groups/${group.id}`, {
    action: 'add',
    person: { name: 'Nia Cole', email: 'nia@example.com' },
  })
  const page = added.pages[0]
  assert.equal((await visitor.json(`public/${page.slug}`)).content.blocks.some((block) => block.type === 'socials'), false)
  const withSocials = await owner.json(`groups/${group.id}`, { columns: [...group.columns, 'socials'] })
  assert.equal(withSocials.group.content.blocks.some((block) => block.type === 'socials'), true)
  const live = await visitor.json(`public/${page.slug}`)
  assert.equal(live.content.blocks.some((block) => block.type === 'socials'), true)
  assert.equal(live.content.blocks.find((block) => block.type === 'contact').email, 'nia@example.com')
  const dropped = await owner.json(`groups/${group.id}`, { columns: group.columns })
  assert.equal(dropped.group.content.blocks.some((block) => block.type === 'socials'), false)
  assert.equal((await visitor.json(`public/${page.slug}`)).content.blocks.some((block) => block.type === 'socials'), false)
  const designed = structuredClone(dropped.group.content)
  designed.blocks.push({ type: 'link', id: 'link-extra', title: 'Site', url: 'https://example.com', icon: 'Globe' })
  const fromDesign = await owner.json(`groups/${group.id}`, { content: designed })
  assert.equal(fromDesign.group.columns.includes('link'), true)
  assert.equal(fromDesign.group.columns.includes('linkTitle'), true)
  assert.equal((await visitor.json(`public/${page.slug}`)).content.blocks.some((block) => block.type === 'link'), true)
  await owner.json(`groups/${group.id}`, { columns: ['nope'] }, 400)
})

test('a spreadsheet import creates one page per person', async () => {
  const owner = client()
  await owner.json('demo', {})
  const { group } = await owner.json('groups', { name: 'Cohort' })
  const result = await owner.json(`groups/${group.id}`, {
    action: 'import',
    people: [
      {
        name: 'Ada West',
        role: 'Editor',
        location: 'Austin',
        socials: [{ icon: 'instagram', url: 'instagram.com/ada' }],
        linkTitle: 'Site',
        link: 'ada.example',
      },
      { name: 'Ben Ortiz', role: 'Writer', location: 'Chicago', photo: 'https://images.example/ben.jpg' },
      { name: 'Sam Lee', role: 'Guide', location: 'Seattle' },
      { name: 'Sam Lee', role: 'Guide', location: 'Portland' },
    ],
  })
  assert.equal(result.pages.length, 4)
  assert.deepEqual(
    result.group.members,
    result.pages.map((page) => page.id),
  )
  const ada = result.pages[0]
  assert.equal(ada.content.blocks.find((block) => block.type === 'socials').items[0].icon, 'Instagram')
  assert.equal(ada.content.blocks.find((block) => block.type === 'socials').items[0].url, 'https://instagram.com/ada')
  assert.equal(ada.content.blocks.find((block) => block.type === 'link').url, 'https://ada.example')
  assert.equal(result.pages[1].content.blocks.find((block) => block.type === 'profile').image, 'https://images.example/ben.jpg')
  assert.equal(result.pages.every((page) => page.live), true)
  assert.notEqual(result.pages[2].slug, result.pages[3].slug)
  await owner.json(`groups/${group.id}`, { action: 'import', people: [] }, 400)
  await owner.json(
    `groups/${group.id}`,
    { action: 'import', people: [{ name: 'No Icon', socials: [{ icon: 'NotARealNetwork', url: 'https://example.com' }] }] },
    400,
  )
})

test('a legacy workspace document splits on the next read', async () => {
  const id = randomUUID()
  const pageId = randomUUID()
  const codeId = randomUUID()
  const token = `${id}.${'ab'.repeat(32)}`
  await write(`workspace-${id}`, {
    id,
    user: { name: 'Legacy', email: 'legacy@example.org' },
    sessions: [{ token: hash(token), expires: Date.now() + 60_000 }],
    media: [],
    pages: [
      {
        id: pageId,
        title: 'Legacy page',
        slug: 'legacy-page',
        live: true,
        content: { blocks: [{ value: 'kept' }] },
        published: { blocks: [{ value: 'kept' }] },
        publishedTitle: 'Legacy page',
        codes: [{ id: codeId, name: 'Main QR code', target: pageId, active: true }],
        views: 0,
        clicks: 0,
        updated: Date.now(),
      },
    ],
  })
  await write(`slug-${hash('legacy-page')}`, { owner: id, resource: pageId })
  await write(`page-${hash(pageId)}`, { owner: id, resource: pageId })
  await write(`qr-${hash(codeId)}`, { owner: id, resource: pageId })
  const visitor = client()
  assert.equal((await visitor.json('public/legacy-page')).title, 'Legacy page')
  assert.equal((await visitor.json(`qr/${codeId}`)).slug, 'legacy-page')
  const owner = client(`bloom=${token}`)
  const me = await owner.json('me')
  assert.equal(me.user.email, 'legacy@example.org')
  assert.equal(me.pages[0].id, pageId)
  assert.equal(me.pages[0].codes[0].id, codeId)
  assert.equal(await read(`workspace-${id}`), null)
  assert.equal((await read(`page-${pageId}`)).data.title, 'Legacy page')
  const renamed = await owner.json(`pages/${pageId}`, { title: 'Still here' })
  assert.equal(renamed.title, 'Still here')
  assert.equal((await visitor.json('public/legacy-page')).title, 'Legacy page')
})

test('Netlify Blobs adapter supports production cookies, metadata counters and binary files', async (t) => {
  const server = new BlobsServer({ directory: join(temp, 'blobs'), logger: () => {} })
  const { port } = await server.start()
  t.after(async () => {
    process.env.LOCAL_DEV = '1'
    await server.stop()
  })
  delete process.env.LOCAL_DEV
  const edgeURL = `http://127.0.0.1:${port}`
  setEnvironmentContext({ edgeURL, uncachedEdgeURL: edgeURL, token: 'test', siteID: 'test' })
  const a = client()
  const result = await a.call('signup', account)
  assert.equal(result.status, 200)
  const cookie = result.headers.get('Set-Cookie')
  assert.match(cookie, /^__Host-bloom=/)
  assert.match(cookie, /; Secure/)
  assert.match(cookie, /; HttpOnly/)
  const { id } = await a.json('pages', page)
  await a.json(`pages/${id}`, { action: 'publish' })
  await a.json(`events/${id}`, event)
  assert.equal((await a.json('me')).pages[0].clicks, 3)
  const asset = await a.json('media', upload('file', 'text/plain'))
  assert.equal(await (await client().call(`assets/${asset.id}`)).text(), 'file')
})

import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { COLUMN_IDS, DEFAULT_COLUMNS, blockFlags, columnsForPeople, normalizeColumns, reconcileColumns, syncBlocks } from '../src/columns.js'
import { templates } from '../src/samples.js'
import { normalizeEmail, normalizeLink, normalizePhone, normalizePhoto, socialIcon } from '../src/sheet.js'
import { read, write, remove } from './store.js'
import {
  addPages,
  ApiError,
  check,
  demoSlug,
  destroyPage,
  presentPage,
  readPage,
  savePage,
} from './workspace.js'

const id = z.uuidv4().toLowerCase()
const text = (max) => z.string().trim().max(max)
const social = z.strictObject({
  icon: z.string().trim().min(1).max(40),
  url: text(500).optional().default(''),
})
const person = z.strictObject({
  name: text(120).min(1),
  role: text(120).optional().default(''),
  location: text(120).optional().default(''),
  photo: text(1000).optional().default(''),
  email: text(254).optional().default(''),
  work: text(40).optional().default(''),
  mobile: text(40).optional().default(''),
  linkTitle: text(120).optional().default(''),
  link: text(500).optional().default(''),
  socials: z.array(social).max(8).optional().default([]),
})
const groupUpdate = z.strictObject({
  name: text(120).min(1).optional(),
  title: text(120).optional(),
  content: z.custom((value) => !!value && typeof value === 'object' && !Array.isArray(value)).optional(),
  action: z.enum(['delete', 'add', 'update', 'remove', 'import']).optional(),
  pageId: id.optional(),
  person: person.optional(),
  people: z.array(person).max(40).optional(),
  columns: z.array(z.string().trim().min(1).max(40)).max(COLUMN_IDS.length).optional(),
})

const groupsKey = (owner) => `groups-${owner}`
const groupKey = (groupId) => `group-${groupId}`

function validateContent(value, depth = 0) {
  check(depth <= 100, 400, 'Page content is nested too deeply.')
  if (typeof value === 'number') check(Number.isFinite(value), 400, 'Invalid content number.')
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) validateContent(child, depth + 1)
  }
}

function safePhoto(value) {
  const photo = normalizePhoto(value)
  check(photo != null, 400, 'Use an https photo link or choose one from your library.')
  return photo
}

function safeLink(value) {
  const url = normalizeLink(value)
  check(url != null, 400, 'Enter an https or mailto link.')
  return url
}

function safeEmail(value) {
  const email = normalizeEmail(value)
  check(email != null, 400, 'Enter an email address.')
  return email
}

function safePhone(value, label) {
  const phone = normalizePhone(value)
  check(phone != null, 400, `Enter a ${label}.`)
  return phone
}

function cleanSocials(list) {
  return list.filter((item) => item.url).map((item) => {
    const icon = socialIcon(item.icon)
    check(icon, 400, 'Choose a social icon from the list.')
    return { icon, url: safeLink(item.url) }
  })
}

function cleanPerson(input) {
  return {
    name: input.name,
    role: input.role,
    location: input.location,
    photo: safePhoto(input.photo),
    email: safeEmail(input.email),
    work: safePhone(input.work, 'work phone'),
    mobile: safePhone(input.mobile, 'mobile phone'),
    linkTitle: input.linkTitle,
    link: safeLink(input.link),
    socials: cleanSocials(input.socials),
  }
}

function hasContact(fields) {
  return Boolean(fields.email || fields.work || fields.mobile)
}

// Keep the shared contact block's title and list-or-buttons choice, and fill its details from the sheet.
export function shareContact(content, needed) {
  if (!needed || (content?.blocks ?? []).some((block) => block.type === 'contact')) return content
  const next = structuredClone(content)
  const blocks = next.blocks ?? []
  next.blocks = blocks
  const socialAt = blocks.findIndex((block) => block.type === 'socials')
  const profileAt = blocks.findIndex((block) => block.type === 'profile')
  blocks.splice(socialAt >= 0 ? socialAt + 1 : Math.max(0, profileAt + 1), 0, {
    type: 'contact',
    id: 'contact-shared',
    title: 'Contact',
    layout: 'list',
    email: '',
    work: '',
    mobile: '',
  })
  return next
}

// Name, role, location, photo, contact details, social links, and the first link are the person's own.
// Every other block and the page style come from the shared design.
export function applyFields(template, fields, columns) {
  const content = structuredClone(template)
  const allow = blockFlags(columns)
  const blocks = (content.blocks ?? []).filter((block) => {
    if (block.type === 'socials') return allow.socials
    if (block.type === 'contact') return allow.contact
    if (block.type === 'link') return allow.link
    return true
  })
  content.blocks = blocks
  for (const block of blocks) {
    if (block.type !== 'profile') continue
    if (fields.name) block.title = fields.name
    const detail = [fields.role, fields.location].filter(Boolean).join(' · ')
    if (detail) block.description = detail
    if (fields.photo) {
      if (block.image !== fields.photo) delete block.imageCrop
      block.image = fields.photo
      if (block.shape === 'none') block.shape = 'circle'
    }
  }
  if (allow.socials) {
    const socials = fields.socials ?? []
    let socialBlock = blocks.find((block) => block.type === 'socials')
    if (socials.length) {
      if (!socialBlock) {
        socialBlock = { type: 'socials', id: 'socials-member', items: [] }
        const profileAt = blocks.findIndex((block) => block.type === 'profile')
        blocks.splice(Math.max(0, profileAt + 1), 0, socialBlock)
      }
      socialBlock.items = socials.map(({ icon, url }) => ({ icon, url }))
    } else if (socialBlock) socialBlock.items = []
  }
  if (allow.contact) {
    let contact = blocks.find((block) => block.type === 'contact')
    if (!contact && hasContact(fields)) {
      contact = { type: 'contact', id: 'contact-member', title: 'Contact', layout: 'list', email: '', work: '', mobile: '' }
      const socialAt = blocks.findIndex((block) => block.type === 'socials')
      const profileAt = blocks.findIndex((block) => block.type === 'profile')
      blocks.splice(socialAt >= 0 ? socialAt + 1 : Math.max(0, profileAt + 1), 0, contact)
    }
    if (contact) {
      contact.email = fields.email || ''
      contact.work = fields.work || ''
      contact.mobile = fields.mobile || ''
    }
  }
  if (allow.link) {
    let link = blocks.find((block) => block.type === 'link')
    if (fields.linkTitle || fields.link) {
      if (!link) {
        link = { type: 'link', id: 'link-member', title: '', url: '', icon: 'Globe' }
        blocks.push(link)
      }
      if (fields.linkTitle) link.title = fields.linkTitle
      if (fields.link) link.url = fields.link
    }
  }
  return content
}

function slugify(name) {
  const slug = name
    .trim()
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80)
  return slug || 'page'
}

async function readGroup(groupId) {
  const record = await read(groupKey(groupId))
  if (!record?.data || record.data.deleted) return null
  return { ...record.data, etag: record.etag }
}

function presentGroup(group) {
  return {
    id: group.id,
    name: group.name,
    content: group.content,
    columns: group.columns ?? null,
    updated: group.updated,
    members: group.members ?? [],
  }
}

async function draftMember(group, fields, taken) {
  let slug = await demoSlug(slugify(fields.name))
  while (taken.has(slug)) slug = `${slug.slice(0, 74)}-${randomUUID().slice(0, 5)}`
  taken.add(slug)
  const id = randomUUID()
  const content = applyFields(group.content, fields, group.columns)
  return {
    id,
    title: fields.name,
    slug,
    content,
    published: content,
    publishedTitle: fields.name,
    live: true,
    qrInitialized: true,
    views: 0,
    clicks: 0,
    updated: Date.now(),
    groupId: group.id,
    fields,
    codes: [{ id: randomUUID(), name: 'Main QR code', target: id, active: true }],
  }
}

function storedGroup(group) {
  const stored = { ...group }
  delete stored.etag
  return stored
}

async function mutateGroups(owner, mutate) {
  const key = groupsKey(owner)
  for (let retry = 0; retry < 5; retry++) {
    const current = await read(key)
    const order = current?.data.order ?? []
    const next = mutate(order)
    if (next.length === order.length && next.every((item, index) => item === order[index])) return
    if (await write(key, { order: next }, current?.etag)) return
  }
  throw new ApiError(409, 'Workspace changed. Refresh and try again.')
}

async function changeGroup(groupId, mutate) {
  for (let retry = 0; retry < 5; retry++) {
    const current = await readGroup(groupId)
    check(current, 404, 'Group not found.')
    const next = storedGroup(mutate(current))
    next.updated = Date.now()
    if (await write(groupKey(groupId), next, current.etag)) return readGroup(groupId)
  }
  throw new ApiError(409, 'Workspace changed. Refresh and try again.')
}

async function owned(owner, groupId) {
  const group = await readGroup(groupId)
  check(group?.owner === owner, 404, 'Group not found.')
  return group
}

async function memberPage(owner, group, pageId) {
  const page = await readPage(pageId)
  check(page?.owner === owner && page.groupId === group.id, 404, 'Page not found.')
  return page
}

async function shown(owner, page) {
  return presentPage(owner, page)
}

async function fanOut(owner, group) {
  const pages = []
  for (const pageId of group.members ?? []) {
    for (let retry = 0; retry < 3; retry++) {
      const page = await readPage(pageId)
      if (!page || page.owner !== owner || page.groupId !== group.id) break
      const fields = page.fields ?? {}
      const next = applyFields(group.content, fields, group.columns)
      page.content = next
      if (page.live) {
        page.published = structuredClone(next)
        if (fields.name) page.publishedTitle = fields.name
      }
      page.updated = Date.now()
      try {
        pages.push(await shown(owner, await savePage(page)))
        break
      } catch (error) {
        if (error.status !== 409 || retry === 2) throw error
      }
    }
  }
  return pages
}

export async function listGroups(owner) {
  const order = (await read(groupsKey(owner)))?.data.order ?? []
  const groups = []
  for (const groupId of order) {
    const group = await readGroup(groupId)
    if (group?.owner === owner) groups.push(presentGroup(group))
  }
  return groups
}

export async function forgetMember(owner, groupId, pageId) {
  const group = await readGroup(groupId)
  if (!group || group.owner !== owner || !(group.members ?? []).includes(pageId)) return
  await changeGroup(groupId, (current) => ({
    ...current,
    members: (current.members ?? []).filter((id) => id !== pageId),
  }))
}

export async function editGroup(record, groupId, body) {
  const owner = record.data.id
  if (!groupId) {
    const input = z.strictObject({ name: text(120).min(1) }).parse(body)
    const group = {
      id: randomUUID(),
      owner,
      name: input.name,
      columns: DEFAULT_COLUMNS,
      content: syncBlocks(structuredClone(templates.cv), DEFAULT_COLUMNS),
      members: [],
      updated: Date.now(),
    }
    check(await write(groupKey(group.id), group), 409, 'Workspace changed. Refresh and try again.')
    await mutateGroups(owner, (order) => [group.id, ...order.filter((id) => id !== group.id)])
    return { group: presentGroup(group), pages: [] }
  }

  const input = groupUpdate.parse(body)
  const group = await owned(owner, groupId)
  if (input.action === 'delete') {
    const pages = []
    for (const pageId of group.members ?? []) {
      const page = await readPage(pageId)
      if (!page || page.owner !== owner) continue
      delete page.groupId
      delete page.fields
      page.updated = Date.now()
      pages.push(await shown(owner, await savePage(page)))
    }
    await remove(groupKey(groupId))
    await mutateGroups(owner, (order) => order.filter((id) => id !== groupId))
    return { removedGroup: groupId, pages }
  }

  if (input.action === 'import') {
    check(input.people?.length, 400, 'Add at least one person.')
    const taken = new Set()
    const people = input.people.map((raw) => cleanPerson(raw))
    const columns = columnsForPeople(group.columns, people)
    const shared = Array.isArray(columns)
      ? syncBlocks(group.content, columns)
      : shareContact(group.content, people.some(hasContact))
    const drafting = shared === group.content ? group : { ...group, content: shared, ...(columns ? { columns } : {}) }
    const drafts = []
    for (const fields of people) drafts.push(await draftMember(drafting, fields, taken))
    await addPages(owner, drafts)
    try {
      const saved = await changeGroup(group.id, (current) => ({
        ...current,
        content: shared,
        ...(columns ? { columns } : {}),
        members: [...(current.members ?? []), ...drafts.map((page) => page.id)],
      }))
      const pages = []
      for (const page of drafts) pages.push(await shown(owner, await readPage(page.id)))
      return { group: presentGroup(saved), pages }
    } catch (error) {
      for (const page of drafts) await destroyPage(owner, page).catch(() => {})
      throw error
    }
  }

  if (input.action === 'add' || input.action === 'update') {
    check(input.person, 400, 'Enter a name.')
    const fields = cleanPerson(input.person)
    const shared = Array.isArray(group.columns) ? group.content : shareContact(group.content, hasContact(fields))
    if (input.action === 'add') {
      const page = await draftMember(shared === group.content ? group : { ...group, content: shared }, fields, new Set())
      await addPages(owner, [page])
      try {
        await changeGroup(group.id, (current) => ({
          ...current,
          content: shared,
          members: [...(current.members ?? []), page.id],
        }))
      } catch (error) {
        await destroyPage(owner, page)
        throw error
      }
      return { group: presentGroup(await owned(owner, group.id)), pages: [await shown(owner, await readPage(page.id))] }
    }
    check(input.pageId, 400, 'Page not found.')
    const page = await memberPage(owner, group, input.pageId)
    const next = applyFields(shared, fields, group.columns)
    page.title = fields.name
    page.fields = fields
    page.content = next
    page.updated = Date.now()
    if (page.live) {
      page.published = structuredClone(next)
      page.publishedTitle = fields.name
    }
    const savedPage = await savePage(page)
    const savedGroup =
      shared === group.content
        ? group
        : await changeGroup(group.id, (current) => ({
            ...current,
            content: shared,
          }))
    return { group: presentGroup(savedGroup), pages: [await shown(owner, savedPage)] }
  }

  if (input.action === 'remove') {
    check(input.pageId, 400, 'Page not found.')
    const page = await memberPage(owner, group, input.pageId)
    await destroyPage(owner, page)
    const saved = await changeGroup(group.id, (current) => ({
      ...current,
      members: (current.members ?? []).filter((member) => member !== page.id),
    }))
    return { group: presentGroup(saved), pages: [], removed: page.id }
  }

  let content = group.content
  let columns = group.columns ?? null
  if (input.content) {
    validateContent(input.content)
    check(Array.isArray(input.content.blocks), 400, 'Page needs a list of blocks.')
    content = input.content
    if (Array.isArray(columns)) columns = reconcileColumns(columns, content)
  }
  if (input.columns) {
    const unknown = input.columns.filter((id) => !COLUMN_IDS.includes(id))
    check(unknown.length === 0, 400, 'Choose a column from the list.')
    columns = normalizeColumns(input.columns)
    content = syncBlocks(content, columns)
  }
  const name = (input.name || input.title || group.name).trim() || group.name
  const saved = await changeGroup(group.id, (current) => ({
    ...current,
    name,
    content,
    ...(Array.isArray(columns) ? { columns } : {}),
  }))
  const pages = input.content || input.columns ? await fanOut(owner, saved) : []
  return { group: presentGroup(saved), pages }
}

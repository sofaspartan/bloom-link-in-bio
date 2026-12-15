import { randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { z } from 'zod'
import { templates } from '../src/samples.js'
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
const person = z.strictObject({
  name: text(120).min(1),
  role: text(120).optional().default(''),
  location: text(120).optional().default(''),
  photo: text(300).optional().default(''),
  linkTitle: text(120).optional().default(''),
  link: text(300).optional().default(''),
})
const groupUpdate = z.strictObject({
  name: text(120).min(1).optional(),
  title: text(120).optional(),
  content: z.custom((value) => !!value && typeof value === 'object' && !Array.isArray(value)).optional(),
  action: z.enum(['delete', 'add', 'update', 'remove']).optional(),
  pageId: id.optional(),
  person: person.optional(),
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
  if (!value) return ''
  check((value.startsWith('/') || value.startsWith('https://')) && !value.startsWith('//'), 400, 'Choose a photo from your library.')
  return value
}

function safeLink(value) {
  if (!value) return ''
  check(
    (value.startsWith('/') || value.startsWith('https://') || value.startsWith('mailto:')) && !value.startsWith('//'),
    400,
    'Enter an https or mailto link.',
  )
  return value
}

function cleanPerson(input) {
  return {
    name: input.name,
    role: input.role,
    location: input.location,
    photo: safePhoto(input.photo),
    linkTitle: input.linkTitle,
    link: safeLink(input.link),
  }
}

// Name, role, location, photo, and the first link are the person's own.
// Every other block and the page style come from the shared design.
export function applyFields(template, fields) {
  const content = structuredClone(template)
  for (const block of content.blocks ?? []) {
    if (block.type !== 'profile') continue
    if (fields.name) block.title = fields.name
    const detail = [fields.role, fields.location].filter(Boolean).join(' · ')
    if (detail) block.description = detail
    if (fields.photo) block.image = fields.photo
  }
  const link = (content.blocks ?? []).find((block) => block.type === 'link')
  if (link) {
    if (fields.linkTitle) link.title = fields.linkTitle
    if (fields.link) link.url = fields.link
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
  return { id: group.id, name: group.name, content: group.content, updated: group.updated }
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
      page.content = applyFields(group.content, page.fields ?? {})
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
      content: structuredClone(templates.cv),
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

  if (input.action === 'add' || input.action === 'update') {
    check(input.person, 400, 'Enter a name.')
    const fields = cleanPerson(input.person)
    if (input.action === 'add') {
      const page = {
        id: randomUUID(),
        title: fields.name,
        slug: await demoSlug(slugify(fields.name)),
        content: applyFields(group.content, fields),
        live: false,
        views: 0,
        clicks: 0,
        updated: Date.now(),
        groupId: group.id,
        fields,
      }
      await addPages(owner, [page])
      try {
        await changeGroup(group.id, (current) => ({
          ...current,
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
    page.title = fields.name
    page.fields = fields
    page.content = applyFields(group.content, fields)
    page.updated = Date.now()
    return { group: presentGroup(group), pages: [await shown(owner, await savePage(page))] }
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
  if (input.content) {
    validateContent(input.content)
    check(Array.isArray(input.content.blocks), 400, 'Page needs a list of blocks.')
    content = input.content
  }
  const name = (input.name || input.title || group.name).trim() || group.name
  const saved = await changeGroup(group.id, (current) => ({ ...current, name, content }))
  const pages = input.content && !isDeepStrictEqual(input.content, group.content) ? await fanOut(owner, saved) : []
  return { group: presentGroup(saved), pages }
}

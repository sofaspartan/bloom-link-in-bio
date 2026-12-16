// Sheet columns and the design blocks they own. Name stays on. Socials and the
// link columns start off; turning one on puts that block in the shared design.
export const SHEET_COLUMNS = [
  { id: 'name', label: 'Name', locked: true },
  { id: 'role', label: 'Role' },
  { id: 'location', label: 'Location' },
  { id: 'email', label: 'Email', block: 'contact' },
  { id: 'work', label: 'Work phone', block: 'contact' },
  { id: 'mobile', label: 'Mobile phone', block: 'contact' },
  { id: 'photo', label: 'Photo' },
  { id: 'socials', label: 'Socials', block: 'socials' },
  { id: 'linkTitle', label: 'Link label', block: 'link' },
  { id: 'link', label: 'Link', block: 'link' },
]

export const COLUMN_IDS = SHEET_COLUMNS.map((column) => column.id)
export const DEFAULT_COLUMNS = ['name', 'role', 'location', 'email', 'work', 'mobile', 'photo']

export function normalizeColumns(value) {
  const known = new Set(COLUMN_IDS)
  const picked = []
  for (const id of value ?? []) {
    if (known.has(id) && !picked.includes(id)) picked.push(id)
  }
  if (!picked.includes('name')) picked.unshift('name')
  return COLUMN_IDS.filter((id) => picked.includes(id))
}

// Missing columns means an older group: every block is still allowed.
export function blockFlags(columns) {
  if (!Array.isArray(columns)) return { socials: true, contact: true, link: true }
  const on = new Set(columns)
  return {
    socials: on.has('socials'),
    contact: on.has('email') || on.has('work') || on.has('mobile'),
    link: on.has('link') || on.has('linkTitle'),
  }
}

function insertBlock(blocks, block, after) {
  if (blocks.some((item) => item.type === block.type)) return
  let at = -1
  blocks.forEach((item, index) => {
    if (after.includes(item.type)) at = index
  })
  blocks.splice(at + 1, 0, block)
}

// Add the block for a column that was turned on, and drop it when the column is gone.
export function syncBlocks(content, columns) {
  const next = structuredClone(content ?? { style: {}, blocks: [] })
  const flags = blockFlags(columns)
  const blocks = (next.blocks ?? []).filter((block) => {
    if (block.type === 'socials') return flags.socials
    if (block.type === 'contact') return flags.contact
    if (block.type === 'link') return flags.link
    return true
  })
  if (flags.socials) insertBlock(blocks, { type: 'socials', id: 'socials-shared', items: [] }, ['profile'])
  if (flags.contact) {
    insertBlock(
      blocks,
      { type: 'contact', id: 'contact-shared', title: 'Contact', layout: 'list', email: '', work: '', mobile: '' },
      ['socials', 'profile'],
    )
  }
  if (flags.link) {
    insertBlock(
      blocks,
      { type: 'link', id: 'link-shared', title: 'Link', url: '', icon: 'Globe' },
      ['contact', 'socials', 'profile'],
    )
  }
  next.blocks = blocks
  return next
}

// A design save that adds or deletes Socials, Contact, or Link keeps the sheet in step.
export function reconcileColumns(columns, content) {
  if (!Array.isArray(columns)) return null
  const types = new Set((content?.blocks ?? []).map((block) => block.type))
  let next = columns.filter((id) => {
    const spec = SHEET_COLUMNS.find((column) => column.id === id)
    return !spec?.block || types.has(spec.block)
  })
  for (const block of ['socials', 'contact', 'link']) {
    const ids = SHEET_COLUMNS.filter((column) => column.block === block).map((column) => column.id)
    if (types.has(block) && !ids.some((id) => next.includes(id))) next = [...next, ...ids]
  }
  return normalizeColumns(next)
}

export function columnsForPeople(columns, people) {
  if (!Array.isArray(columns)) return null
  const next = [...columns]
  const add = (id) => {
    if (!next.includes(id)) next.push(id)
  }
  if (people.some((person) => person.socials?.length)) add('socials')
  if (people.some((person) => person.link || person.linkTitle)) {
    add('linkTitle')
    add('link')
  }
  if (people.some((person) => person.email || person.work || person.mobile)) {
    add('email')
    add('work')
    add('mobile')
  }
  return normalizeColumns(next)
}

import { contactHref, normalizeEmail, normalizeLink, normalizePhone } from './sheet.js'

export const CONTACT_KINDS = [
  ['email', 'Email'],
  ['phone', 'Phone'],
  ['link', 'Link'],
  ['social', 'Social'],
  ['other', 'Other'],
]

const KIND_ICON = {
  email: 'Mail',
  phone: 'Phone',
  link: 'Globe',
  social: 'Instagram',
  other: 'MessageCircle',
}

const KIND_LABEL = {
  email: 'Email',
  phone: 'Phone',
  link: 'Website',
  social: 'Social',
  other: 'Contact',
}

const SLOTS = {
  email: { kind: 'email', label: 'Email', icon: 'Mail' },
  work: { kind: 'phone', label: 'Work', icon: 'Phone' },
  mobile: { kind: 'phone', label: 'Mobile', icon: 'Smartphone' },
}

export function defaultContactIcon(kind) {
  return KIND_ICON[kind] || 'Link'
}

export function contactItems(block) {
  if (Array.isArray(block?.items)) return block.items.filter((item) => item && typeof item === 'object')
  return ['email', 'work', 'mobile'].map((id) => ({
    id,
    ...SLOTS[id],
    value: typeof block?.[id] === 'string' ? block[id] : '',
  }))
}

export function newContactItem(kind = 'email') {
  const safe = KIND_ICON[kind] ? kind : 'other'
  return {
    id: `${safe}-${Math.random().toString(36).slice(2, 8)}`,
    kind: safe,
    label: KIND_LABEL[safe],
    icon: KIND_ICON[safe],
    value: '',
    arrow: 'ArrowUpRight',
    showArrow: true,
  }
}

export function itemKind(item) {
  if (CONTACT_KINDS.some(([kind]) => kind === item?.kind)) return item.kind
  if (item?.id === 'email') return 'email'
  if (item?.id === 'work' || item?.id === 'mobile') return 'phone'
  return 'other'
}

export function itemValue(item) {
  return typeof item?.value === 'string' ? item.value : ''
}

export function itemDisplay(item, value = itemValue(item)) {
  const kind = itemKind(item)
  if (kind === 'email') return normalizeEmail(value) || ''
  if (kind === 'phone') return normalizePhone(value) || ''
  return String(value ?? '').trim()
}

export function itemHref(item, value = itemValue(item)) {
  const kind = itemKind(item)
  if (kind === 'email') {
    const email = normalizeEmail(value)
    return email ? `mailto:${email}` : ''
  }
  if (kind === 'phone') {
    const phone = normalizePhone(value)
    return phone ? contactHref('phone', phone) : ''
  }
  return normalizeLink(value) || ''
}

export function buttonHref(action, value) {
  if (action === 'email') {
    const email = normalizeEmail(value)
    return email ? `mailto:${email}` : ''
  }
  if (action === 'phone') {
    const phone = normalizePhone(value)
    return phone ? contactHref('phone', phone) : ''
  }
  return typeof value === 'string' ? value : ''
}

export function nextContactLabel(item, kind) {
  const previous = KIND_LABEL[itemKind(item)]
  if (!item?.label || item.label === previous) return KIND_LABEL[kind] || 'Contact'
  return item.label
}

// Sheet columns fill the original Email, Work, and Mobile rows. A method the
// design removed stays gone, and any extra method keeps the value set on it.
export function fillContact(contact, fields) {
  const email = fields?.email || ''
  const work = fields?.work || ''
  const mobile = fields?.mobile || ''
  contact.email = email
  contact.work = work
  contact.mobile = mobile
  if (!Array.isArray(contact.items)) return contact
  for (const item of contact.items) {
    if (item?.id === 'email') item.value = email
    if (item?.id === 'work') item.value = work
    if (item?.id === 'mobile') item.value = mobile
  }
  return contact
}

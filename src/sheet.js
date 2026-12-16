export const TEMPLATE_HEADERS = [
  'Name',
  'Role',
  'Location',
  'Email',
  'Work phone',
  'Mobile phone',
  'Photo',
  'Social 1 icon',
  'Social 1 url',
  'Social 2 icon',
  'Social 2 url',
  'Social 3 icon',
  'Social 3 url',
  'Link label',
  'Link url',
]

export const EXAMPLE_ROW = [
  'Example Person',
  'Designer',
  'Brooklyn',
  'hello@example.com',
  '(718) 555-0100',
  '(917) 555-0199',
  '',
  'Instagram',
  'https://instagram.com/example',
  'Linkedin',
  'https://linkedin.com/in/example',
  'Mail',
  'hello@example.com',
  'Portfolio',
  'https://example.com',
]

export const MAX_IMPORT = 200

const ICONS = [
  'Globe',
  'Link',
  'ShoppingBag',
  'Mail',
  'Music',
  'Camera',
  'Briefcase',
  'Calendar',
  'Heart',
  'Star',
  'Play',
  'FileText',
  'Instagram',
  'Twitter',
  'X',
  'Github',
  'Youtube',
  'Linkedin',
  'TikTok',
  'Facebook',
  'Dribbble',
  'Spotify',
  'Behance',
  'Pinterest',
  'WhatsApp',
  'Telegram',
  'Discord',
  'Twitch',
  'Snapchat',
  'Reddit',
  'Threads',
  'Bluesky',
  'Mastodon',
  'Slack',
  'Medium',
  'Patreon',
  'SoundCloud',
  'Apple',
  'Google',
  'Amazon',
  'Etsy',
  'Shopify',
  'PayPal',
  'Vimeo',
  'Bandcamp',
  'Steam',
  'Kickstarter',
  'Goodreads',
  'IMDb',
  'CodePen',
  'StackOverflow',
  'Figma',
]

const ALIASES = {
  email: 'Mail',
  e_mail: 'Mail',
  mail: 'Mail',
  ig: 'Instagram',
  insta: 'Instagram',
  yt: 'Youtube',
  youtube: 'Youtube',
  tiktok: 'TikTok',
  tik_tok: 'TikTok',
  twitter: 'Twitter',
  x: 'X',
  xtwitter: 'X',
  github: 'Github',
  facebook: 'Facebook',
  fb: 'Facebook',
  dribbble: 'Dribbble',
  spotify: 'Spotify',
  behance: 'Behance',
  pinterest: 'Pinterest',
  whatsapp: 'WhatsApp',
  wa: 'WhatsApp',
  telegram: 'Telegram',
  discord: 'Discord',
  twitch: 'Twitch',
  snapchat: 'Snapchat',
  reddit: 'Reddit',
  threads: 'Threads',
  bluesky: 'Bluesky',
  bsky: 'Bluesky',
  mastodon: 'Mastodon',
  slack: 'Slack',
  medium: 'Medium',
  patreon: 'Patreon',
  soundcloud: 'SoundCloud',
  apple: 'Apple',
  google: 'Google',
  amazon: 'Amazon',
  etsy: 'Etsy',
  shopify: 'Shopify',
  paypal: 'PayPal',
  vimeo: 'Vimeo',
  bandcamp: 'Bandcamp',
  steam: 'Steam',
  kickstarter: 'Kickstarter',
  goodreads: 'Goodreads',
  imdb: 'IMDb',
  codepen: 'CodePen',
  stackoverflow: 'StackOverflow',
  figma: 'Figma',
  globe: 'Globe',
  music: 'Music',
  camera: 'Camera',
  shoppingbag: 'ShoppingBag',
  shop: 'ShoppingBag',
  briefcase: 'Briefcase',
  calendar: 'Calendar',
  heart: 'Heart',
  star: 'Star',
  play: 'Play',
  filetext: 'FileText',
  file: 'FileText',
}

const FIELDS = {
  name: 'name',
  fullname: 'name',
  person: 'name',
  role: 'role',
  job: 'role',
  jobtitle: 'role',
  position: 'role',
  location: 'location',
  city: 'location',
  place: 'location',
  photo: 'photo',
  image: 'photo',
  photourl: 'photo',
  picture: 'photo',
  avatar: 'photo',
  email: 'email',
  emailaddress: 'email',
  workphone: 'work',
  workphonenumber: 'work',
  officephone: 'work',
  businessphone: 'work',
  phone: 'work',
  telephone: 'work',
  mobile: 'mobile',
  mobilephone: 'mobile',
  mobilephonenumber: 'mobile',
  cellphone: 'mobile',
  cellphonenumber: 'mobile',
  cell: 'mobile',
  linklabel: 'linkTitle',
  linktitle: 'linkTitle',
  buttonlabel: 'linkTitle',
  buttontext: 'linkTitle',
  linktext: 'linkTitle',
  linkurl: 'link',
  link: 'link',
  url: 'link',
  website: 'link',
  websiteurl: 'link',
  buttonurl: 'link',
  web: 'link',
  site: 'link',
}

export const socialIcons = ICONS

const iconByKey = new Map(ICONS.map((name) => [norm(name), name]))
for (const [key, name] of Object.entries(ALIASES)) iconByKey.set(key, name)

function norm(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
}

export function socialIcon(value) {
  const key = norm(value)
  if (!key) return ''
  return iconByKey.get(key) ?? null
}

export function normalizeLink(value) {
  const raw = String(value ?? '').trim()
  if (!raw) return ''
  if (/\s/.test(raw)) return null
  let url = raw
  if (/^http:\/\//i.test(url)) url = `https://${url.slice(7)}`
  if (/^www\./i.test(url)) url = `https://${url}`
  if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(url)) url = `mailto:${url}`
  if (!/^[a-z][\w+.-]*:/i.test(url) && !url.startsWith('/')) {
    if (!/^[\w.-]+\.[a-z]{2,}([/:?#].*)?$/i.test(url)) return null
    url = `https://${url}`
  }
  if (url.startsWith('//')) return null
  if (/^(https:\/\/|mailto:|tel:|\/)/i.test(url)) return url
  return null
}

export function normalizePhoto(value) {
  const raw = String(value ?? '').trim()
  if (!raw) return ''
  if (/\s/.test(raw)) return null
  let url = raw
  if (/^http:\/\//i.test(url)) url = `https://${url.slice(7)}`
  if (/^www\./i.test(url)) url = `https://${url}`
  if (!/^[a-z][\w+.-]*:/i.test(url) && !url.startsWith('/')) {
    if (!/^[\w.-]+\.[a-z]{2,}([/:?#].*)?$/i.test(url)) return null
    url = `https://${url}`
  }
  if ((url.startsWith('/') || url.startsWith('https://')) && !url.startsWith('//')) return url
  return null
}

export function normalizeEmail(value) {
  const raw = String(value ?? '').trim()
  if (!raw) return ''
  const address = raw.replace(/^mailto:/i, '')
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address)) return null
  return address
}

export function normalizePhone(value) {
  const raw = String(value ?? '').trim()
  if (!raw) return ''
  const body = raw.replace(/^tel:/i, '').trim()
  const digits = body.replace(/\D/g, '')
  if (digits.length < 7 || digits.length > 15) return null
  if (/[^\d+\s().-]/.test(body)) return null
  return body
}

export function contactHref(kind, value) {
  if (!value) return ''
  if (kind === 'email') return `mailto:${value}`
  const digits = String(value).replace(/\D/g, '')
  return `tel:${String(value).trim().startsWith('+') ? '+' : ''}${digits}`
}

function csvEscape(value) {
  const text = String(value ?? '')
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

export function templateCsv() {
  return `${[TEMPLATE_HEADERS, EXAMPLE_ROW].map((row) => row.map(csvEscape).join(',')).join('\r\n')}\r\n`
}

export function parseDelimited(text) {
  const source = String(text ?? '').replace(/^\uFEFF/, '')
  const headerLine = source.split(/\r?\n/, 1)[0] ?? ''
  const counts = [',', '\t', ';'].map((delimiter) => [delimiter, headerLine.split(delimiter).length - 1])
  const [delimiter, count] = counts.reduce((best, item) => (item[1] > best[1] ? item : best))
  return parseCsv(source, count ? delimiter : ',')
}

function parseCsv(source, delimiter) {
  const rows = []
  let row = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < source.length; i++) {
    const char = source[i]
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          cell += '"'
          i++
        } else quoted = false
      } else cell += char
      continue
    }
    if (char === '"') quoted = true
    else if (char === delimiter) {
      row.push(cell)
      cell = ''
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += char
  }
  if (cell.length || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows
}

function cellText(value) {
  if (value == null) return ''
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10)
  return String(value).trim()
}

function socialPair(key) {
  let match = key.match(/^social(\d+)(icon|url)$/)
  if (match) return { pair: Number(match[1]), part: match[2] }
  match = key.match(/^social(icon|url)(\d+)$/)
  if (match) return { pair: Number(match[2]), part: match[1] }
  if (key === 'socialicon') return { pair: 1, part: 'icon' }
  if (key === 'socialurl' || key === 'sociallink') return { pair: 1, part: 'url' }
  return null
}

function classify(key) {
  if (!key) return null
  if (FIELDS[key]) return { kind: 'field', field: FIELDS[key] }
  const pair = socialPair(key)
  if (pair && pair.pair >= 1 && pair.pair <= 8) return { kind: 'pair', ...pair }
  const icon = iconByKey.get(key)
  if (icon) return { kind: 'social', icon }
  return null
}

function personFromRow(row, columns) {
  const fields = { name: '', role: '', location: '', email: '', work: '', mobile: '', photo: '', linkTitle: '', link: '' }
  const pairs = new Map()
  const named = []
  for (const column of columns) {
    const value = cellText(row[column.index])
    if (column.kind === 'field') {
      if (!fields[column.field]) fields[column.field] = value
      continue
    }
    if (column.kind === 'pair') {
      const slot = pairs.get(column.pair) ?? { icon: '', url: '' }
      if (!slot[column.part]) slot[column.part] = value
      pairs.set(column.pair, slot)
      continue
    }
    if (value) named.push({ icon: column.icon, url: value })
  }
  const problems = []
  const socials = []
  const seen = new Set()
  function addSocial(iconName, url) {
    if (!iconName && !url) return
    if (!url) return
    const icon = socialIcon(iconName)
    if (!icon) {
      problems.push(`unknown social icon “${iconName || 'blank'}”`)
      return
    }
    const link = normalizeLink(url)
    if (link == null) {
      problems.push(`social link for ${icon} needs a web address or email`)
      return
    }
    if (!link || seen.has(icon)) return
    seen.add(icon)
    socials.push({ icon, url: link })
  }
  for (const pair of [...pairs.keys()].sort((a, b) => a - b)) addSocial(pairs.get(pair).icon, pairs.get(pair).url)
  for (const item of named) addSocial(item.icon, item.url)
  if (socials.length > 8) socials.length = 8
  const link = normalizeLink(fields.link)
  if (link == null) problems.push('the link needs to be a web address or email')
  const email = normalizeEmail(fields.email)
  if (email == null) problems.push('the email needs to be an email address')
  const work = normalizePhone(fields.work)
  if (work == null) problems.push('the work phone needs to be a phone number')
  const mobile = normalizePhone(fields.mobile)
  if (mobile == null) problems.push('the mobile phone needs to be a phone number')
  const photo = normalizePhoto(fields.photo)
  if (photo == null) problems.push('the photo needs to be an https link')
  if (!fields.name) problems.push('a name is required')
  if (problems.length) return { error: problems.join('; ') }
  return {
    person: {
      name: fields.name,
      role: fields.role,
      location: fields.location,
      photo: photo || '',
      email: email || '',
      work: work || '',
      mobile: mobile || '',
      linkTitle: fields.linkTitle,
      link: link || '',
      socials,
      example: fields.name === 'Example Person',
    },
  }
}

export function rowsToPeople(rows) {
  const matrix = (rows ?? []).map((row) => (Array.isArray(row) ? row : []).map(cellText))
  const headerIndex = matrix.findIndex((row) => row.some((cell) => cell.trim()))
  if (headerIndex < 0) return { people: [], errors: [{ row: 1, message: 'The file is empty.' }] }
  const headers = matrix[headerIndex].map((cell) => norm(cell))
  if (!headers.some((key) => FIELDS[key] === 'name')) {
    return {
      people: [],
      errors: [{ row: headerIndex + 1, message: 'Add a Name column. Download the template to start from the right headers.' }],
    }
  }
  const seenFields = new Set()
  const columns = []
  headers.forEach((key, index) => {
    const spec = classify(key)
    if (!spec) return
    if (spec.kind === 'field') {
      if (seenFields.has(spec.field)) return
      seenFields.add(spec.field)
    }
    columns.push({ index, ...spec })
  })
  const people = []
  const errors = []
  for (let index = headerIndex + 1; index < matrix.length; index++) {
    const row = matrix[index]
    if (!row.some((cell) => cell.trim())) continue
    if (people.length >= MAX_IMPORT) {
      errors.push({ row: index + 1, message: `Only the first ${MAX_IMPORT} people can be imported at once.` })
      break
    }
    const result = personFromRow(row, columns)
    if (result.error) errors.push({ row: index + 1, message: `Row ${index + 1}: ${result.error}.` })
    else people.push({ ...result.person, row: index + 1 })
  }
  return { people, errors }
}

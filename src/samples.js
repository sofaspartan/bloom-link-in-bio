export const photo = (name) => `/gallery/${name}.${name === 'forma' ? 'svg' : 'webp'}`
export const library = {
  lake: 'Mountain lake',
  summit: 'Sunrise',
  river: 'Cascade river',
  road: 'Desert road',
  alps: 'The Alps',
  sea: 'Sea breeze',
  studio: 'Design studio',
  desert: 'Hill country',
  yoga: 'Retreat',
  concert: 'Live music',
  kitchen: 'Fresh ingredients',
  bowl: 'Salad bowl',
  greens: 'Organic produce',
  forma: 'Forma logo',
  mia: 'Mia',
  noah: 'Noah',
  olivia: 'Olivia',
  jay: 'Jay',
  lily: 'Lily',
}
export const stock = Object.entries(library).map(([id, name]) => ({
  id,
  name,
  url: photo(id),
  type: 'image/webp',
  stock: true,
}))
export const defaults = {
  bg: '#f1ebff',
  text: '#201d2a',
  button: '#ffffff',
  buttonText: '#201d2a',
  radius: 28,
  align: 'center',
  font: 'DM Sans',
  gap: 14,
  size: 16,
  top: 36,
  image: '',
  shade: 0,
}
const profile = (title, description, image) => ({
  type: 'profile',
  title,
  description,
  image: image ? photo(image) : '',
  shape: 'circle',
})
const link = (title, icon, url) => ({ type: 'link', title, icon, url })
const socials = (...icons) => ({
  type: 'socials',
  items: icons.map((icon) => ({
    icon,
    url: icon === 'Mail' ? 'mailto:hello@example.com' : `https://${icon.toLowerCase()}.com`,
  })),
})
const gallery = (...images) => ({
  type: 'gallery',
  columns: 3,
  items: images.map((id) => ({ image: photo(id), title: library[id], url: '' })),
})
const job = (title, description, date) => ({ type: 'experience', title, description, date })
function content(style, ...blocks) {
  return { style: { ...defaults, ...style }, blocks: blocks.map((b, i) => ({ ...b, id: `${b.type}-${i}` })) }
}
const resume = [
  job('Senior Product Designer', 'Studio North · New York', '2023 – Present'),
  job('Product Designer', 'Forma · Remote', '2020 – 2023'),
  { type: 'text', title: 'Education', description: 'BFA, Communication Design' },
  link('Get in touch', 'Mail', 'mailto:hello@example.com'),
]
export const templates = {
  links: content(
    {},
    profile('Your name', 'A little about you'),
    socials('Instagram', 'Linkedin', 'Mail'),
    link('My website', 'Globe', ''),
    link('Contact me', 'Mail', ''),
  ),
  cv: content(
    { bg: '#fffaf0', align: 'left', button: '#191923', buttonText: '#ffffff', radius: 10, gap: 20 },
    profile('Your name', 'Your role · Location'),
    socials('Linkedin', 'Mail'),
    { type: 'contact', title: 'Contact', layout: 'list', email: '', work: '', mobile: '' },
    { type: 'text', title: 'Experience' },
    ...resume,
  ),
  blank: content({ bg: '#ffffff', button: '#23222a', buttonText: '#ffffff' }),
}
function sample(title, slug, sampleViews, sampleClicks, content) {
  return {
    title,
    slug,
    sample: true,
    sampleViews,
    sampleClicks,
    live: !!sampleViews,
    content,
    views: 0,
    clicks: 0,
  }
}
export const demoPages = [
  sample(
    'Mia Chen',
    'miachen',
    2840,
    862,
    content(
      { bg: '#fce1df', text: '#281b21', font: 'DM Sans' },
      profile('Mia Chen', 'Designer & illustrator', 'mia'),
      socials('Instagram', 'Dribbble', 'Linkedin', 'Mail'),
      link('My portfolio', 'Briefcase', 'https://dribbble.com'),
      link('Shop my prints', 'ShoppingBag', 'https://etsy.com'),
      link('Work with me', 'Mail', 'mailto:hello@example.com'),
    ),
  ),
  sample(
    'Noah Rivers',
    'noahrivers',
    1520,
    386,
    content(
      { bg: '#213232', image: photo('lake'), shade: 37, text: '#ffffff', font: 'Georgia', radius: 9 },
      profile('Noah Rivers', 'Travel & landscape photographer', 'noah'),
      socials('Instagram', 'Youtube', 'Globe', 'Mail'),
      gallery('summit', 'alps', 'road', 'river', 'lake', 'desert'),
      link('Book a session', 'Camera', 'mailto:hello@example.com'),
    ),
  ),
  sample(
    'Studio Forma',
    'studioforma',
    0,
    0,
    content(
      {
        bg: '#d7c7ff',
        text: '#181521',
        button: '#181521',
        buttonText: '#ffffff',
        font: 'Space Grotesk',
        radius: 12,
        gap: 13,
      },
      profile('Studio Forma', 'Independent design studio', 'forma'),
      link('Visit our website', 'Globe', 'https://www.behance.net'),
      link('Selected work', 'Star', 'https://dribbble.com'),
      link('Start a project', 'Mail', 'mailto:hello@example.com'),
      socials('Instagram', 'Behance', 'Dribbble'),
    ),
  ),
  sample(
    'The Green Plate',
    'greenplate',
    945,
    243,
    content(
      { bg: '#dae8cf', text: '#203e2e', button: '#234932', buttonText: '#ffffff', font: 'Georgia' },
      profile('The Green Plate', 'Fresh recipes for everyday living', 'bowl'),
      socials('Instagram', 'Pinterest', 'Youtube'),
      gallery('kitchen', 'greens', 'bowl'),
      link('Browse recipes', 'Heart', 'https://www.bonappetit.com/'),
    ),
  ),
  sample(
    'Jay Ellis',
    'jayellis',
    4270,
    1105,
    content(
      {
        bg: '#161616',
        image: photo('concert'),
        shade: 63,
        text: '#ffffff',
        button: '#ddfb75',
        font: 'Space Grotesk',
        radius: 8,
      },
      profile('Jay Ellis', 'Artist · Producer · DJ', 'jay'),
      socials('Spotify', 'Instagram', 'Youtube', 'TikTok'),
      link('Stream my new EP', 'Play', 'https://open.spotify.com'),
      link('Tour dates', 'Calendar', 'https://www.bandsintown.com/'),
    ),
  ),
  sample(
    'Olivia Bennett — CV',
    'oliviabennett',
    0,
    0,
    content(
      { bg: '#ffebc7', text: '#352719', font: 'Inter', gap: 18, align: 'left', top: 50 },
      profile('Olivia Bennett', 'Product Designer · New York', 'olivia'),
      socials('Linkedin', 'Dribbble', 'Mail'),
      { type: 'divider' },
      ...resume,
    ),
  ),
]

import * as Lucide from 'lucide-react'
import {
  FaAmazon,
  FaApple,
  FaBandcamp,
  FaBehance,
  FaBluesky,
  FaCodepen,
  FaDiscord,
  FaDribbble,
  FaEtsy,
  FaFacebook,
  FaFigma,
  FaGithub,
  FaGoodreads,
  FaGoogle,
  FaImdb,
  FaInstagram,
  FaKickstarter,
  FaLinkedin,
  FaMastodon,
  FaMedium,
  FaPatreon,
  FaPaypal,
  FaPinterest,
  FaReddit,
  FaShopify,
  FaSlack,
  FaSnapchat,
  FaSoundcloud,
  FaSpotify,
  FaStackOverflow,
  FaSteam,
  FaTelegram,
  FaThreads,
  FaTiktok,
  FaTwitch,
  FaTwitter,
  FaVimeo,
  FaWhatsapp,
  FaXTwitter,
  FaYoutube,
} from 'react-icons/fa6'

const lucideIcons = Object.fromEntries(
  Object.entries(Lucide.icons).filter(([, Icon]) => typeof Icon === 'function' || Icon?.$$typeof),
)

const brandIcons = {
  Instagram: FaInstagram,
  Twitter: FaTwitter,
  X: FaXTwitter,
  Github: FaGithub,
  Youtube: FaYoutube,
  Linkedin: FaLinkedin,
  TikTok: FaTiktok,
  Facebook: FaFacebook,
  Dribbble: FaDribbble,
  Spotify: FaSpotify,
  Behance: FaBehance,
  Pinterest: FaPinterest,
  WhatsApp: FaWhatsapp,
  Telegram: FaTelegram,
  Discord: FaDiscord,
  Twitch: FaTwitch,
  Snapchat: FaSnapchat,
  Reddit: FaReddit,
  Threads: FaThreads,
  Bluesky: FaBluesky,
  Mastodon: FaMastodon,
  Slack: FaSlack,
  Medium: FaMedium,
  Patreon: FaPatreon,
  SoundCloud: FaSoundcloud,
  Apple: FaApple,
  Google: FaGoogle,
  Amazon: FaAmazon,
  Etsy: FaEtsy,
  Shopify: FaShopify,
  PayPal: FaPaypal,
  Vimeo: FaVimeo,
  Bandcamp: FaBandcamp,
  Steam: FaSteam,
  Kickstarter: FaKickstarter,
  Goodreads: FaGoodreads,
  IMDb: FaImdb,
  CodePen: FaCodepen,
  StackOverflow: FaStackOverflow,
  Figma: FaFigma,
}

export const iconMap = { ...lucideIcons, ...brandIcons }

const featured = [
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
  ...Object.keys(brandIcons),
]
const featuredSet = new Set(featured)
export const buttonIconNames = [
  ...featured.filter((name) => iconMap[name]),
  ...Object.keys(lucideIcons)
    .filter((name) => !featuredSet.has(name))
    .sort((a, b) => a.localeCompare(b)),
]

export const socialIconNames = [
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
  ...Object.keys(brandIcons),
]

const arrowNames = [
  'ArrowUpRight',
  'ArrowRight',
  'MoveRight',
  'ChevronRight',
  'ChevronsRight',
  'CircleArrowRight',
  'CircleChevronRight',
  'ArrowDown',
  'ExternalLink',
  'Download',
  'Send',
  'Plus',
]
export const arrows = Object.fromEntries(arrowNames.map((name) => [name, lucideIcons[name]]))

export function iconLabel(name) {
  return name ? name.replace(/([a-z0-9])([A-Z])/g, '$1 $2') : 'None'
}

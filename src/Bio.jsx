import { useEffect, useState } from 'react'
import {
  Globe,
  ShoppingBag,
  Mail,
  Music,
  Camera,
  Briefcase,
  Calendar,
  Heart,
  Star,
  Play,
  FileText,
  Link,
  ArrowUpRight,
  ArrowRight,
  MoveRight,
  ChevronRight,
  ChevronsRight,
  CircleArrowRight,
  CircleChevronRight,
  ArrowDown,
  ExternalLink,
  Send,
  Plus,
  Download,
  Image,
  Rss,
} from 'lucide-react'
import {
  FaInstagram,
  FaTwitter,
  FaGithub,
  FaYoutube,
  FaLinkedin,
  FaTiktok,
  FaFacebook,
  FaDribbble,
  FaSpotify,
  FaBehance,
  FaPinterest,
  FaXTwitter,
} from 'react-icons/fa6'
import { defaults } from './samples'
import { PhotoFrame } from './PhotoFrame'
import '@fontsource-variable/lora'
import './bio.css'

export const arrows = {
  ArrowUpRight,
  ArrowRight,
  MoveRight,
  ChevronRight,
  ChevronsRight,
  CircleArrowRight,
  CircleChevronRight,
  ArrowDown,
  ExternalLink,
  Download,
  Send,
  Plus,
}
export const galleryRatios = {
  '1 / 1': 'Square · 1:1',
  '4 / 5': 'Portrait · 4:5',
  '2 / 3': 'Tall · 2:3',
  '4 / 3': 'Landscape · 4:3',
  '3 / 2': 'Classic · 3:2',
  '16 / 9': 'Wide · 16:9',
}
const icons = {
  ...arrows,
  Globe,
  ShoppingBag,
  Mail,
  Music,
  Camera,
  Briefcase,
  Calendar,
  Heart,
  Star,
  Play,
  FileText,
  Link,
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
}
export function BioIcon({ name, size = '1.15em' }) {
  const Icon = Object.hasOwn(icons, name) ? icons[name] : Link
  return <Icon aria-hidden size={size} />
}
const str = (v) => (typeof v === 'string' ? v : '')
const asset = (v) => (/^\/(?:gallery|api\/assets)\/[\w.-]+$/.test(str(v)) ? v : undefined)
const coverPhoto = (block) => block?.type === 'profile' && block.withCover && asset(block.cover)
const centeredBlocks = new Set(['link', 'file', 'video'])
const leadingBlocks = new Set(['post', 'rss', 'experience'])

// A block keeps its own alignment. Older pages still fall back to the page
// setting, and buttons, posts, and roles keep the alignment they already had.
export function blockAlign(block, pageAlign) {
  if (block?.align === 'left' || block?.align === 'center' || block?.align === 'right') return block.align
  if (centeredBlocks.has(block?.type)) return 'center'
  if (leadingBlocks.has(block?.type)) return 'left'
  return pageAlign === 'left' || pageAlign === 'right' ? pageAlign : 'center'
}

function ButtonArrow({ block }) {
  if (block.showArrow === false) return <span />
  const fallback = block.type === 'file' ? 'Download' : 'ArrowUpRight'
  return <BioIcon name={Object.hasOwn(arrows, str(block.arrow)) ? block.arrow : fallback} size="1.2em" />
}
function href(v) {
  if (asset(v)) return v
  const url = str(v).trim()
  if (!url) return
  if (/^(mailto:|tel:)/i.test(url)) return url
  try {
    const parsed = new URL(/^[a-z][\w+.-]*:/i.test(url) ? url : `https://${url}`)
    if (['http:', 'https:'].includes(parsed.protocol)) return parsed.href
  } catch {
    return
  }
}
function Anchor({ url, children, ...props }) {
  const dest = href(url)
  return dest ? (
    <a href={dest} target="_blank" rel="noopener noreferrer" {...props}>
      {children}
    </a>
  ) : (
    <div {...props}>{children}</div>
  )
}
function Feed({ url, title, staticView }) {
  const [posts, set] = useState([])
  useEffect(() => {
    set([])
    if (!url || staticView || !url.startsWith('https://')) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const result = await fetch(url, {
          signal: controller.signal,
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
        })
        if (!result.ok) return
        const xml = new DOMParser().parseFromString(await result.text(), 'text/xml')
        set(
          [...xml.querySelectorAll('item,entry')].slice(0, 5).map((item) => {
            const link = item.querySelector('link')
            return {
              title: item.querySelector('title')?.textContent,
              url: link?.getAttribute('href') || link?.textContent,
            }
          }),
        )
      } catch {
        /* Feeds that don't allow cross-origin reads keep their direct link. */
      }
    }, 450)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [url, staticView])
  return (
    <section className="bio-feed">
      <Anchor url={url}>
        <Rss size="1em" /> {title || 'RSS feed'}
      </Anchor>
      {posts.map((post, i) => (
        <Anchor key={i} url={post.url}>
          {post.title}
        </Anchor>
      ))}
    </section>
  )
}
function Block({ block: b, editing, staticView }) {
  const title = str(b.title),
    description = str(b.description),
    image = asset(b.image),
    url = str(b.url)
  const items = Array.isArray(b.items) ? b.items.filter(Boolean) : []
  switch (b.type) {
    case 'profile':
      return (
        <section className="bio-profile">
          {coverPhoto(b) && <PhotoFrame cover src={asset(b.cover)} crop={b.coverCrop} />}
          {image && b.shape !== 'none' && (
            <PhotoFrame src={image} crop={b.imageCrop} shape={b.shape} radius={b.avatarRadius} />
          )}
          {title && <h1>{title}</h1>} {description && <p>{description}</p>}
        </section>
      )
    case 'socials':
      return (
        <div className="bio-social">
          {items.map((item, i) => (
            <Anchor key={i} data-block={`${str(b.id)}:${i}`} aria-label={str(item.icon)} url={item.url}>
              <BioIcon name={str(item.icon)} size="1.36em" />
            </Anchor>
          ))}
        </div>
      )
    case 'link':
    case 'file':
      return (
        <Anchor className="bio-link" url={url} download={b.type === 'file' || undefined}>
          {image ? (
            <img alt="" src={image} />
          ) : b.type === 'file' ? (
            <FileText size="1.2em" />
          ) : b.icon ? (
            <BioIcon name={str(b.icon)} />
          ) : (
            <span />
          )}
          <span>{title || url || 'Link'}</span>
          <ButtonArrow block={b} />
        </Anchor>
      )
    case 'image':
      return image ? (
        <Anchor url={url}>
          <img className="bio-image" src={image} alt={title} />
        </Anchor>
      ) : (
        editing && (
          <div className="bio-placeholder">
            <Image /> Choose an image
          </div>
        )
      )
    case 'gallery':
      return items.length ? (
        <div
          className="bio-gallery"
          data-layout={b.layout === 'masonry' ? 'masonry' : 'grid'}
          style={{
            '--columns': Math.min(4, Math.max(1, +b.columns || 3)),
            '--ratio': Object.hasOwn(galleryRatios, str(b.ratio)) ? b.ratio : '1 / 1',
            '--gallery-radius': b.galleryRadius == null ? undefined : `${b.galleryRadius / 16}em`,
          }}
        >
          {items.map((item, i) =>
            asset(item.image) ? (
              <Anchor key={i} data-block={`${str(b.id)}:${i}`} url={item.url || item.image}>
                <img src={asset(item.image)} alt={str(item.title) || `Photo ${i + 1}`} />
              </Anchor>
            ) : null,
          )}
        </div>
      ) : (
        editing && (
          <div className="bio-placeholder">
            <Image /> Add photos
          </div>
        )
      )
    case 'divider': {
      const thickness = Math.min(12, Math.max(1, +b.thickness || 1))
      const lineStyle = b.lineStyle === 'dashed' || b.lineStyle === 'dotted' ? b.lineStyle : 'solid'
      const lineColor = /^#[\da-f]{6}$/i.test(str(b.lineColor)) ? b.lineColor : 'currentColor'
      const opacity = Math.min(100, Math.max(8, +b.lineOpacity || 25)) / 100
      const width = { medium: '68%', short: '38%' }[b.lineWidth] || '100%'
      return (
        <hr
          style={{
            borderTopWidth: thickness,
            borderTopStyle: lineStyle,
            borderTopColor: lineColor,
            opacity,
            width,
          }}
        />
      )
    }
    case 'spacer':
      return <div style={{ height: `${+b.height / 16}em` }} />
    case 'experience':
      return (
        <article className="bio-job">
          <div className="bio-job-line">
            <h2>{title}</h2>
            {str(b.date) && <small>{str(b.date)}</small>}
          </div>
          {description && <p>{description}</p>}
        </article>
      )
    case 'text':
      return (
        <section>
          {title && <h2>{title}</h2>} <p>{description}</p>
        </section>
      )
    case 'post':
      return (
        <Anchor className="bio-post" url={url}>
          {image && <img src={image} alt="" />}
          <section>
            <h2>{title}</h2> <p>{description}</p>
          </section>
          <ArrowUpRight />
        </Anchor>
      )
    case 'rss':
      return <Feed title={title} url={url} staticView={staticView} />
    case 'video': {
      const key = url.match(/(?:youtu\.be\/|[?&]v=|\/(?:shorts|embed)\/)([\w-]{11})/)?.[1]
      return key && !staticView ? (
        <iframe
          title={title || 'YouTube video'}
          loading="lazy"
          src={`https://www.youtube-nocookie.com/embed/${key}`}
          allowFullScreen
        />
      ) : (
        <Anchor className="bio-link" url={url}>
          <Play />
          {title || 'Video'}
          <ArrowUpRight />
        </Anchor>
      )
    }
    default:
      return null
  }
}

export function Bio({ content, wrapBlock, staticView = false }) {
  const s = { ...defaults, ...content.style }
  const pageAlign = s.align === 'left' || s.align === 'right' ? s.align : 'center'
  const background = asset(s.image)
  const font = ['Inter', 'Georgia', 'DM Sans', 'Space Grotesk', 'Courier New'].includes(s.font)
    ? s.font
    : 'Inter'
  return (
    <div
      className="bio"
      data-align={pageAlign}
      style={{
        backgroundColor: str(s.bg),
        '--bio-bg': str(s.bg),
        color: str(s.text),
        backgroundImage: background ? `url("${background}")` : undefined,
        '--bio-btn': str(s.button),
        '--bio-label': str(s.buttonText),
        '--bio-gap': `${s.gap / 16}em`,
        '--bio-radius': `${s.radius / 16}em`,
        '--bio-top': `${s.top / 16}em`,
        '--bio-size': `${+s.size}px`,
        '--bio-font':
          font === 'Georgia'
            ? 'Georgia,"Lora Variable",serif'
            : font === 'Courier New'
              ? '"Courier New",monospace'
              : `"${font} Variable",sans-serif`,
      }}
    >
      {background && <div className="bio-shade" style={{ opacity: +s.shade / 100 }} />}
      <div className="bio-body" data-cover={!!coverPhoto(content.blocks.find((b) => b && !b.hidden))}>
        {content.blocks.map((b, i) => {
          if (!b || (b.hidden && !wrapBlock)) return null
          const align = blockAlign(b, pageAlign)
          const node = (
            <div
              key={str(b.id) || i}
              data-block={str(b.id)}
              data-align={align}
              className="bio-unit"
              style={{
                '--unit-align': align,
                '--unit-pack': align === 'left' ? 'flex-start' : align === 'right' ? 'flex-end' : 'center',
              }}
            >
              <Block block={b} editing={!!wrapBlock} staticView={staticView} />
            </div>
          )
          return wrapBlock ? wrapBlock(b, node, i) : node
        })}
      </div>
    </div>
  )
}

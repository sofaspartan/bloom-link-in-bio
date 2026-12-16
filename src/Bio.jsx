import { useEffect, useState } from 'react'
import { ArrowUpRight, FileText, Image, Phone, Play, Rss, Share2 } from 'lucide-react'
import { defaults } from './samples'
import { buttonHref, contactItems, itemDisplay, itemHref, itemKind, itemValue } from './contact'
import { PhotoFrame } from './PhotoFrame'
import { arrows, iconMap } from './icons'
import '@fontsource-variable/lora'
import './bio.css'

export { arrows }
export const galleryRatios = {
  '1 / 1': 'Square · 1:1',
  '4 / 5': 'Portrait · 4:5',
  '2 / 3': 'Tall · 2:3',
  '4 / 3': 'Landscape · 4:3',
  '3 / 2': 'Classic · 3:2',
  '16 / 9': 'Wide · 16:9',
}
export function BioIcon({ name, size = '1.15em' }) {
  const Icon = Object.hasOwn(iconMap, name) ? iconMap[name] : iconMap.Link
  return <Icon aria-hidden size={size} />
}
const str = (v) => (typeof v === 'string' ? v : '')
const asset = (v) => {
  const value = str(v).trim()
  if (/^\/(?:gallery|api\/assets)\/[\w.-]+$/.test(value)) return value
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href
  } catch {
    return undefined
  }
}
const coverPhoto = (block) => block?.type === 'profile' && block.withCover && asset(block.cover)

function ButtonArrow({ block, arrow, showArrow }) {
  const own = showArrow != null || arrow
  if (own ? showArrow === false : block.showArrow === false) return <span />
  const name = own ? arrow : block.arrow
  const fallback = block.type === 'file' ? 'Download' : 'ArrowUpRight'
  return <BioIcon name={Object.hasOwn(arrows, str(name)) ? name : fallback} size="1.2em" />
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
function Block({ block: b, editing, staticView, reserveProfile = false }) {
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
          {!image && editing && (b.shape !== 'none' || reserveProfile) && (
            <div
              className="photo-frame photo-avatar photo-empty"
              role="img"
              aria-label="Profile photo"
              style={b.shape === 'square' ? { borderRadius: `${b.avatarRadius ?? 16}%` } : undefined}
            >
              <Image aria-hidden />
            </div>
          )}
          {title && <h1>{title}</h1>} {description && <p>{description}</p>}
        </section>
      )
    case 'contact': {
      const rows = contactItems(b)
        .map((item, index) => {
          const value = itemValue(item)
          const display = itemDisplay(item, value)
          const href = itemHref(item, value)
          const kind = itemKind(item)
          const visible = editing || (kind === 'other' ? !!display : !!href)
          return visible ? { item, index, display, href, kind } : null
        })
        .filter(Boolean)
      if (!rows.length) {
        return editing ? (
          <div className="bio-placeholder">
            <Phone /> Add contact details
          </div>
        ) : null
      }
      const buttons = b.layout === 'buttons'
      return (
        <section className="bio-contact" data-layout={buttons ? 'buttons' : 'list'}>
          {b.showTitle !== false && title && <h2>{title}</h2>}
          {rows.map(({ item, index, display, href, kind }) => {
            const label = str(item.label) || 'Contact'
            const icon = str(item.icon) || 'Mail'
            const key = str(item.id) || index
            const buttonText =
              kind === 'email' || kind === 'phone'
                ? display || label
                : href
                  ? label || display || 'Contact'
                  : display || label
            return buttons ? (
              <Anchor
                key={key}
                className="bio-link"
                data-block={`${str(b.id)}:${key}`}
                aria-label={`${label}: ${display || label}`}
                url={href}
              >
                <BioIcon name={icon} />
                <span>{buttonText}</span>
                <ButtonArrow block={b} arrow={item.arrow} showArrow={item.showArrow} />
              </Anchor>
            ) : (
              <Anchor
                key={key}
                className="bio-contact-row"
                data-block={`${str(b.id)}:${key}`}
                aria-label={`${label}: ${display || label}`}
                url={href}
              >
                <BioIcon name={icon} size="1.15em" />
                <span>
                  <small>{label}</small>
                  {display || (editing ? 'Add details' : '')}
                </span>
              </Anchor>
            )
          })}
        </section>
      )
    }
    case 'socials':
      if (!items.length) {
        return editing ? (
          <div className="bio-placeholder">
            <Share2 /> Add social links
          </div>
        ) : null
      }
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
    case 'file': {
      const action = b.type === 'link' ? str(b.action) || 'url' : 'url'
      const dest = b.type === 'file' ? url : buttonHref(action, url)
      const label =
        title ||
        (action === 'email' || action === 'phone' ? itemDisplay({ kind: action }, url) : '') ||
        url ||
        'Link'
      return (
        <Anchor className="bio-link" url={dest} download={b.type === 'file' || undefined}>
          {image ? (
            <img alt="" src={image} />
          ) : b.type === 'file' ? (
            <FileText size="1.2em" />
          ) : b.icon ? (
            <BioIcon name={str(b.icon)} />
          ) : (
            <span />
          )}
          <span>{label}</span>
          <ButtonArrow block={b} />
        </Anchor>
      )
    }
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

export function blockAlign(block, pageAlign) {
  if (block?.align === 'left' || block?.align === 'center' || block?.align === 'right') return block.align
  return pageAlign === 'left' || pageAlign === 'right' ? pageAlign : 'center'
}

export function Bio({ content, wrapBlock, staticView = false, reserveProfile = false }) {
  const s = { ...defaults, ...content.style }
  const align = s.align === 'left' || s.align === 'right' ? s.align : 'center'
  const background = asset(s.image)
  const font = ['Inter', 'Georgia', 'DM Sans', 'Space Grotesk', 'Courier New'].includes(s.font)
    ? s.font
    : 'Inter'
  return (
    <div
      className="bio"
      data-align={align}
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
          const unitAlign = blockAlign(b, align)
          const node = (
            <div
              key={str(b.id) || i}
              data-block={str(b.id)}
              data-align={unitAlign}
              className="bio-unit"
              style={{
                '--unit-align': unitAlign,
                '--unit-pack': unitAlign === 'left' ? 'flex-start' : unitAlign === 'right' ? 'flex-end' : 'center',
              }}
            >
              <Block block={b} editing={!!wrapBlock} staticView={staticView} reserveProfile={reserveProfile} />
            </div>
          )
          return wrapBlock ? wrapBlock(b, node, i) : node
        })}
      </div>
    </div>
  )
}

import { useEffect, useState } from 'react'
import { ArrowUpRight, FileText, Image, Phone, Play, Rss, Share2 } from 'lucide-react'
import { defaults } from './samples'
import { contactHref, normalizeEmail, normalizePhone } from './sheet'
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
function youtubeId(url) {
  return str(url).match(/(?:youtu\.be\/|[?&]v=|\/(?:shorts|embed)\/)([\w-]{11})/)?.[1]
}
function spotifyEmbed(url) {
  const match = str(url).match(/open\.spotify\.com\/(?:embed\/)?(track|album|playlist|episode|show|artist)\/([\w]+)/)
  return match ? `https://open.spotify.com/embed/${match[1]}/${match[2]}` : undefined
}
function soundcloudEmbed(url) {
  const value = str(url).trim()
  if (/w\.soundcloud\.com\/player\/?\?/.test(value)) return value
  if (!/soundcloud\.com\/[^/?#\s]+\/[^/?#\s]+/.test(value)) return
  return `https://w.soundcloud.com/player/?url=${encodeURIComponent(value)}&color=%236941e9&auto_play=false&hide_related=true&show_comments=false&show_user=true&show_reposts=false&show_teaser=false`
}
function songService(url) {
  if (/soundcloud\.com/i.test(url)) return 'SoundCloud'
  if (/music\.apple\.com/i.test(url)) return 'Apple'
  if (/spotify\.com/i.test(url) || !str(url).trim()) return 'Spotify'
  return 'Music'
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
function Feed({ url, title, layout, count, staticView, editing }) {
  const dest = href(url)
  const [posts, setPosts] = useState([])
  const [status, setStatus] = useState('idle')
  const mode = ['cards', 'buttons'].includes(layout) ? layout : 'rows'
  const shown = posts.slice(0, Math.min(8, Math.max(1, +count || 5)))
  useEffect(() => {
    setPosts([])
    if (!dest || staticView || !dest.startsWith('https://')) {
      setStatus('idle')
      return
    }
    const controller = new AbortController()
    setStatus('loading')
    const timer = setTimeout(async () => {
      let attempt = 0
      while (attempt < 2 && !controller.signal.aborted) {
        try {
          const result = await fetch(`/api/feed?url=${encodeURIComponent(dest)}`, { signal: controller.signal })
          if (!result.ok) throw new Error()
          const data = await result.json()
          const next = Array.isArray(data.posts) ? data.posts : []
          if (!controller.signal.aborted) {
            setPosts(next)
            setStatus(next.length ? 'ready' : 'error')
          }
          return
        } catch {
          attempt += 1
          if (controller.signal.aborted || attempt > 1) {
            if (!controller.signal.aborted) setStatus('error')
            return
          }
        }
      }
    }, 350)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [dest, staticView])
  return (
    <section className="bio-feed" data-layout={mode}>
      <header>
        <Rss size="1em" /> {title || 'RSS feed'}
      </header>
      {mode === 'buttons'
        ? shown.map((post, index) => (
            <Anchor className="bio-link" key={post.url || index} url={post.url}>
              <Rss size="1.15em" />
              <span>{post.title}</span>
              <ArrowUpRight />
            </Anchor>
          ))
        : mode === 'cards'
          ? shown.map((post, index) => (
              <article className="bio-feed-card" key={post.url || index}>
                <div>
                  {post.date && <small>{post.date}</small>}
                  <strong>{post.title}</strong>
                  {post.excerpt && <p>{post.excerpt}</p>}
                </div>
                <Anchor className="bio-feed-go" url={post.url}>
                  Read <ArrowUpRight />
                </Anchor>
              </article>
            ))
          : shown.map((post, index) => (
              <Anchor key={post.url || index} url={post.url}>
                <span>{post.title}</span>
                {post.date && <small>{post.date}</small>}
              </Anchor>
            ))}
      {editing && status === 'loading' && <p className="bio-feed-note">Loading posts…</p>}
      {editing && status === 'error' && <p className="bio-feed-note">This feed could not be read.</p>}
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
      const rows = [
        ['email', 'Email', 'Mail', str(b.email)],
        ['work', 'Work', 'Phone', str(b.work)],
        ['mobile', 'Mobile', 'Smartphone', str(b.mobile)],
      ]
        .map(([key, label, icon, value]) => {
          const clean = key === 'email' ? normalizeEmail(value) : normalizePhone(value)
          return clean ? [key, label, icon, clean] : null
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
          {title && <h2>{title}</h2>}
          {rows.map(([key, label, icon, value]) =>
            buttons ? (
              <Anchor
                key={key}
                className="bio-link"
                data-block={`${str(b.id)}:${key}`}
                aria-label={`${label}: ${value}`}
                url={contactHref(key, value)}
              >
                <BioIcon name={icon} />
                <span>{value}</span>
                <ButtonArrow block={b} />
              </Anchor>
            ) : (
              <Anchor
                key={key}
                className="bio-contact-row"
                data-block={`${str(b.id)}:${key}`}
                aria-label={`${label}: ${value}`}
                url={contactHref(key, value)}
              >
                <BioIcon name={icon} size="1.15em" />
                <span>
                  <small>{label}</small>
                  {value}
                </span>
              </Anchor>
            ),
          )}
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
    case 'post': {
      const layout = ['card', 'polaroid', 'bleed'].includes(b.layout) ? b.layout : 'simple'
      const shaped = layout === 'card' || layout === 'bleed'
      const radius = !shaped
        ? undefined
        : b.shape === 'square'
          ? '0px'
          : `${Math.min(40, Math.max(0, +(b.radius ?? 16))) / 16}em`
      return (
        <Anchor
          className="bio-post"
          data-layout={layout}
          url={url}
          style={shaped ? { '--post-radius': radius } : undefined}
        >
          {image && <img src={image} alt="" />}
          <section>
            <h2>{title}</h2>
            {description && <p>{description}</p>}
          </section>
          <ArrowUpRight />
        </Anchor>
      )
    }
    case 'rss':
      return (
        <Feed
          title={title}
          url={url}
          layout={b.layout}
          count={b.count}
          staticView={staticView}
          editing={editing}
        />
      )
    case 'video': {
      const key = youtubeId(url)
      const style = b.style || 'embed'
      const poster = asset(b.image) || (key ? `https://i.ytimg.com/vi/${key}/hqdefault.jpg` : '')
      if (style === 'thumbnail') {
        return (
          <Anchor className="bio-thumb" url={url}>
            <span>
              {poster ? <img src={poster} alt="" /> : null}
              <Play />
            </span>
            {title && <strong>{title}</strong>}
          </Anchor>
        )
      }
      return style === 'button' || !key || staticView ? (
        <Anchor className="bio-link" url={url}>
          <Play />
          {title || 'Video'}
          <ArrowUpRight />
        </Anchor>
      ) : (
        <iframe
          title={title || 'YouTube video'}
          loading="lazy"
          src={`https://www.youtube-nocookie.com/embed/${key}`}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      )
    }
    case 'instagram': {
      const photos = items.filter((item) => asset(item.image))
      if (!photos.length) {
        return editing ? (
          <div className="bio-placeholder">
            <BioIcon name="Instagram" /> Add posts
          </div>
        ) : null
      }
      return (
        <section className="bio-ig">
          {title && (
            <header>
              <BioIcon name="Instagram" />
              <span>{title}</span>
            </header>
          )}
          <div className="bio-ig-grid" style={{ '--columns': Math.min(4, Math.max(2, +b.columns || 3)) }}>
            {photos.map((item, index) => (
              <Anchor key={index} url={item.url || item.image}>
                <img src={asset(item.image)} alt={str(item.title)} />
              </Anchor>
            ))}
          </div>
        </section>
      )
    }
    case 'tiktok': {
      const shots = items.filter((item) => asset(item.image)).slice(0, 3)
      return (
        <section className="bio-tiktok">
          <header>
            <BioIcon name="TikTok" />
            <span>{title || 'TikTok'}</span>
          </header>
          {shots.length ? (
            <div className="bio-tiktok-stage" data-count={shots.length}>
              {shots.map((item, index) => (
                <Anchor key={index} url={item.url || url}>
                  <img src={asset(item.image)} alt="" />
                </Anchor>
              ))}
            </div>
          ) : (
            editing && (
              <div className="bio-placeholder">
                <BioIcon name="TikTok" /> Add clips
              </div>
            )
          )}
          <footer>
            {shots[0] ? (
              <img className="bio-tiktok-avatar" src={asset(shots[0].image)} alt="" />
            ) : (
              <span className="bio-tiktok-avatar">
                <BioIcon name="TikTok" />
              </span>
            )}
            <div>
              {str(b.handle) && <strong>{str(b.handle)}</strong>}
              {str(b.detail) && <small>{str(b.detail)}</small>}
            </div>
            <Anchor className="bio-tiktok-follow" url={url}>
              Follow
            </Anchor>
          </footer>
        </section>
      )
    }
    case 'song': {
      const service = songService(url)
      const embed = service === 'SoundCloud' ? soundcloudEmbed(url) : service === 'Spotify' ? spotifyEmbed(url) : undefined
      if (b.style === 'player' && embed && !staticView) {
        return (
          <iframe
            className="bio-embed"
            data-kind={service === 'Spotify' ? 'spotify' : 'soundcloud'}
            title={title || service}
            loading="lazy"
            src={embed}
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          />
        )
      }
      return (
        <Anchor className="bio-song" url={url}>
          {image ? <img src={image} alt="" /> : (
            <span className="bio-song-art">
              <BioIcon name={service} size="2.2em" />
            </span>
          )}
          <strong>{title || 'Song'}</strong>
          {str(b.artist) && <em>{str(b.artist)}</em>}
          <footer>
            <BioIcon name={service} />
            <span>{service === 'Music' ? 'Listen' : service}</span>
            <ArrowUpRight />
          </footer>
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

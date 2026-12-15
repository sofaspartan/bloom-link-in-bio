import { useRef, useState } from 'react'
import { Check, Copy, ExternalLink, Link2, PencilLine, Share2 } from 'lucide-react'
import { publicURL } from './api'

export default function PageLinks({ page, onEdit }) {
  const [permanent, setPermanent] = useState(false)
  const [feedback, setFeedback] = useState('')
  const input = useRef(null)
  const url = permanent ? `${location.origin}/l/${page.id}` : publicURL(page)
  const title = page.publishedTitle ?? page.title

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url)
      setFeedback('Copied')
    } catch {
      input.current?.select()
      setFeedback('Select and copy the link above.')
    }
  }

  async function share() {
    try {
      await navigator.share({ title, url })
    } catch (error) {
      if (error.name !== 'AbortError') setFeedback('Sharing is unavailable. Try copying the link.')
    }
  }

  return (
    <div className="page-links">
      {page.live && (
        <div className="segmented" role="group" aria-label="Link type">
          {['Page address', 'Permanent link'].map((label, i) => (
            <button
              key={label}
              aria-pressed={permanent === Boolean(i)}
              onClick={() => {
                setPermanent(Boolean(i))
                setFeedback('')
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <div className="link-field">
        <Link2 size={17} />
        <input
          aria-label={permanent ? 'Permanent link' : 'Public link'}
          ref={input}
          readOnly
          value={url}
          onFocus={(e) => e.target.select()}
        />
        {!permanent && onEdit && (
          <button className="icon-btn" title="Edit URL" aria-label="Edit URL" onClick={onEdit}>
            <PencilLine size={17} />
          </button>
        )}
        {page.live && (
          <a
            className="icon-btn"
            aria-label="Open published page"
            title="Open published page"
            href={url}
            target="_blank"
            rel="noreferrer"
          >
            <ExternalLink size={17} />
          </a>
        )}
      </div>
      {page.live && (
        <>
          <p className="sub">
            {permanent
              ? 'This link keeps working if you change your page address. Use it in profiles and printed materials.'
              : 'This link uses your current page address. Changing the address breaks old links.'}
          </p>
          <div className="link-actions">
            <button className="btn primary" onClick={copyLink}>
              {feedback === 'Copied' ? (
                <>
                  <Check size={16} />
                  Copied
                </>
              ) : (
                <>
                  <Copy size={16} />
                  Copy link
                </>
              )}
            </button>
            {navigator.share && (
              <button className="btn" onClick={share}>
                <Share2 size={16} />
                Share
              </button>
            )}
          </div>
          <span role="status" className={!feedback || feedback === 'Copied' ? 'sr-only' : 'sub'}>
            {feedback}
          </span>
        </>
      )}
    </div>
  )
}

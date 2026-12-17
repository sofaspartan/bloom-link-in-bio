import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X, Check, ChevronDown, Search } from 'lucide-react'

export function Modal({ title, onClose, width = 460, children }) {
  const ref = useRef(null)
  const id = useId()
  useEffect(() => {
    const el = ref.current
    el.showModal()
    el.querySelector('[data-focus]')?.focus()
    return () => el.close()
  }, [])
  return createPortal(
    <dialog
      aria-labelledby={id}
      ref={ref}
      style={{ width }}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
      className="modal"
    >
      <div className="modal-inner">
        <div className="modal-title">
          <h2 id={id}>{title}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>,
    document.body,
  )
}

export function Menu({ label, trigger, options, buttonClass = 'icon-btn', align = 'right', className = '' }) {
  const [open, set] = useState(false)
  const box = useRef(),
    button = useRef(),
    panel = useRef()
  useEffect(() => {
    if (!open) return
    const rect = panel.current.getBoundingClientRect()
    if (rect.bottom > innerHeight - 10 && rect.top > rect.height + 60)
      panel.current.style.cssText = 'top:auto;bottom:calc(100% + 7px)'
    function outside(e) {
      if (!box.current.contains(e.target)) set(false)
    }
    function escape(e) {
      if (e.key === 'Escape') {
        set(false)
        button.current.focus()
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])
  return (
    <div ref={box} className={`menu ${className}`}>
      <button
        ref={button}
        aria-label={label}
        title={label}
        type="button"
        aria-expanded={open}
        className={buttonClass}
        onClick={() => set(!open)}
      >
        {trigger}
      </button>
      {open && (
        <div className={`menu-panel ${align}`} ref={panel}>
          {options.filter(Boolean).map(([text, Icon, fn, cls, active, detail]) => (
            <button
              key={text}
              type="button"
              className={cls || ''}
              onClick={() => {
                set(false)
                button.current.focus()
                fn()
              }}
            >
              {Icon && <Icon size={17} />}
              {detail ? (
                <span className="menu-choice">
                  <span>{text}</span>
                  <small>{detail}</small>
                </span>
              ) : (
                text
              )}
              {active && <Check size={16} className="check" />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
export function SearchBox({ value, onChange, placeholder }) {
  return (
    <div className="search-box">
      <Search size={18} />
      <input
        type="search"
        aria-label={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
      />
    </div>
  )
}
export function Dropdown({ label, icon: Icon, options, value, onChange, align }) {
  return (
    <Menu
      label={label + ': ' + value}
      align={align}
      buttonClass="btn dropdown"
      trigger={
        <>
          {Icon && <Icon size={17} />}
          <span>{value}</span>
          <ChevronDown size={15} />
        </>
      }
      options={options.map((v) => [v, null, () => onChange(v), null, v === value])}
    />
  )
}
export function Field({ label, ...props }) {
  return (
    <label className="form-row">
      {label}
      <input required className="field" {...props} />
    </label>
  )
}
export function Alert({ error }) {
  return error ? (
    <p role="alert" className="alert">
      {error}
    </p>
  ) : null
}
export function Empty({ icon: Icon, title, description, children }) {
  return (
    <div className="empty">
      <div>
        <Icon size={26} />
      </div>
      <h2>{title}</h2>
      <p>{description}</p>
      {children}
    </div>
  )
}
export function Logo() {
  return (
    <span className="brand">
      <img width="34" height="34" src="/bloom.svg" alt="" />
      Bloom
    </span>
  )
}

import { useRef, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { Modal } from './ui'
import { defaultCrop, PhotoFrame } from './PhotoFrame'

const limits = [
  ['zoom', 'Zoom', 100, 400],
  ['x', 'Horizontal position', 0, 100],
  ['y', 'Vertical position', 0, 100],
]

export default function CropDialog({ value, onApply, onClose, ...frame }) {
  const [crop, setCrop] = useState({ ...defaultCrop, ...value })
  const drag = useRef(null)

  function begin(e) {
    if (!e.isPrimary || e.button !== 0) return
    const el = e.currentTarget
    const img = el.querySelector('img')
    if (!img.naturalWidth || !img.naturalHeight) return
    const { width, height } = el.getBoundingClientRect()
    const scale = (Math.max(width / img.naturalWidth, height / img.naturalHeight) * crop.zoom) / 100
    drag.current = {
      pointer: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      overflowX: img.naturalWidth * scale - width,
      overflowY: img.naturalHeight * scale - height,
      crop,
    }
    el.setPointerCapture(e.pointerId)
  }

  function move(e) {
    const start = drag.current
    if (start?.pointer !== e.pointerId) return
    const pan = (position, delta, overflow) =>
      overflow < 1 ? position : Math.min(100, Math.max(0, Math.round(position - (delta * 100) / overflow)))
    setCrop({
      ...start.crop,
      x: pan(start.crop.x, e.clientX - start.startX, start.overflowX),
      y: pan(start.crop.y, e.clientY - start.startY, start.overflowY),
    })
  }

  return (
    <Modal title={frame.cover ? 'Crop cover photo' : 'Crop profile photo'} onClose={onClose}>
      <div className="ds-crop">
        <div className="ds-crop-stage">
          <PhotoFrame
            {...frame}
            crop={crop}
            onPointerDown={begin}
            onPointerMove={move}
            onLostPointerCapture={() => {
              drag.current = null
            }}
          />
        </div>
        <p className="sub">Drag the photo or use the sliders. Zoom in to move past a fitted edge.</p>
        {limits.map(([key, label, min, max]) => (
          <label key={key} className="ds-range">
            <span>{label}</span>
            <output>{crop[key]}%</output>
            <input
              type="range"
              aria-label={label}
              min={min}
              max={max}
              value={crop[key]}
              onChange={(e) => setCrop({ ...crop, [key]: e.target.valueAsNumber })}
            />
          </label>
        ))}
        <div className="actions">
          <button className="btn" onClick={() => setCrop(defaultCrop)}>
            <RotateCcw size={15} />
            Reset
          </button>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" onClick={() => onApply(crop)}>
            Apply crop
          </button>
        </div>
      </div>
    </Modal>
  )
}

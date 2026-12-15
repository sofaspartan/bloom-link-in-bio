export const defaultCrop = { x: 50, y: 50, zoom: 100 }

// Use the same anchor for fitting and magnification. At 0% or 100% the
// corresponding edge stays flush with the frame, regardless of image ratio.
export function PhotoFrame({ src, crop, cover = false, shape, radius = 16, ...props }) {
  const { x, y, zoom } = { ...defaultCrop, ...crop }
  const anchor = `${x}% ${y}%`
  return (
    <div
      className={`photo-frame ${cover ? 'photo-cover' : 'photo-avatar'}`}
      style={{ borderRadius: cover ? 0 : shape === 'square' ? `${radius}%` : '50%' }}
      {...props}
    >
      <img
        src={src}
        alt=""
        draggable={false}
        style={{ objectPosition: anchor, transformOrigin: anchor, transform: `scale(${zoom / 100})` }}
      />
    </div>
  )
}

import { useRef, useState } from 'react'
import { Copy, Download, Ellipsis, FileText, Images, Trash2, Upload } from 'lucide-react'
import { Modal, Empty, SearchBox, Alert } from './ui'
import { stock } from './samples'
import { api, copy } from './api'

const formats = 'image/png,image/webp,image/jpeg,image/gif,image/avif'
export default function Media({ media, picker, onAdd, onRemove, notify, onClose }) {
  const [query, search] = useState('')
  const [tab, setTab] = useState('uploads')
  const [uploading, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [selected, select] = useState(null)
  const [drag, setDrag] = useState(false)
  const file = useRef()
  const imagesOnly = picker?.accept === 'image'
  const list = (tab === 'uploads' ? media : stock).filter(
    (asset) =>
      (!imagesOnly || asset.type.startsWith('image/')) &&
      asset.name.toLowerCase().includes(query.trim().toLowerCase()),
  )
  function pick(asset) {
    if (picker) {
      picker.callback(asset)
      onClose()
    } else select(asset)
  }
  async function upload(files) {
    if (uploading || !files.length) return
    setBusy(true)
    setError('')
    search('')
    setTab('uploads')
    try {
      for (const f of files) {
        if (imagesOnly && !f.type.startsWith('image/')) throw Error('Select an image file.')
        if (f.size > 4 * 1024 * 1024) throw Error(`${f.name} is larger than 4 MB.`)
        const data = new FormData()
        data.append('file', f)
        const result = await api('/media', data)
        onAdd(result)
        if (picker && files.length === 1) pick(result)
      }
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  async function remove() {
    if (!window.confirm(`Delete ${selected.name}? Pages using this file will lose access to it.`)) return
    try {
      await api('/media/' + selected.id, { action: 'delete' })
      onRemove(selected.id)
      select(null)
      notify('File deleted')
    } catch (e) {
      setError(e.message)
      select(null)
    }
  }
  const button = (
    <button className="btn primary" disabled={uploading} onClick={() => file.current.click()}>
      <Upload size={17} />
      {uploading ? 'Uploading…' : 'Upload'}
    </button>
  )
  const body = (
    <div
      className={'media-body' + (drag ? ' dragging' : '')}
      onDragOver={(e) => {
        e.preventDefault()
        setDrag(true)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setDrag(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setDrag(false)
        upload([...e.dataTransfer.files])
      }}
    >
      {!picker && (
        <div className="headline">
          <h1>Media library</h1>
          {button}
        </div>
      )}
      <input
        hidden
        ref={file}
        type="file"
        multiple
        accept={formats + (imagesOnly ? '' : ',application/pdf,text/plain,audio/mpeg')}
        onChange={(e) => {
          upload([...e.target.files])
          e.target.value = ''
        }}
      />
      <div className="media-bar">
        <SearchBox value={query} onChange={search} placeholder="Search media..." />
        <div className="segmented">
          <button aria-pressed={tab === 'uploads'} onClick={() => setTab('uploads')}>
            My uploads
          </button>
          <button aria-pressed={tab === 'photos'} onClick={() => setTab('photos')}>
            Gallery
          </button>
        </div>
        {picker && button}
      </div>
      <Alert error={error} />
      {!list.length ? (
        <Empty
          icon={Images}
          title={query ? 'No files found' : 'Drop files here or upload'}
          description={
            query
              ? 'Try another search.'
              : `Up to 4 MB per file · JPG, PNG, WebP, GIF, AVIF${imagesOnly ? '' : ', PDF, TXT, MP3'}`
          }
        >
          {!query && (
            <button className="btn" onClick={() => setTab('photos')}>
              Browse gallery
            </button>
          )}
        </Empty>
      ) : (
        <div className="media-grid">
          {list.map((item) => (
            <button key={item.id} title={item.name} onClick={() => pick(item)}>
              {item.type.startsWith('image/') ? (
                <img src={item.url} loading="lazy" alt="" />
              ) : (
                <span>
                  <FileText size={32} />
                </span>
              )}
              <span>{item.name}</span>
            </button>
          ))}
        </div>
      )}
      {tab === 'uploads' && (
        <p className="sample-note">
          Anyone with a file’s link can open it. Only upload files intended for sharing.
        </p>
      )}
      {selected && (
        <Modal title={selected.name} onClose={() => select(null)} width={550}>
          {selected.type.startsWith('image/') ? (
            <img className="media-detail" src={selected.url} alt={selected.name} />
          ) : (
            <p className="sub">
              {selected.type} · {Math.ceil(selected.size / 1024)} KB
            </p>
          )}
          <div className="actions">
            {!selected.stock && (
              <button className="btn danger-text" onClick={remove}>
                <Trash2 size={17} />
                Delete
              </button>
            )}
            <button className="btn" onClick={() => copy(location.origin + selected.url, notify)}>
              <Copy size={17} />
              Copy link
            </button>
            <a className="btn primary" href={selected.url} download={selected.name}>
              <Download size={16} />
              Download
            </a>
          </div>
        </Modal>
      )}
    </div>
  )
  return picker ? (
    <Modal title={imagesOnly ? 'Choose an image' : 'Choose a file'} onClose={onClose} width={720}>
      {body}
    </Modal>
  ) : (
    <main className="shell gallery">{body}</main>
  )
}

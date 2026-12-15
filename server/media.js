import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { loadFile, remove, saveFile } from './store.js'
import { ApiError, check, commitAccount, lookup } from './workspace.js'

export const maxFile = 4 * 1024 ** 2

// Don't trust the browser-supplied extension or allow active HTML/SVG.
function validType(bytes, type) {
  const starts = (text, offset = 0) => bytes.toString('latin1', offset, offset + text.length) === text
  switch (type) {
    case 'image/png':
      return starts('\x89PNG\r\n\x1a\n')
    case 'image/jpeg':
      return starts('\xff\xd8\xff')
    case 'image/gif':
      return starts('GIF87a') || starts('GIF89a')
    case 'image/webp':
      return starts('RIFF') && starts('WEBP', 8)
    case 'image/avif':
      return starts('ftypavif', 4) || starts('ftypavis', 4)
    case 'application/pdf':
      return starts('%PDF-')
    case 'audio/mpeg':
      return starts('ID3') || (bytes[0] === 255 && (bytes[1] & 0xe0) === 0xe0)
    case 'text/plain':
      try {
        new TextDecoder('utf-8', { fatal: true }).decode(bytes)
        return !bytes.includes(0)
      } catch {
        return false
      }
    default:
      return false
  }
}

export async function upload(record, bytes, contentType) {
  let form
  try {
    form = await new Response(bytes, { headers: { 'Content-Type': contentType } }).formData()
  } catch {
    throw new ApiError(400, 'Invalid file upload.')
  }
  const file = form.get('file')
  check(
    file instanceof File && file.size > 0 && [...form.keys()].length === 1,
    400,
    'Choose one nonempty file.',
  )
  check(file.size <= maxFile, 413, 'Files must be 4 MB or smaller.')
  const next = structuredClone(record.data)
  check(next.media.length < 100, 409, 'You can have up to 100 files.')
  const type = file.type === 'audio/mp3' ? 'audio/mpeg' : file.type
  const payload = await file.arrayBuffer()
  check(validType(Buffer.from(payload), type), 415, 'Choose a valid image, PDF, text file, or MP3.')
  const id = randomUUID()
  const name =
    file.name
      .replace(/[\x00-\x1f\x7f/\\]/g, '')
      .slice(0, 200)
      .toWellFormed() || 'file'
  const asset = { id, name, url: `/api/assets/${id}`, type, size: file.size }
  next.media.unshift(asset)
  await saveFile(id, payload)
  try {
    await commitAccount(record, next)
  } catch (error) {
    if (error instanceof ApiError) await remove(`file-${id}`)
    throw error
  }
  return asset
}

export async function deleteAsset(record, id, body) {
  z.strictObject({ action: z.literal('delete') }).parse(body)
  const next = structuredClone(record.data)
  const index = next.media.findIndex((asset) => asset.id === id)
  check(index !== -1, 404, 'File not found.')
  next.media.splice(index, 1)
  await commitAccount(record, next)
  await remove(`file-${id}`)
  return {}
}

export async function assetResponse(id) {
  const owner = await lookup('asset', id)
  const asset = owner?.data.media.find((item) => item.id === id)
  check(asset, 404, 'File not found.')
  const bytes = await loadFile(id)
  check(bytes, 404, 'File not found.')
  const disposition = asset.type === 'application/pdf' ? 'attachment' : 'inline'
  return new Response(bytes, {
    headers: {
      'Content-Type': asset.type === 'text/plain' ? 'text/plain; charset=utf-8' : asset.type,
      'Content-Disposition': `${disposition}; filename*=UTF-8''${encodeURIComponent(asset.name)}`,
      'Content-Security-Policy': "sandbox; default-src 'none'",
    },
  })
}

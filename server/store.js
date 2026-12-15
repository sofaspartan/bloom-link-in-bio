import { createHash, randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { getStore } from '@netlify/blobs'

export const hash = (value) => createHash('sha256').update(value).digest('hex')
export const local = () => process.env.LOCAL_DEV === '1'
const blobs = () => getStore({ name: 'bloom', consistency: 'strong' })

// Dev only: synchronous compare-and-replace is atomic within the Vite process.
const path = (key) => `.data/${hash(key)}`
function diskRead(key) {
  try {
    return readFileSync(path(key))
  } catch (err) {
    if (err.code === 'ENOENT') return null
    throw err
  }
}

function diskWrite(key, value) {
  mkdirSync('.data', { mode: 0o700, recursive: true })
  const tmp = path(randomUUID())
  writeFileSync(tmp, value, { mode: 0o600 })
  renameSync(tmp, path(key))
}

export async function read(key) {
  if (!local()) return blobs().getWithMetadata(key, { type: 'json' })
  const bytes = diskRead(key)
  return bytes && { data: JSON.parse(bytes), etag: hash(bytes) }
}

// Every JSON mutation is conditional. Missing ETag means create, never overwrite.
export async function write(key, value, etag, metadata) {
  if (!local()) {
    const condition = etag ? { onlyIfMatch: etag } : { onlyIfNew: true }
    return (await blobs().setJSON(key, value, { ...condition, metadata })).modified
  }
  const bytes = diskRead(key)
  if (bytes ? hash(bytes) !== etag : Boolean(etag)) return false
  diskWrite(key, JSON.stringify(value))
  return true
}

export async function totals(id) {
  const key = `stats-${id}`
  if (local()) return (await read(key))?.data.totals
  return (await blobs().getMetadata(key))?.metadata
}

export async function saveFile(id, bytes) {
  if (local()) return diskWrite(`file-${id}`, new Uint8Array(bytes))
  await blobs().set(`file-${id}`, bytes)
}

export async function loadFile(id) {
  if (local()) return diskRead(`file-${id}`)
  return blobs().get(`file-${id}`, { type: 'arrayBuffer' })
}

export async function remove(key) {
  if (local()) return rmSync(path(key), { force: true })
  await blobs().delete(key)
}

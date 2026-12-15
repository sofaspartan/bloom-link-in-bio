export async function api(path, body) {
  const form = body instanceof FormData
  const result = await fetch(
    '/api' + path,
    body === undefined
      ? { cache: 'no-store' }
      : {
          method: 'POST',
          headers: form ? {} : { 'Content-Type': 'application/json' },
          body: form ? body : JSON.stringify(body),
        },
  )
  const data = await result.json().catch(() => null)
  if (!result.ok || !data) throw new Error(data?.error || 'Unable to reach Bloom. Please try again.')
  return data
}

export const publicURL = (page) => `${location.origin}/p/${page.slug}`
export function go(path) {
  if (path !== location.pathname) history.pushState(null, '', path)
  window.dispatchEvent(new PopStateEvent('popstate'))
  window.scrollTo(0, 0)
}
export async function copy(text, notify) {
  try {
    await navigator.clipboard.writeText(text)
    notify('Copied to clipboard')
  } catch {
    window.prompt('Copy this value', text)
  }
}

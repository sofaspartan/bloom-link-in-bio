import { handle } from '../../server/api.js'

export const config = { path: '/api/*' }

export default function api(request, context) {
  return handle(request, context.ip)
}

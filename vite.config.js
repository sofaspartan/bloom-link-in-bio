import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { Readable } from 'node:stream'

// Use the same Request/Response handler locally, without a linked Netlify site.
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'bloom-local-api',
      configureServer(server) {
        process.env.LOCAL_DEV = '1'
        server.middlewares.use(async (req, res, next) => {
          if (!req.url.startsWith('/api/')) return next()
          try {
            const { handle } = await import('./server/api.js')
            const request = new Request(`http://${req.headers.host}${req.url}`, {
              headers: req.headers,
              method: req.method,
              body: ['GET', 'HEAD'].includes(req.method) ? undefined : Readable.toWeb(req),
              duplex: 'half',
            })
            const response = await handle(request, req.socket.remoteAddress)
            res.writeHead(response.status, Object.fromEntries(response.headers))
            res.end(Buffer.from(await response.arrayBuffer()))
          } catch (error) {
            next(error)
          }
        })
      },
    },
  ],
  server: { fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.data/**'] } },
})

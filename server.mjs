import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { cmsMiddleware } from './cms-proxy.mjs'

const root = resolve('dist')
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon' }
const proxy = cmsMiddleware()
createServer((req, res) => {
  proxy(req, res, async () => {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return }
    try {
      const url = new URL(req.url || '/', 'http://local')
      const path = resolve(root, `.${decodeURIComponent(url.pathname)}`)
      if (path !== root && !path.startsWith(root + sep)) { res.writeHead(403).end(); return }
      const file = path === root || url.pathname === '/menu' || url.pathname === '/menu/' ? resolve(root, 'index.html') : path
      const body = await readFile(file)
      res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream' })
      res.end(req.method === 'HEAD' ? undefined : body)
    } catch { res.writeHead(404).end() }
  })
}).listen(Number(process.env.PORT || 3000), '0.0.0.0', () => console.log('Daneh server listening'))

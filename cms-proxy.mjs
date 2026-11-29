import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { createHmac, timingSafeEqual } from 'node:crypto'

/** Limited, server-keyed read gateway; never accepts arbitrary upstream queries. */
export function cmsMiddleware(config = process.env) {
  return async (req, res, next) => {
    const incoming = new URL(req.url || '/', 'http://local')
    if (!incoming.pathname.startsWith('/api/')) return next()
    if (incoming.pathname === '/api/health' && req.method === 'GET') {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end('{"ok":true}')
      return
    }
    if (incoming.pathname === '/api/revalidate' && req.method === 'POST') {
      if (!config.ESHOBE_REVALIDATE_SECRET) { res.writeHead(503).end(); return }
      let body = Buffer.alloc(0)
      for await (const chunk of req) {
        body = Buffer.concat([body, chunk])
        if (body.length > 65536) { res.writeHead(413).end(); return }
      }
      const signature = req.headers['x-eshobe-signature']
      const digest = createHmac('sha256', config.ESHOBE_REVALIDATE_SECRET).update(body).digest('hex')
      const expected = Buffer.from(`sha256=${digest}`)
      const actual = Buffer.from(typeof signature === 'string' ? signature : '')
      if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) { res.writeHead(401).end(); return }
      // No server-side CMS cache is held; each page load reads current data.
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end('{"ok":true}')
      return
    }
    const isMedia = incoming.pathname.startsWith('/api/media/file/')
    if (req.method !== 'GET' || !(['/api/site', '/api/products', '/api/cafe-menu-categories'].includes(incoming.pathname) || isMedia)) {
      res.writeHead(404).end(); return
    }
    const base = config.ESHOBE_CMS_URL
    if (!base) { res.writeHead(503).end(); return }
    try {
      const target = new URL(isMedia ? incoming.pathname + incoming.search : incoming.pathname, base)
      if (!['http:', 'https:'].includes(target.protocol)) throw new Error('Invalid CMS URL')
      const headers = { Accept: isMedia ? '*/*' : 'application/json' }
      if (config.ESHOBE_API_KEY) headers.Authorization = `Bearer ${config.ESHOBE_API_KEY}`
      const options = { headers, signal: AbortSignal.timeout(5000), redirect: 'error' }
      if (incoming.pathname === '/api/products' || incoming.pathname === '/api/cafe-menu-categories') {
        const locale = incoming.searchParams.get('locale')
        const page = Number(incoming.searchParams.get('page') || '1')
        if (!['fa', 'en'].includes(locale) || !Number.isInteger(page) || page < 1 || page > 100) { res.writeHead(400).end(); return }
        if (incoming.pathname === '/api/products') {
          target.search = new URLSearchParams({ locale, page: String(page), depth: '1', limit: '100', 'where[_status][equals]': 'published' }).toString()
        } else {
          // Follow the reference renderer: discover the reserved taxonomy then list its terms.
          const definition = new URL('/api/taxonomy-definitions', base)
          definition.search = new URLSearchParams({ locale, depth: '0', limit: '1', 'where[key][equals]': 'cafe_menu_category' }).toString()
          const response = await fetch(definition, options)
          if (!response.ok) throw new Error('Taxonomy lookup failed')
          const json = await response.json()
          const id = json?.docs?.[0]?.id
          if (!id) { res.writeHead(200, { 'content-type': 'application/json' }).end('{"docs":[],"hasNextPage":false}'); return }
          target.pathname = '/api/taxonomy-terms'
          target.search = new URLSearchParams({ locale, page: String(page), depth: '0', limit: '100', 'where[taxonomy][equals]': String(id) }).toString()
        }
      }
      const upstream = await fetch(target, options)
      if (incoming.pathname === '/api/site' && upstream.ok && config.ESHOBE_SITE_ID) {
        const site = await upstream.json()
        if (site?.id !== config.ESHOBE_SITE_ID) { res.writeHead(502).end(); return }
        res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(site))
        return
      }
      res.writeHead(upstream.status, { 'content-type': upstream.headers.get('content-type') || 'application/octet-stream', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' })
      if (upstream.body) await pipeline(Readable.fromWeb(upstream.body), res)
      else res.end()
    } catch {
      if (!res.headersSent) res.writeHead(502)
      res.end()
    }
  }
}

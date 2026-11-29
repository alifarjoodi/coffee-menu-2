/** Restricted, read-only CMS gateway. The site key never reaches the browser. */
export function cmsMiddleware(config = process.env) {
  return async (req, res, next) => {
    const incoming = new URL(req.url || '/', 'http://local')
    if (!incoming.pathname.startsWith('/api/')) return next()
    if (req.method !== 'GET' || !['/api/site', '/api/products'].includes(incoming.pathname)) {
      res.writeHead(404).end()
      return
    }
    const base = config.ESHOBE_CMS_URL
    if (!base) { res.writeHead(503).end(); return }
    try {
      const target = new URL(incoming.pathname, base)
      if (!['http:', 'https:'].includes(target.protocol)) throw new Error('Invalid CMS URL')
      if (incoming.pathname === '/api/products') {
        // Reconstruct the query rather than forwarding visitor-controlled Payload filters.
        const locale = incoming.searchParams.get('locale')
        const page = Number(incoming.searchParams.get('page') || '1')
        if (!['fa', 'en'].includes(locale) || !Number.isInteger(page) || page < 1 || page > 100) {
          res.writeHead(400).end(); return
        }
        target.search = new URLSearchParams({ locale, page: String(page), depth: '1', limit: '100', sort: 'createdAt', 'where[_status][equals]': 'published' }).toString()
      }
      const headers = { Accept: 'application/json' }
      if (config.ESHOBE_API_KEY) headers.Authorization = `Bearer ${config.ESHOBE_API_KEY}`
      const upstream = await fetch(target, { headers, signal: AbortSignal.timeout(5000), redirect: 'error' })
      res.writeHead(upstream.status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
      res.end(await upstream.text())
    } catch {
      if (!res.headersSent) res.writeHead(502)
      res.end()
    }
  }
}

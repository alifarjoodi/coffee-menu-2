import { mapProducts } from './map'
import { isCurrencyCode } from './format'
import type { CmsProduct, Paged, SiteDescriptor } from './types'
import type { Drink } from '../menu'

async function fetchJson(path: string): Promise<unknown> {
  const response = await fetch(path, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(5000) })
  if (!response.ok) throw new Error(`CMS request failed: ${response.status}`)
  return response.json()
}

/** Load the descriptor and all published pages before rendering the app. */
export async function loadCmsMenu(): Promise<{ site: SiteDescriptor; drinks: Drink[] } | null> {
  try {
    const site = await fetchJson('/api/site') as SiteDescriptor
    if (!site || site.contractVersion !== 1 || site.status !== 'active' || !site.media?.origin || !site.store || !isCurrencyCode(site.store.currency)) return null
    const products: CmsProduct[] = []
    let pageNumber = 1
    while (true) {
      const query = new URLSearchParams({ locale: site.defaultLocale || 'fa', depth: '1', limit: '100', page: String(pageNumber), sort: 'createdAt', 'where[_status][equals]': 'published' })
      const page = await fetchJson(`/api/products?${query}`) as Paged<CmsProduct>
      if (!Array.isArray(page?.docs)) throw new Error('Invalid products response')
      products.push(...page.docs.filter(p => p._status === undefined || p._status === 'published'))
      if (!page.hasNextPage) break
      if (++pageNumber > 100) throw new Error('Too many product pages')
    }
    return { site, drinks: mapProducts(products, site) }
  } catch {
    return null
  }
}

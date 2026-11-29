import { mapProducts } from './map'
import { isCurrencyCode } from './format'
import type { CmsProduct, CmsTerm, Paged, SiteDescriptor } from './types'
import type { Drink } from '../menu'

async function fetchJson(path: string): Promise<unknown> {
  const response = await fetch(path, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(5000) })
  if (!response.ok) throw new Error(`CMS request failed: ${response.status}`)
  return response.json()
}

async function pages<T>(path: string, locale: string): Promise<T[]> {
  const result: T[] = []
  for (let page = 1; page <= 100; page++) {
    const query = new URLSearchParams({ locale, page: String(page) })
    const data = await fetchJson(`/api/${path}?${query}`) as Paged<T>
    if (!Array.isArray(data?.docs)) throw new Error('Invalid CMS response')
    result.push(...data.docs)
    if (!data.hasNextPage) return result
  }
  throw new Error('Too many CMS pages')
}

/** Reads the full published catalogue and resolves the POS café taxonomy. */
export async function loadCmsMenu(): Promise<{ site: SiteDescriptor; drinks: Drink[] } | null> {
  try {
    const site = await fetchJson('/api/site') as SiteDescriptor
    if (!site || site.contractVersion !== 1 || site.status !== 'active' || !site.media?.origin || !site.store || !isCurrencyCode(site.store.currency)) return null
    const locale = site.defaultLocale || 'fa'
    let products = (await pages<CmsProduct>('products', locale)).filter(p => p._status === undefined || p._status === 'published')
    if (products.some(p => p.menuSourceSystem === 'biza_miz')) {
      products = products.filter(p => p.menuSourceSystem === 'biza_miz')
      const terms = await pages<Exclude<CmsTerm, string>>('cafe-menu-categories', locale)
      const byId = new Map(terms.map(term => [term.id, term]))
      for (const product of products) {
        if (product.menuSourceSystem !== 'biza_miz') continue
        product.terms = (product.terms ?? []).map(term => byId.get(typeof term === 'string' ? term : term.id) ?? term)
      }
    }
    return { site, drinks: mapProducts(products, site) }
  } catch {
    return null
  }
}

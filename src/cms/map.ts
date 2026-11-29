/**
 * CMS product → local `Drink` mapping (THEME_API.md §6–§7).
 *
 * The whole point of this file: the UI (`Menu`, `Order`, `App`) keeps
 * rendering the exact same `Drink` shape it always did, so the design
 * does not change at all when the CMS is connected. Everything CMS-shaped
 * is translated here, once.
 *
 * Conventions an admin uses in Eshobe CMS (documented in README):
 * - Category: a taxonomy term on the product whose slug/name contains
 *   `classic`/`کلاسیک`, `other`/`بدون قهوه`, or `signature`/`ویژه`.
 *   Fallbacks: an attribute keyed `category`, or a slug prefix
 *   (`signature-…`). Default is `classic`.
 * - Sizes: a `variable` product whose variations are S/M/L (label or
 *   attribute value contains S/کوچک, M/متوسط, L/بزرگ). A `simple`
 *   product is a single «تک‌سایز» size.
 * - English name: an attribute keyed `english`/`en`, else the Latin slug
 *   title-cased, else empty.
 * - Cold/hot: an attribute/term containing `cold`/`سرد`/`یخ` means cold.
 * - Volume: the first number found in the variation label/attributes;
 *   omitted when the CMS does not specify it.
 * - `grouped` and `external` products are not directly purchasable
 *   through `/api/checkout` (THEME_API.md §7) and are skipped here.
 */
import type { Drink, DrinkSize, SizeOption } from '../menu'
import type { CmsMedia, CmsProduct, CmsTerm, LexicalNode, SiteDescriptor } from './types'

const toAsciiDigits = (value: string) =>
  value.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))

/** Lexical rich text → plain text (paragraphs/lists become newlines). */
export function lexicalToText(node: LexicalNode | null | undefined): string {
  if (!node) return ''
  if (node.type === 'text' && typeof node.text === 'string') return node.text
  const children = (node.children ?? []).map(lexicalToText).filter(Boolean)
  const text = children.join('')
  if (['paragraph', 'heading', 'listitem', 'quote'].includes(node.type ?? '')) {
    return text ? `${text}\n` : ''
  }
  if (node.type === 'list') return text
  return text
}

export function bodyToText(body: CmsProduct['body']): string {
  if (!body?.root) return ''
  return lexicalToText(body.root).replace(/\n{3,}/g, '\n\n').trim()
}

function termText(term: CmsTerm): string {
  if (typeof term === 'string') return term
  return `${term.slug ?? ''} ${term.name ?? ''} ${term.title ?? ''}`.trim()
}

function attributeValue(product: CmsProduct, keys: string[]): string {
  for (const attribute of product.attributes ?? []) {
    const key = (attribute.key ?? '').toLowerCase()
    if (keys.includes(key)) {
      const value = attribute.options?.[0]?.value
      if (value) return value
    }
  }
  return ''
}

function attributeValuesText(product: CmsProduct): string {
  const parts: string[] = []
  for (const attribute of product.attributes ?? []) {
    parts.push(attribute.key ?? '', attribute.name ?? '')
    for (const option of attribute.options ?? []) parts.push(option.value ?? '')
  }
  return parts.join(' ')
}

export function inferCategory(product: CmsProduct): Drink['category'] {
  const haystacks = [
    ...(product.terms ?? []).map(termText),
    attributeValue(product, ['category', 'دسته', 'دسته‌بندی']),
    product.slug ?? '',
  ]
  const text = haystacks.join(' ').toLowerCase()
  if (text.includes('signature') || text.includes('ویژه')) return 'signature'
  if (text.includes('other') || text.includes('non-coffee') || text.includes('بدون')) return 'other'
  if (text.includes('classic') || text.includes('کلاسیک')) return 'classic'
  return 'classic'
}

export function inferCold(product: CmsProduct): boolean {
  const text = [
    ...(product.terms ?? []).map(termText),
    attributeValue(product, ['temperature', 'serving', 'دما', 'نوع سرو']),
    attributeValuesText(product),
  ]
    .join(' ')
    .toLowerCase()
  return text.includes('cold') || text.includes('سرد') || text.includes('یخ')
}

export function inferEnglish(product: CmsProduct): string {
  const fromAttribute = attributeValue(product, ['english', 'en', 'نام انگلیسی'])
  if (fromAttribute) return fromAttribute
  const slug = product.slug ?? ''
  if (/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return slug
      .split('-')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ')
  }
  return ''
}


function inferSizeId(
  label: string,
  key: string,
  attributeValues: Record<string, string | null | undefined> | null | undefined,
  index: number,
  total: number,
): DrinkSize {
  const text = [label, key, ...Object.values(attributeValues ?? {})]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
  if (/(^|\b)s(\b|$)|کوچک|small/.test(text)) return 'S'
  if (/(^|\b)m(\b|$)|متوسط|medium/.test(text)) return 'M'
  if (/(^|\b)l(\b|$)|بزرگ|large/.test(text)) return 'L'
  if (total === 1) return 'one'
  return key || `size-${index + 1}`
}

function inferMl(
  label: string,
  attributeValues: Record<string, string | null | undefined> | null | undefined,
  _sizeId: DrinkSize,
): number | undefined {
  const text = toAsciiDigits([label, ...Object.values(attributeValues ?? {})].filter(Boolean).join(' '))
  const match = text.match(/\d{2,4}/)
  if (match) return Number(match[0])
  return undefined
}

export function mediaUrl(media: CmsMedia | string | null | undefined, origin: string): string | undefined {
  if (!media || typeof media === 'string') return undefined
  const url = media.sizes?.medium?.url ?? media.url
  if (!url) return undefined
  try {
    const resolved = new URL(url, origin)
    return resolved.protocol === 'https:' || resolved.protocol === 'http:' ? resolved.toString() : undefined
  } catch {
    return undefined
  }
}

export function mapProductToDrink(
  product: CmsProduct,
  site: Pick<SiteDescriptor, 'media'>,
): Drink | null {
  const type = product.productType ?? 'simple'
  if (type === 'grouped' || type === 'external') return null
  if (!product.title || !product.slug) return null
  if (!Number.isInteger(product.price) || product.price < 0) return null

  const origin = site.media?.origin ?? ''
  const image =
    mediaUrl(product.image, origin) ??
    mediaUrl((product.gallery ?? [])[0] as CmsMedia | undefined, origin)

  let sizes: SizeOption[]
  const variations = (product.variations ?? []).filter((v) => v.active !== false)
  if (type === 'variable') {
    if (!variations.length) return null
    const usedIds = new Set<string>()
    sizes = variations.map((variation, index) => {
      const label = variation.label ?? variation.key ?? ''
      let id = inferSizeId(label, variation.key ?? '', variation.attributeValues, index, variations.length)
      if (usedIds.has(id)) id = variation.key || `variation-${index + 1}`
      if (usedIds.has(id)) id = `variation-${index + 1}`
      usedIds.add(id)
      return {
        id,
        ml: inferMl(label, variation.attributeValues, id),
        price: variation.price,
        label: label || undefined,
        variationKey: variation.key ?? undefined,
      }
    })
  } else {
    sizes = [{ id: 'one', price: product.price }]
  }
  if (!sizes.length || sizes.some((s) => !Number.isInteger(s.price) || s.price < 0)) return null

  const summary = (product.summary ?? '').trim()
  const description = bodyToText(product.body) || summary

  return {
    id: product.slug,
    cmsId: product.id,
    name: product.title,
    english: inferEnglish(product),
    category: inferCategory(product),
    ingredients: summary || attributeValue(product, ['ingredients', 'ترکیبات']),
    description,
    cold: inferCold(product),
    sizes,
    image,
  }
}

export function mapProducts(
  products: CmsProduct[],
  site: Pick<SiteDescriptor, 'media'>,
): Drink[] {
  const seen = new Set<string>()
  const drinks: Drink[] = []
  for (const product of products) {
    const drink = mapProductToDrink(product, site)
    if (!drink || seen.has(drink.id)) continue
    seen.add(drink.id)
    drinks.push(drink)
  }
  return drinks
}

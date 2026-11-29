/**
 * Eshobe CMS — Theme API types (THEME_API.md, contractVersion = 1).
 *
 * Only the fields this theme actually renders are typed here. The full
 * contract lives in the CMS repo (`hamidnoshady/eshobe-cms`, THEME_API.md).
 * Tenant always comes from the same-origin `/api/*` proxy (proxiesApi) —
 * never from a query param, and the site API key never reaches the browser.
 */

export type CurrencyCode = 'IRT' | 'IRR' | 'USD' | 'EUR'

export type SiteTheme = {
  primary?: string | null
  accent?: string | null
  background?: string | null
  foreground?: string | null
  radius?: 'none' | 'sm' | 'md' | 'lg' | null
  lineHeight?: number | null
}

export type CmsMedia = {
  id: string
  url?: string | null
  alt?: string | null
  mimeType?: string | null
  width?: number | null
  height?: number | null
  sizes?: Record<string, { url?: string | null } | undefined> | null
} | null

export type SiteDescriptor = {
  availableLocales: string[]
  blocks: string[]
  contractVersion: number
  defaultLocale: string
  domain: string
  branding?: {
    displayName?: string | null
    primaryLogo?: CmsMedia
    [key: string]: unknown
  } | null
  media: { basePath: string; origin: string }
  name: string
  slug: string
  status: 'active' | 'suspended' | 'archived'
  store: { currency: CurrencyCode; paymentProvider: string }
  theme: SiteTheme
  themeRuntime?: {
    theme?: { key?: string | null }
    settings?: Record<string, unknown>
    bindings?: Record<string, unknown>
  } | null
  type: 'business' | 'portfolio' | 'store'
  id?: string
}

export type LexicalNode = {
  type?: string
  text?: string
  children?: LexicalNode[]
  fields?: Record<string, unknown>
  [key: string]: unknown
}

export type LexicalValue = { root?: LexicalNode } | null | undefined

export type CmsTerm = {
  id?: string
  name?: string | null
  title?: string | null
  slug?: string | null
  menuOrder?: number | null
  menuSourceId?: string | null
} | string

export type CmsProduct = {
  id: string
  title: string
  slug: string
  summary?: string | null
  image?: CmsMedia | string | null
  price: number
  compareAtPrice?: number | null
  sku?: string | null
  trackInventory?: boolean | null
  inventory?: number | null
  menuAvailability?: 'available' | 'sold_out' | 'unavailable' | null
  menuSourceSystem?: string | null
  menuSourceId?: string | null
  menuOrder?: number | null
  modifierGroups?: Array<{ sourceId?: string | null; label?: string | null; minSelections?: number | null; active?: boolean | null; options?: Array<{ active?: boolean | null }> | null }> | null
  body?: LexicalValue
  productType?: 'simple' | 'variable' | 'grouped' | 'external' | null
  attributes?: Array<{
    key?: string | null
    name?: string | null
    visible?: boolean | null
    usedForVariation?: boolean | null
    options?: Array<{ value?: string | null }> | null
  }> | null
  variations?: Array<{
    key?: string | null
    label?: string | null
    sku?: string | null
    price: number
    compareAtPrice?: number | null
    trackInventory?: boolean | null
    inventory?: number | null
    image?: CmsMedia | string | null
    attributeValues?: Record<string, string | null | undefined> | null
    active?: boolean | null
  }> | null
  gallery?: Array<CmsMedia | string> | null
  terms?: CmsTerm[] | null
  externalUrl?: string | null
  buttonText?: string | null
  _status?: string | null
  createdAt?: string | null
  updatedAt?: string | null
}

export type Paged<T> = {
  docs: T[]
  totalDocs: number
  limit: number
  totalPages: number
  page: number
  hasPrevPage: boolean
  hasNextPage: boolean
}


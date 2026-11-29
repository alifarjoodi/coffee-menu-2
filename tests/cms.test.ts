import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { createHmac } from 'node:crypto'
import { mapProductToDrink, mapProducts, availability } from '../src/cms/map'
import { formatPrice } from '../src/cms/format'
import { loadCmsMenu } from '../src/cms/client'
import { loadCart, makeReceipt, saveCart } from '../src/order'
// @ts-expect-error plain JS gateway
import { cmsMiddleware } from '../cms-proxy.mjs'
import type { CmsProduct } from '../src/cms/types'

const site = { media: { origin: 'https://cms.example', basePath: '/api/media/file' } }
const product: CmsProduct = { id: 'uuid-1', slug: 'latte', title: 'لاته', price: 100000, productType: 'variable', variations: [
  { key: 'small', label: 'کوچک ۱۸۰ ml', price: 120000, active: true },
  { key: 'large', label: 'بزرگ', price: 150000, active: true },
  { key: 'inactive', price: 300, active: false },
], terms: [{ slug: 'other' }], image: { id: 'image', url: '/api/media/file/cup.webp' } }

test('maps CMS terms, media, variations and real prices, not invented volumes', () => {
  const drink = mapProductToDrink(product, site)!
  assert.equal(drink.category, 'other')
  assert.equal(drink.image, '/api/media/file/cup.webp')
  assert.deepEqual(drink.sizes.map(s => [s.id, s.price, s.ml]), [['S', 120000, 180], ['L', 150000, undefined]])
  assert.equal(mapProductToDrink({ ...product, variations: [] }, site), null)
  assert.equal(mapProductToDrink({ ...product, productType: 'external' }, site), null)
})

test('formats currency minor units correctly', () => {
  assert.equal(formatPrice(180000, 'IRT', 'fa'), '۱۸۰٬۰۰۰ تومان')
  assert.equal(formatPrice(180000, 'USD', 'en'), '1,800.00 $')
})

test('CMS cart and receipt use the selected CMS product and are isolated from local cart', () => {
  const storage = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) } })
  const catalog = [mapProductToDrink(product, site)!]
  const cart = [{ drinkId: 'uuid-1', sizeId: 'S', quantity: 2 }]
  saveCart(cart, 'cms-test')
  assert.deepEqual(loadCart(catalog, 'cms-test'), cart)
  assert.deepEqual(loadCart(), [])
  assert.equal(makeReceipt(cart, catalog, 'USD').lines[0].unitPrice, 120000)
})

test('loads all product pages and retains a genuinely empty catalogue', async () => {
  const oldFetch = globalThis.fetch
  const descriptor = { ...site, contractVersion: 1, status: 'active', defaultLocale: 'fa', store: { currency: 'IRT' } }
  try {
    globalThis.fetch = (async (url: string | URL | Request) => {
      const str = String(url)
      if (str === '/api/site') return Response.json(descriptor)
      const page = new URL(str, 'http://local').searchParams.get('page')
      return Response.json({ docs: page === '1' ? [product] : [{ ...product, id: 'uuid-2', slug: 'latte-2' }], hasNextPage: page === '1' })
    }) as typeof fetch
    assert.equal((await loadCmsMenu())?.drinks.length, 2)
    globalThis.fetch = (async (url: string | URL | Request) => Response.json(String(url) === '/api/site' ? descriptor : { docs: [], hasNextPage: false })) as typeof fetch
    assert.deepEqual((await loadCmsMenu())?.drinks, [])
    globalThis.fetch = (async () => { throw new Error('offline') }) as typeof fetch
    assert.equal(await loadCmsMenu(), null)
  } finally { globalThis.fetch = oldFetch }
})

test('proxy keeps the key server-side, forces published-only and blocks other routes', async () => {
  let received = ''
  let authorization = ''
  const cms = createServer((req, res) => {
    received = req.url || ''
    authorization = req.headers.authorization || ''
    res.writeHead(200, { 'Content-Type': 'application/json' }).end('{"docs":[]}')
  }).listen(0, '127.0.0.1')
  await once(cms, 'listening')
  const address = cms.address()
  assert.ok(address && typeof address !== 'string')
  const proxy = createServer((req, res) => cmsMiddleware({ ESHOBE_CMS_URL: `http://127.0.0.1:${address.port}`, ESHOBE_API_KEY: 'secret' })(req, res, () => res.writeHead(404).end())).listen(0, '127.0.0.1')
  await once(proxy, 'listening')
  const proxyAddress = proxy.address()
  assert.ok(proxyAddress && typeof proxyAddress !== 'string')
  const base = `http://127.0.0.1:${proxyAddress.port}`
  try {
    const res = await fetch(`${base}/api/products?locale=fa&page=1&where[_status][equals]=draft&site=other`)
    assert.equal(res.status, 200)
    assert.equal(authorization, 'Bearer secret')
    const params = new URL(received, base).searchParams
    assert.equal(params.get('where[_status][equals]'), 'published')
    assert.equal(params.has('site'), false)
    assert.equal((await res.text()).includes('secret'), false)
    assert.equal((await fetch(`${base}/api/orders`)).status, 404)
    assert.equal((await fetch(`${base}/api/site`, { method: 'POST' })).status, 404)
  } finally { proxy.close(); cms.close() }
})

test('POS availability fails closed for unknown stock, and modifiers block restored lines', () => {
  assert.equal(availability({ menuAvailability: 'sold_out' }), 'sold_out')
  assert.equal(availability({ menuAvailability: 'unavailable' }), 'unavailable')
  assert.equal(availability({ trackInventory: true }), 'unavailable')
  assert.equal(availability({ trackInventory: true, inventory: 0 }), 'sold_out')
  assert.equal(availability({ trackInventory: false }), 'available')
  assert.equal(availability({ trackInventory: true, inventory: 1 }), 'available')
  const p = mapProductToDrink({ ...product, modifierGroups: [{ sourceId: 'milk', minSelections: 1 }] }, site)!
  assert.equal(p.requiresModifiers, true)
  const storage = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) } })
  saveCart([{ drinkId: p.id, sizeId: 'S', quantity: 1 }], 'pos')
  assert.deepEqual(loadCart([p], 'pos'), [])
})

test('POS items use category and product order, then source identity', () => {
  const make = (id: string, catOrder: number, order: number) => ({ ...product, id, slug: id, menuSourceId: id, menuOrder: order, terms: [{ name: 'coffee', menuOrder: catOrder }] })
  assert.deepEqual(mapProducts([make('z', 2, 0), make('b', 1, 3), make('a', 1, 3), make('c', 1, 0)], site).map(p => p.id), ['c', 'a', 'b', 'z'])
})

test('POS taxonomy is resolved and attached to products', async () => {
  const oldFetch = globalThis.fetch
  const descriptor = { ...site, contractVersion: 1, status: 'active', defaultLocale: 'fa', store: { currency: 'IRT' } }
  try {
    globalThis.fetch = (async (url: string | URL | Request) => {
      const path = String(url)
      if (path === '/api/site') return Response.json(descriptor)
      if (path.startsWith('/api/cafe-menu-categories')) return Response.json({ docs: [{ id: 'cat1', name: 'ویژه', menuOrder: 1 }], hasNextPage: false })
      return Response.json({ docs: [{ ...product, menuSourceSystem: 'biza_miz', terms: ['cat1'] }], hasNextPage: false })
    }) as typeof fetch
    const menu = await loadCmsMenu()
    assert.equal(menu?.drinks[0].category, 'signature')
    assert.equal(menu?.drinks[0].cmsCategory, 'ویژه')
  } finally { globalThis.fetch = oldFetch }
})

test('gateway resolves only reserved café taxonomy, streams media, verifies revalidation', async () => {
  const requested: string[] = []
  const cms = createServer((req, res) => {
    requested.push(req.url || '')
    assert.equal(req.headers.authorization, 'Bearer secret')
    if (req.url?.startsWith('/api/taxonomy-definitions')) res.end(JSON.stringify({ docs: [{ id: 'taxonomy-id' }] }))
    else if (req.url?.startsWith('/api/taxonomy-terms')) res.end(JSON.stringify({ docs: [{ id: 'term1', name: 'قهوه' }], hasNextPage: false }))
    else { res.writeHead(200, { 'content-type': 'image/webp' }); res.end('image-data') }
  }).listen(0, '127.0.0.1')
  await once(cms, 'listening')
  const addr = cms.address(); assert.ok(addr && typeof addr !== 'string')
  const gateway = cmsMiddleware({ ESHOBE_CMS_URL: `http://127.0.0.1:${addr.port}`, ESHOBE_API_KEY: 'secret', ESHOBE_REVALIDATE_SECRET: 'reval' })
  const proxy = createServer((req, res) => gateway(req, res, () => res.writeHead(404).end())).listen(0, '127.0.0.1')
  await once(proxy, 'listening')
  const addr2 = proxy.address(); assert.ok(addr2 && typeof addr2 !== 'string')
  const base = `http://127.0.0.1:${addr2.port}`
  try {
    const result = await fetch(`${base}/api/cafe-menu-categories?locale=fa&page=1&where[taxonomy][equals]=evil`)
    assert.equal((await result.json()).docs[0].name, 'قهوه')
    assert.equal(new URL(requested[0], base).searchParams.get('where[key][equals]'), 'cafe_menu_category')
    assert.equal(new URL(requested[1], base).searchParams.get('where[taxonomy][equals]'), 'taxonomy-id')
    const media = await fetch(`${base}/api/media/file/cup.webp`)
    assert.equal(media.headers.get('content-type'), 'image/webp')
    assert.equal(await media.text(), 'image-data')
    assert.equal((await fetch(`${base}/api/health`)).status, 200)
    const body = '{"paths":["/"]}'
    assert.equal((await fetch(`${base}/api/revalidate`, { method: 'POST', body })).status, 401)
    const signature = `sha256=${createHmac('sha256', 'reval').update(body).digest('hex')}`
    assert.equal((await fetch(`${base}/api/revalidate`, { method: 'POST', body, headers: { 'x-eshobe-signature': signature } })).status, 200)
  } finally { proxy.close(); cms.close() }
})

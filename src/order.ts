import { isCurrencyCode } from './cms/format'
import { drinks, type Drink, type DrinkSize, type SizeOption } from './menu'

export type CartItem = { drinkId: string; sizeId: DrinkSize; quantity: number }
export type ReceiptLine = {
  name: string
  sizeId: DrinkSize
  /** CMS size label snapshot (local receipts omit it). */
  label?: string
  quantity: number
  unitPrice: number
}
export type Receipt = {
  code: string
  createdAt: number
  lines: ReceiptLine[]
  currency?: import('./cms/types').CurrencyCode
}
const CART_KEY = 'daneh.cart.v1'
const RECEIPT_KEY = 'daneh.receipt.v1'
export const MAX_QUANTITY = 99
export const itemKey = (line: CartItem) => `${line.drinkId}:${line.sizeId}`
export function resolveItem(
  line: CartItem,
  catalog: Drink[] = drinks,
): { drink: Drink; size: SizeOption } {
  const drink = catalog.find((d) => d.id === line.drinkId)!
  return { drink, size: drink.sizes.find((s) => s.id === line.sizeId)! }
}
export function loadCart(catalog: Drink[] = drinks, key = CART_KEY): CartItem[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(key) || '[]')
    if (!Array.isArray(raw)) return []
    const clean = new Map<string, CartItem>()
    for (const entry of raw) {
      const drink = catalog.find((d) => d.id === entry?.drinkId)
      if (
        !entry ||
        (!drink || drink.availability && drink.availability !== 'available' || drink.requiresModifiers || !drink.sizes.some((s) => s.id === entry.sizeId && (!s.availability || s.availability === 'available'))) ||
        !Number.isInteger(entry.quantity) ||
        entry.quantity < 1
      )
        continue
      const key = itemKey(entry)
      clean.set(key, {
        drinkId: entry.drinkId,
        sizeId: entry.sizeId,
        quantity: Math.min(MAX_QUANTITY, (clean.get(key)?.quantity || 0) + entry.quantity),
      })
    }
    return [...clean.values()]
  } catch {
    return []
  }
}
export function loadReceipt(): Receipt | null {
  try {
    const raw = JSON.parse(localStorage.getItem(RECEIPT_KEY) || 'null')
    if (
      !raw ||
      typeof raw.code !== 'string' ||
      !Number.isFinite(raw.createdAt) ||
      Number.isNaN(new Date(raw.createdAt).getTime()) ||
      !Array.isArray(raw.lines) ||
      !raw.lines.length
    )
      return null
    if (
      !raw.lines.every(
        (l: ReceiptLine) =>
          l &&
          typeof l.name === 'string' &&
          typeof l.sizeId === 'string' &&
          l.sizeId.length > 0 &&
          (l.label === undefined || typeof l.label === 'string') &&
          Number.isInteger(l.quantity) &&
          l.quantity > 0 &&
          l.quantity <= MAX_QUANTITY &&
          Number.isFinite(l.unitPrice) &&
          l.unitPrice >= 0,
      )
    )
      return null
    if (raw.currency !== undefined && !isCurrencyCode(raw.currency)) return null
    return raw
  } catch {
    return null
  }
}
export function saveCart(cart: CartItem[], key = CART_KEY) {
  try {
    localStorage.setItem(key, JSON.stringify(cart))
  } catch {
    /* Ordering still works when browser storage is unavailable. */
  }
}
export function saveReceipt(receipt: Receipt) {
  try {
    localStorage.setItem(RECEIPT_KEY, JSON.stringify(receipt))
  } catch {
    /* The current receipt remains available in memory. */
  }
}
export function makeReceipt(cart: CartItem[], catalog: Drink[] = drinks, currency?: Receipt['currency']): Receipt {
  const receipt: Receipt = {
    code: String(Math.floor(10000 + Math.random() * 90000)),
    createdAt: Date.now(),
    ...(currency ? { currency } : {}),
    lines: cart.map((line) => {
      const { drink, size } = resolveItem(line, catalog)
      return {
        name: drink.name,
        sizeId: size.id,
        ...(size.label ? { label: size.label } : {}),
        quantity: line.quantity,
        unitPrice: size.price,
      }
    }),
  }
  saveReceipt(receipt)
  return receipt
}

/**
 * Formatting helpers mirroring `@eshobe/site-runtime` (THEME_API.md §9–§10).
 * That package is not published to the public npm registry, so the theme
 * includes lightweight local formatting helpers based on the documented rules:
 * every price is integer minor units of the *site's* currency, every date
 * goes through formatDate, every number through formatNumber/toLocaleDigits.
 */
import type { CurrencyCode, SiteTheme } from './types'

export const currencies: Record<
  CurrencyCode,
  { code: CurrencyCode; minorDigits: number; unit: { fa: string; en: string } }
> = {
  IRT: { code: 'IRT', minorDigits: 0, unit: { fa: 'تومان', en: 'Toman' } },
  IRR: { code: 'IRR', minorDigits: 0, unit: { fa: 'ریال', en: 'IRR' } },
  USD: { code: 'USD', minorDigits: 2, unit: { fa: 'دلار', en: '$' } },
  EUR: { code: 'EUR', minorDigits: 2, unit: { fa: 'یورو', en: '€' } },
}

export const isCurrencyCode = (value: unknown): value is CurrencyCode =>
  typeof value === 'string' && Object.hasOwn(currencies, value)

const intlLocale = (locale: string) => (locale === 'fa' ? 'fa-IR' : 'en-US')

export function formatNumber(value: number, locale = 'fa'): string {
  return new Intl.NumberFormat(intlLocale(locale)).format(value)
}

/** Phone / postal codes keep their leading zero — never use formatNumber. */
export function toLocaleDigits(value: string, locale = 'fa'): string {
  if (locale !== 'fa') return value
  return value.replace(/[0-9]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)])
}

/** Integer minor units → localized string with the site's unit word. */
export function formatPrice(minor: number, currency: CurrencyCode, locale = 'fa'): string {
  const info = currencies[currency] ?? currencies.IRT
  const major = minor / 10 ** info.minorDigits
  const number = new Intl.NumberFormat(intlLocale(locale), {
    minimumFractionDigits: info.minorDigits,
    maximumFractionDigits: info.minorDigits,
  }).format(major)
  const unit = locale === 'fa' ? info.unit.fa : info.unit.en
  return `${number} ${unit}`
}

/** Shamsi on fa, Gregorian on en, fixed Asia/Tehran timezone. */
export function formatDate(
  date: string | number | Date,
  locale = 'fa',
  options: Intl.DateTimeFormatOptions = {},
): string {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    dateStyle: 'long',
    timeZone: 'Asia/Tehran',
    ...options,
  }).format(new Date(date))
}

export const dirFor = (locale: string): 'rtl' | 'ltr' => (locale === 'fa' ? 'rtl' : 'ltr')

/** Default locale has no prefix: localeHref('/about','en','fa') → '/en/about'. */
export function localeHref(path: string, locale: string, defaultLocale: string): string {
  if (locale === defaultLocale) return path
  return `/${locale}${path.startsWith('/') ? path : `/${path}`}`
}

/* ------------------------------------------------------------------ */
/* Theme tokens → CSS (THEME_API.md §9)        */
/* ------------------------------------------------------------------ */

const isHexColor = (value: unknown): value is string =>
  typeof value === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value)

/** WCAG luminance threshold 0.179 → readable black/white foreground. */
function readableOn(hex: string): string {
  const full = hex.length === 4 ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}` : hex
  const rgb = [1, 3, 5].map((i) => parseInt(full.slice(i, i + 2), 16) / 255)
  const linear = rgb.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  const luminance = 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]
  return luminance > 0.179 ? '#000000' : '#ffffff'
}

const radiusMap: Record<string, string> = {
  none: '0',
  sm: '0.25rem',
  md: '0.625rem',
  lg: '1rem',
}

/**
 * Convert site theme tokens to body CSS variables (not applied by this design). Non-hex values are
 * dropped (no CSS injection). This theme's paper-menu palette is hardcoded
 * in styles.css, so these variables only affect Tailwind utilities that
 * reference --primary/--accent/--background/--foreground — the visual
 * design stays exactly as shipped.
 */
export function themeCss(theme: SiteTheme | null | undefined): string {
  if (!theme) return ''
  const body: string[] = []
  if (isHexColor(theme.primary)) {
    body.push(`--primary:${theme.primary};--primary-foreground:${readableOn(theme.primary)}`)
  }
  if (isHexColor(theme.accent)) {
    body.push(`--accent:${theme.accent};--accent-foreground:${readableOn(theme.accent)}`)
  }
  if (theme.radius && radiusMap[theme.radius]) body.push(`--radius:${radiusMap[theme.radius]}`)
  const lineHeight =
    typeof theme.lineHeight === 'number' && theme.lineHeight >= 1.4 && theme.lineHeight <= 2.4
      ? theme.lineHeight
      : 1.8
  body.push(`--line-height:${lineHeight}`)
  const light: string[] = []
  if (isHexColor(theme.background)) light.push(`--background:${theme.background}`)
  if (isHexColor(theme.foreground)) light.push(`--foreground:${theme.foreground}`)
  const parts: string[] = []
  if (body.length) parts.push(`body{${body.join(';')};}`)
  if (light.length) parts.push(`html:not([data-theme='dark']) body{${light.join(';')};}`)
  return parts.join('')
}

import { useState } from 'react'
import {
  ArrowLeft,
  Check,
  Coffee,
  Flame,
  Minus,
  Plus,
  ReceiptText,
  ShoppingBag,
  Snowflake,
  Trash2,
} from 'lucide-react'
import { numberFA, sizeName, sizeLabel, type Drink, type DrinkSize } from '../menu'
import { MAX_QUANTITY, itemKey, resolveItem, type CartItem, type Receipt } from '../order'
import { formatPrice, currencies } from '../cms/format'
import { useMoney } from '../cms/money-context'
import type { CurrencyCode } from '../cms/types'
import { BeanMark } from './Brand'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { Badge } from '@/components/ui/badge'

export function Price({ value, currency: override }: { value: number; currency?: CurrencyCode }) {
  const money = useMoney()
  const currency = override ?? money.currency
  const formatted = formatPrice(value, currency, money.locale)
  const unit = currencies[currency].unit[money.locale === 'fa' ? 'fa' : 'en']
  return (
    <span className="price">
      {formatted.slice(0, -unit.length).trimEnd()} <small>{unit}</small>
    </span>
  )
}
function Stepper({
  quantity,
  onChange,
  max = MAX_QUANTITY,
  name,
}: {
  quantity: number
  onChange: (value: number) => void
  max?: number
  name: string
}) {
  return (
    <div className="stepper" dir="ltr" role="group" aria-label={`تعداد ${name}`}>
      <Button
        variant="ghost"
        size="icon-sm"
        className="stepper-btn"
        aria-label={`کم کردن تعداد ${name}`}
        disabled={quantity <= 1}
        onClick={() => onChange(quantity - 1)}
      >
        <Minus />
      </Button>
      <output aria-live="polite" aria-atomic="true" key={quantity}>
        {numberFA(quantity)}
      </output>
      <Button
        variant="ghost"
        size="icon-sm"
        className="stepper-btn"
        aria-label={`زیاد کردن تعداد ${name}`}
        disabled={quantity >= max}
        onClick={() => onChange(quantity + 1)}
      >
        <Plus />
      </Button>
    </div>
  )
}

export function ProductView({
  drink,
  initialSize,
  cart,
  onAdd,
  onCart,
  stale = false,
}: {
  stale?: boolean
  drink: Drink
  initialSize: DrinkSize
  cart: CartItem[]
  onAdd: (size: DrinkSize, quantity: number) => void
  onCart: () => void
}) {
  const [sizeId, setSizeId] = useState(initialSize)
  const [qty, setQty] = useState(1)
  const size = drink.sizes.find((s) => s.id === sizeId)!
  const unavailable = (drink.availability && drink.availability !== 'available') || (size.availability && size.availability !== 'available')
  const blocked = unavailable || drink.requiresModifiers || stale
  const remaining =
    MAX_QUANTITY - (cart.find((i) => i.drinkId === drink.id && i.sizeId === sizeId)?.quantity || 0)
  const quantity = Math.min(qty, Math.max(1, remaining))
  return (
    <>
      <div className="drawer-scroll product-view" key={drink.id}>
        <div className="panel-kicker">
          <span className="tiny-dot" />
          جزئیات نوشیدنی
        </div>
        <div className="product-intro">
          <div>
            <h2 id="drawer-title">{drink.name}</h2>
            <p className="english-sub" lang="en" dir="ltr">
              {drink.english}
            </p>
          </div>
          {drink.image && <img src={drink.image} alt="" width="72" height="72" />}
        </div>
        <div className="detail-price">
          <small>قیمت یک فنجان</small>
          <Price value={size.price} />
        </div>
        <div className="product-description">
          <h3>درباره‌ی نوشیدنی</h3>
          <p>{drink.description}</p>
          <div className="detail-tags">
            <Badge variant={drink.cold ? 'cold' : 'warm'}>
              {drink.cold ? <Snowflake /> : <Flame />}
              {drink.cold ? 'سرد' : 'گرم'}
            </Badge>
            {size.ml != null && <Badge variant="default">{numberFA(size.ml)} میلی‌لیتر</Badge>}
          </div>
        </div>
        {drink.hasModifiers && !drink.requiresModifiers && <p className="limit-note">افزودنی‌های اختیاری در این منو قابل انتخاب نیستند؛ برای افزودن آن‌ها به کافه اطلاع دهید.</p>}
        {drink.sizes.length > 1 ? (
          <fieldset className="size-picker">
            <legend>اندازه‌ی فنجان</legend>
            <div className="size-options">
              {drink.sizes.map((option) => (
                <label key={option.id} className={sizeId === option.id ? 'chosen' : ''}>
                  <input
                    type="radio"
                    name="drink-size"
                    value={option.id}
                    checked={sizeId === option.id}
                    disabled={option.availability !== undefined && option.availability !== 'available'}
                    onChange={() => {
                      setSizeId(option.id)
                      setQty(1)
                    }}
                  />
                  <span lang="en">{option.id}</span>
                  {sizeLabel(option)}
                </label>
              ))}
            </div>
          </fieldset>
        ) : (
          <p className="one-size-note">
            <Coffee size={16} />
            این نوشیدنی در یک اندازه سرو می‌شود.
          </p>
        )}
      </div>
      <div className="drawer-footer">
        <div className="qty-row">
          <span>تعداد سفارش</span>
          <Stepper quantity={quantity} max={remaining} onChange={setQty} name={drink.name} />
        </div>
        {blocked ? (
          <p className="limit-note" role="status">{stale ? 'به‌روزرسانی منو ناموفق بود؛ برای سفارش اتصال را بررسی کنید.' : unavailable ? 'این نوشیدنی در حال حاضر موجود نیست.' : 'انتخاب افزودنی‌های ضروری در این منو پشتیبانی نمی‌شود؛ لطفاً از کافه سفارش دهید.'}</p>
        ) : remaining === 0 ? (
          <>
            <p className="limit-note">حداکثر تعداد این نوشیدنی در سفارش انتخاب شده است.</p>
            <Button className="primary-action w-full" size="lg" onClick={onCart}>
              مشاهده سفارش من
              <ArrowLeft />
            </Button>
          </>
        ) : (
          <Button
            className="primary-action w-full"
            size="lg"
            onClick={() => onAdd(sizeId, quantity)}
          >
            <span>
              <ShoppingBag />
              افزودن به سفارش
            </span>
            <Price value={size.price * quantity} />
          </Button>
        )}
      </div>
    </>
  )
}

export function CartView({
  cart,
  lastReceipt,
  catalog,
  onUpdate,
  onRemove,
  onClose,
  onConfirm,
  onReceipt,
  stale = false,
}: {
  stale?: boolean
  cart: CartItem[]
  lastReceipt: boolean
  catalog: Drink[]
  onUpdate: (key: string, quantity: number) => void
  onRemove: (key: string) => void
  onClose: () => void
  onConfirm: () => void
  onReceipt: () => void
}) {
  const count = cart.reduce((sum, item) => sum + item.quantity, 0)
  const total = cart.reduce((sum, line) => sum + resolveItem(line, catalog).size.price * line.quantity, 0)
  return (
    <>
      <div className="drawer-scroll cart-view">
        <div className="panel-kicker">
          <span className="tiny-dot" />
          سبد نوشیدنی‌ها
        </div>
        <div className="cart-title">
          <h2 id="drawer-title">سفارش من</h2>
          <span className="count-pill">{numberFA(count)} فنجان</span>
        </div>
        {cart.length ? (
          <>
            <p className="panel-lead">پیش از تأیید، نوشیدنی‌ها و تعدادشان را بررسی کنید.</p>
            <ul className="cart-lines">
              {cart.map((line) => {
                const { drink, size } = resolveItem(line, catalog)
                const key = itemKey(line)
                return (
                  <li className="cart-line" key={key}>
                    <div className="line-header">
                      {drink.image ? (
                        <img src={drink.image} alt="" className="cart-thumb" />
                      ) : (
                        <span className="cart-thumb illustrated">
                          <Coffee size={24} strokeWidth={1.4} />
                        </span>
                      )}
                      <div className="line-name">
                        <h3>{drink.name}</h3>
                        <p>
                          {sizeLabel(size)}
                          {size.ml != null && <><i>·</i>{numberFA(size.ml)} میلی‌لیتر</>}
                        </p>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        className="remove-item rounded-full"
                        onClick={() => onRemove(key)}
                        aria-label={`حذف ${drink.name} ${sizeLabel(size)}`}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                    <div className="line-total">
                      <Price value={size.price * line.quantity} />
                      <Stepper
                        quantity={line.quantity}
                        onChange={(value) => onUpdate(key, value)}
                        name={`${drink.name} ${sizeLabel(size)}`}
                      />
                    </div>
                  </li>
                )
              })}
            </ul>
            <Button variant="link" className="text-action" onClick={onClose}>
              <Plus />
              انتخاب نوشیدنی دیگر
            </Button>
          </>
        ) : (
          <div className="empty-cart">
            <div className="empty-cart-icon">
              <ShoppingBag strokeWidth={1.2} size={38} />
            </div>
            <h3>سفارش شما هنوز خالی است</h3>
            <p>از منو یک نوشیدنی انتخاب کنید و آن را به سفارش خود اضافه کنید.</p>
            <Button variant="outline" size="lg" className="rounded-full" onClick={onClose}>
              مشاهده‌ی منو
              <ArrowLeft />
            </Button>
            {lastReceipt && (
              <Button variant="link" onClick={onReceipt} className="text-action">
                <ReceiptText />
                مشاهده‌ی آخرین رسید
              </Button>
            )}
          </div>
        )}
      </div>
      {cart.length > 0 && (
        <div className="drawer-footer">
          <Separator className="mb-3.5 bg-[#ddd0bb]" />
          <div className="checkout-total">
            <span>مجموع سفارش</span>
            <Price value={total} />
          </div>
          <Button className="primary-action w-full" size="lg" onClick={onConfirm} disabled={stale}>
            <span>
              <Check />
              تأیید نهایی سفارش
            </span>
            <ArrowLeft />
          </Button>
          <p className="checkout-note">{stale ? 'به‌روزرسانی منو ناموفق بود؛ برای سفارش اتصال را بررسی کنید.' : 'رسید را برای ثبت در کافه به باریستا نشان دهید.'}</p>
        </div>
      )}
    </>
  )
}

export function ReceiptView({ receipt, onClose }: { receipt: Receipt; onClose: () => void }) {
  const date = new Intl.DateTimeFormat('fa-IR', {
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(receipt.createdAt)
  return (
    <>
      <div className="drawer-scroll receipt-view">
        <span className="success-icon">
          <Check size={26} />
        </span>
        <div className="panel-kicker">رسید انتخاب‌های شما</div>
        <h2 id="drawer-title">سفارش تأیید شد</h2>
        <p className="panel-lead">برای آماده‌سازی نوشیدنی‌ها، این رسید را به باریستا نشان دهید.</p>
        <div className="receipt-paper">
          <BeanMark className="receipt-mark" />
          <span className="eyebrow" lang="en">
            DANEH / ORDER RECEIPT
          </span>
          <div className="receipt-meta">
            <span>شماره‌ی رسید</span>
            <b>#{numberFA(Number(receipt.code)).replaceAll('٬', '')}</b>
          </div>
          <div className="receipt-meta">
            <span>زمان</span>
            <b>{date}</b>
          </div>
          <ul>
            {receipt.lines.map((line, i) => (
              <li key={i}>
                <span>
                  {line.name}
                  <small>
                    {line.label ?? sizeName[line.sizeId] ?? line.sizeId} · {numberFA(line.quantity)} عدد
                  </small>
                </span>
                <Price value={line.unitPrice * line.quantity} currency={receipt.currency ?? 'IRT'} />
              </li>
            ))}
          </ul>
          <div className="checkout-total">
            <span>مجموع</span>
            <Price
              value={receipt.lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0)}
              currency={receipt.currency ?? 'IRT'}
            />
          </div>
        </div>
        <p className="receipt-local-note">
          این رسید روی همین دستگاه نگهداری می‌شود؛ سفارش به‌صورت آنلاین ارسال نشده است.
        </p>
      </div>
      <div className="drawer-footer">
        <Button className="primary-action w-full" size="lg" onClick={onClose}>
          بازگشت به منو
          <ArrowLeft />
        </Button>
      </div>
    </>
  )
}

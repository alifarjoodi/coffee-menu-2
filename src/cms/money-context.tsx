import { createContext, useContext } from 'react'
import type { CurrencyCode } from './types'
export const MoneyContext = createContext<{ currency: CurrencyCode; locale: string }>({ currency: 'IRT', locale: 'fa' })
export const useMoney = () => useContext(MoneyContext)

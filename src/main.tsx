import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'
import { loadCmsMenu } from './cms/client'
import { MoneyContext } from './cms/money-context'
import { drinks } from './menu'

async function start() {
  const cms = await loadCmsMenu()
  const catalog = cms?.drinks ?? drinks
  const currency = cms?.site.store.currency ?? 'IRT'
  const locale = cms?.site.defaultLocale ?? 'fa'
  const cartKey = cms ? `daneh.cart.cms.${cms.site.slug}.v1` : undefined
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <MoneyContext.Provider value={{ currency, locale }}>
        <App catalog={catalog} cartKey={cartKey} currency={currency} isCms={!!cms} />
      </MoneyContext.Provider>
    </StrictMode>,
  )
}
void start()

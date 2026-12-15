export const CURRENCIES = [
  { code: 'PHP', label: 'PHP (₱) - Philippine Peso', locale: 'en-PH' },
  { code: 'USD', label: 'USD ($) - United States Dollar', locale: 'en-US' },
  { code: 'JPY', label: 'JPY (¥) - Japanese Yen', locale: 'ja-JP' },
  { code: 'EUR', label: 'EUR (€) - Euro', locale: 'de-DE' },
  { code: 'GBP', label: 'GBP (£) - British Pound', locale: 'en-GB' },
  { code: 'QAR', label: 'QAR (ر.ق) - Qatari Riyal', locale: 'ar-QA-u-nu-latn' },
] as const

export type CurrencyCode = (typeof CURRENCIES)[number]['code']

const STORAGE_KEY = 'plutus:currency'
export const CURRENCY_CHANGED_EVENT = 'plutus:currency-changed'

const formatters = new Map<string, Intl.NumberFormat>()

function currencyMeta(code: string) {
  return CURRENCIES.find(item => item.code === code) ?? CURRENCIES[0]
}

export function getCurrencyCode(): CurrencyCode {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)

    if (stored && CURRENCIES.some(item => item.code === stored)) {
      return stored as CurrencyCode
    }
  } catch {
    // Ignore storage failures (private mode, quota).
  }

  return 'PHP'
}

export function setCurrencyCode(code: CurrencyCode) {
  try {
    localStorage.setItem(STORAGE_KEY, code)
  } catch {
    // Ignore storage failures (private mode, quota).
  }

  window.dispatchEvent(new Event(CURRENCY_CHANGED_EVENT))
}

function getFormatter() {
  const { code, locale } = currencyMeta(getCurrencyCode())
  const key = `${locale}:${code}`
  let formatter = formatters.get(key)

  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: code,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
    formatters.set(key, formatter)
  }

  return formatter
}

export function getCurrencySymbol(): string {
  const parts = getFormatter().formatToParts(0)
  return parts.find(part => part.type === 'currency')?.value ?? getCurrencyCode()
}

export function formatCurrency(value: number): string {
  return getFormatter().format(value)
}

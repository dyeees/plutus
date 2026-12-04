const PHP = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export const formatMoney = (value: number) => PHP.format(value)

export function formatDate(value: unknown): string {
  if (!value) return '—'

  const iso =
    typeof value === 'string'
      ? value.slice(0, 10)
      : (value as Date).toISOString().slice(0, 10)

  const [year, month, day] = iso.split('-')

  if (!year || !month || !day) return String(value)

  return `${month}-${day}-${year}`
}

export function formatLongDate(value: unknown): string {
  if (!value) return '—'

  const iso =
    typeof value === 'string'
      ? value.slice(0, 10)
      : (value as Date).toISOString().slice(0, 10)

  const [year, month, day] = iso.split('-').map(Number)
  if (!year || !month || !day) return String(value)

  const date = new Date(Date.UTC(year, month - 1, day))
  return date.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

export const formatCategory = {
  Housing: { label: 'Housing', color: '#C8860A', bg: 'rgba(200, 134, 10, 0.10)', border: 'rgba(200, 134, 10, 0.25)' },
  Utilities: { label: 'Utilities', color: '#0284C7', bg: 'rgba(2, 132, 199, 0.10)', border: 'rgba(2, 132, 199, 0.25)' },
  Subscriptions: { label: 'Subscriptions', color: '#7C3AED', bg: 'rgba(124, 58, 237, 0.10)', border: 'rgba(124, 58, 237, 0.25)' },
  Loans: { label: 'Loans', color: '#0F766E', bg: 'rgba(15, 118, 110, 0.10)', border: 'rgba(15, 118, 110, 0.25)' },
}

export function isAmountUnset(
  classification?: string | null,
  occurrenceAmount?: number | null,
): boolean {
  return (
    (classification || '').toLowerCase() === 'utilities' &&
    (occurrenceAmount === null || occurrenceAmount === undefined)
  )
}

export function formatAmount(
  amount: number,
  classification?: string | null,
  occurrenceAmount?: number | null,
): string {
  if (isAmountUnset(classification, occurrenceAmount)) return 'Not set'

  return formatMoney(amount)
}

export type RecordStatus = {
  label: 'Upcoming' | 'Pending' | 'Overdue' | 'Settled'
  color: string
}

export function getRecordStatus(
  dueDate: string | undefined | null,
  isPaid: boolean,
): RecordStatus {
  if (isPaid) return { label: 'Settled', color: '#2E7D52' }

  if (!dueDate) return { label: 'Upcoming', color: '#0284C7' }

  const due = new Date(dueDate)
  const today = new Date(new Date().setHours(0, 0, 0, 0))
  const diffDays = Math.ceil((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))

  if (diffDays < 0) return { label: 'Overdue', color: '#C0392B' }
  if (diffDays <= 7) return { label: 'Pending', color: '#C8860A' }

  return { label: 'Upcoming', color: '#0284C7' }
}
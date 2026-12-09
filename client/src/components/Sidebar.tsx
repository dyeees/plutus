import { useEffect, useState } from 'react'
import {
  LayoutDashboard,
  Receipt,
  CalendarDays,
  Sliders,
  Plus,
  AlertTriangle,
} from 'lucide-react'

import { isAmountUnset } from '../lib/format'
import { RECORDS_CHANGED_EVENT } from '../lib/records'
import { cachedBills } from '../services/bills'

const NAV_ITEMS = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'finances', label: 'Finances', icon: Receipt },
  { key: 'calendar', label: 'Calendar', icon: CalendarDays },
  { key: 'settings', label: 'Settings', icon: Sliders },
]

type SidebarProps = {
  activeTab: string
  currentScreen: string
  navigate: (screen: string, params?: { returnTo?: string; record?: any }) => void
  user: {
    name: string
    email: string
  } | null
  signOut: () => void
  isLoggingOut: boolean
}

const isPaid = (bill: any) => bill.status === 'paid'

function Sidebar({ activeTab, currentScreen, navigate, }: SidebarProps) {
  const [bills, setBills] = useState<any[]>(() => cachedBills ?? [])

  useEffect(() => {
    let cancelled = false

    function syncFromCache () {
      if (Array.isArray(cachedBills)) {
        setBills(cachedBills)
      }
    }

    async function loadBills () {
      try {
        const response = await fetch('/api/bills', { credentials: 'include' })

        if (!response.ok) return

        const data = await response.json()

        if (!cancelled && Array.isArray(data)) {
          setBills(data)
        }
      } catch (error) {
        console.error('Sidebar bills fetch failed:', error)
      }
    }

    syncFromCache()

    // Dashboard, Finances, Calendar already fetch bills. Wait for their result
    // instead of firing a duplicate request on the remote database.
    const pageFetchesBills = ['dashboard', 'finances', 'calendar'].includes(currentScreen)

    if (!cachedBills && !pageFetchesBills) {
      loadBills()
    }

    function handleRecordsChanged () {
      if (cachedBills) {
        syncFromCache()
        return
      }

      loadBills()
    }

    window.addEventListener(RECORDS_CHANGED_EVENT, handleRecordsChanged)

    return () => {
      cancelled = true
      window.removeEventListener(RECORDS_CHANGED_EVENT, handleRecordsChanged)
    }
  }, [currentScreen])

  const now = new Date()
  const monthLabel = now
    .toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    .toUpperCase()

  const unsetBills = bills.filter(
    bill => !isPaid(bill) && isAmountUnset(bill.classification, bill.occurrenceAmount),
  )

  const nextUnsetBill = [...unsetBills].sort((a, b) =>
    String(a.dueDate || '').localeCompare(String(b.dueDate || '')),
  )[0]

  const daysUntilDue = nextUnsetBill?.dueDate
    ? Math.ceil(
        (new Date(nextUnsetBill.dueDate).getTime() -
          new Date(new Date().setHours(0, 0, 0, 0)).getTime()) /
          (1000 * 60 * 60 * 24),
      )
    : null

  const dueLabel =
    daysUntilDue === null
      ? 'Due date not set.'
      : daysUntilDue < 0
        ? `Overdue by ${Math.abs(daysUntilDue)} ${Math.abs(daysUntilDue) === 1 ? 'day' : 'days'}.`
        : daysUntilDue === 0
          ? 'Due today.'
          : daysUntilDue === 1
            ? 'Due tomorrow.'
            : `Due in ${daysUntilDue} days.`

  return (
    <aside className="hidden md:flex flex-col w-64 bg-[#386D59] border-r border-black/10 p-5 shrink-0 justify-between">
      <div className="space-y-6">
        {/* Brand */}
        <div className="px-1.5 pt-1">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 border border-[#F6C163]/50 bg-[#285041] flex items-center justify-center text-[#F6C163] font-serif font-medium text-lg tracking-wider rounded-sm shadow-inner">
              <span className="translate-y-0.5">P</span>
            </div>
            <div>
              <h1 className="font-serif font-medium text-xl uppercase tracking-wide text-[#FAF8F2] leading-tight">
                Plutus
              </h1>
              <p className="font-mono text-[9px] tracking-[0.2em] uppercase text-[#A8CABD]">
                Bill Tracker
              </p>
            </div>
          </div>
        </div>

        <div>
          <button
            onClick={() => navigate('add-record')}
            className="w-full group flex items-center justify-between px-3.5 py-2.5 bg-[#2F5C4A] hover:bg-[#285041] border border-white/15 hover:border-[#F6C163]/60 text-[#FAF8F2] font-medium text-xs tracking-wide rounded-sm transition-all duration-150"
          >
            <span className="flex items-center gap-2">
              <Plus className="translate-y-px w-3.5 h-3.5 text-[#F6C163] group-hover:rotate-90 transition-transform duration-200" />
              <span className="text-[13px]">Record Bill</span>
            </span>
          </button>
        </div>

        {/* Sidebar Navigation */}
        <nav className="space-y-1">
          <div className="pt-4 border-t border-white/15 space-y-3 px-1"/>
          {NAV_ITEMS.map(item => {
            const isActive = activeTab === item.key
            const Icon = item.icon
            return (
              <button
                key={item.key}
                onClick={() => navigate(item.key)}
                className={`w-full flex items-center justify-between px-3 py-2 text-[13px] font-medium tracking-wide rounded-sm transition-all duration-150 text-left ${
                  isActive
                    ? 'bg-[#285041] text-[#FAF8F2] border-l-2 border-[#F6C163] pl-2.5 shadow-sm'
                    : 'text-[#C8E0D6] hover:text-[#FAF8F2] hover:bg-[#2F5C4A]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className={`w-4 h-4 ${isActive ? 'text-[#F6C163]' : 'text-[#A8CABD]'}`} />
                  <span>{item.label}</span>
                </span>
              </button>
            )
          })}
        </nav>
      </div>

      {/* Sidebar Footer */}
      <div className="pt-4 border-t border-white/15 space-y-3 px-1">
        {unsetBills.length > 0 && (
          <div className="p-2.5 bg-[#c03a2baf] border border-[#A93226] rounded-sm space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-mono">
              <span className="text-white font-semibold flex items-center gap-1.5 uppercase tracking-wider">
                <AlertTriangle className="w-3 h-3" />
                Amount missing
              </span>
              <span className="text-white font-semibold">
                {unsetBills.length} {unsetBills.length === 1 ? 'bill' : 'bills'}
              </span>
            </div>
            <p className="font-mono text-[11px] leading-snug text-white">
              {unsetBills.map((bill, index) => (
                <span key={`${bill.id}-${bill.occurrenceId ?? 'none'}`}>
                  <button
                    type="button"
                    onClick={() => navigate('record-detail', {
                      record: { ...bill, type: 'bill' },
                      returnTo: activeTab,
                    })}
                    className="underline decoration-dotted underline-offset-2 text-white font-medium hover:decoration-solid transition-colors"
                  >
                    {bill.name}
                  </button>
                  {index < unsetBills.length - 1 ? ', ' : ''}
                </span>
              ))}
              {unsetBills.length === 1 ? ' has' : ' have'} no amount set.
            </p>
            <p className="font-mono text-[10px] leading-snug text-[#FFD9D2]">
              {dueLabel}
            </p>
          </div>
        )}

        <div className="flex items-center justify-between text-[10px] font-mono text-[#A8CABD]">
          <span>{monthLabel}</span>
          <span className="text-[#6FD4A4] flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[#6FD4A4] animate-pulse" />
            CLOUD SYNC
          </span>
        </div>
      </div>
    </aside>
  )
}

export default Sidebar

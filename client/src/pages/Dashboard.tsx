import { useEffect, useState } from 'react'
import { Receipt, Plus, Check, ShieldCheck, ArrowUpRight, AlertTriangle } from "lucide-react";

import { getBills, payBillOccurrence, cachedBills } from '../services/bills'
import { getLoans, payLoanInstallment, cachedLoans } from '../services/loans'
import { formatMoney, formatLongDate, formatCategory, getRecordStatus, formatAmount, isAmountUnset } from '../lib/format'
import type { PaymentProof } from '../lib/payment'
import ProofDialog from '../components/ProofDialog'

type DashboardProps = {
  navigate: (screen: string, params?: { returnTo?: string; record?: any }) => void;
};

export default function Dashboard({ navigate }: DashboardProps) {
  const [bills, setBills] = useState<any[]>(cachedBills ?? [])
  const [loans, setLoans] = useState<any[]>(cachedLoans ?? [])
  const [isLoading, setIsLoading] = useState(!cachedBills || !cachedLoans)
  const [error, setError] = useState('')

  useEffect(() => {
    async function fetchRecords() {
      try {
        const [billData, loanData] = await Promise.all([
          getBills(),
          getLoans(),
        ])

        setBills(billData)
        setLoans(loanData)
      } catch (error) {
        setError(
          error instanceof Error
            ? error.message
            : 'Failed to load records.'
        )
      } finally {
        setIsLoading(false)
      }
    }

    fetchRecords()
  }, [])

  const hasRecords = bills.length > 0 || loans.length > 0

  const records = [
    ...bills.map(b => ({
      amount: Number(b.amount || 0),
      isPaid: b.status === 'paid',
      dueDate: b.dueDate,
      classification: b.classification,
      occurrenceAmount: b.occurrenceAmount,
    })),
    ...loans.map(l => ({
      amount: Number(l.amountDue || (l.totalRepayment / (l.installmentCount || 1)) || 0),
      isPaid: l.status === 'paid',
      dueDate: l.dueDate || l.firstDueDate,
      classification: 'Loans',
      occurrenceAmount: l.amountDue,
    })),
  ]

  const [isSettling, setIsSettling] = useState(false)
  const [pendingSettle, setPendingSettle] = useState<any | null>(null)

  async function handleSettle(item: any, proof: PaymentProof) {
    try {
      setIsSettling(true)
      if (item.type === 'bill') {
        await payBillOccurrence(item.id, item.occurrenceId, proof)
      } else {
        await payLoanInstallment(item.id, item.installmentId, proof)
      }
      const [billData, loanData] = await Promise.all([getBills(), getLoans()])
      setBills(billData)
      setLoans(loanData)
    } catch (err) {
      console.error('Failed to settle bill:', err)
    } finally {
      setIsSettling(false)
    }
  }

  async function confirmSettle(proof: PaymentProof) {
    if (!pendingSettle) return

    await handleSettle(pendingSettle, proof)
    setPendingSettle(null)
  }

  const uniqueLoans = Array.from(
    loans
      .reduce<Map<number, any>>((map, loan) => {
        const current = map.get(loan.id)

        if (!current) {
          map.set(loan.id, loan)
          return map
        }

        const currentUnpaid = current.status !== 'paid'
        const nextUnpaid = loan.status !== 'paid'

        if (nextUnpaid && !currentUnpaid) {
          map.set(loan.id, loan)
          return map
        }

        if (nextUnpaid === currentUnpaid) {
          const currentDate = String(current.dueDate || current.firstDueDate || '')
          const nextDate = String(loan.dueDate || loan.firstDueDate || '')
          if (nextDate < currentDate) map.set(loan.id, loan)
        }

        return map
      }, new Map<number, any>())
      .values(),
  )

  const snapshotRecords = [
    ...bills.map(bill => ({
      key: `bill-${bill.id}-${bill.occurrenceId ?? 'none'}`,
      type: 'bill' as const,
      record: { ...bill, type: 'bill' },
      name: bill.name,
      category: bill.classification || 'Utilities',
      dueDate: bill.dueDate,
      amount: Number(bill.amount || 0),
      occurrenceAmount: bill.occurrenceAmount,
      isPaid: bill.status === 'paid',
    })),
    ...uniqueLoans.map(loan => ({
      key: `loan-${loan.id}`,
      type: 'loan' as const,
      record: {
        ...loan,
        type: 'loan',
        amount: Number(loan.amountDue || 0),
        classification: 'Loans',
      },
      name: loan.name,
      category: 'Loans',
      dueDate: loan.dueDate || loan.firstDueDate,
      amount: Number(loan.amountDue || 0),
      occurrenceAmount: loan.amountDue,
      isPaid: loan.status === 'paid',
    })),
  ]
    .filter(item => !item.isPaid)
    .sort((a, b) => String(a.dueDate || '').localeCompare(String(b.dueDate || '')))

  const now = new Date()
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0)
  const billingCycleLabel = `${now.toLocaleDateString('en-US', { month: 'long' })} 1 - ${monthEnd.getDate()}, ${now.getFullYear()}`
  const cycleRecords = records.filter(record => {
    if (!record.dueDate) return !record.isPaid

    const due = new Date(record.dueDate)
    const dueKey = due.getFullYear() * 12 + due.getMonth()
    const nowKey = now.getFullYear() * 12 + now.getMonth()

    if (record.isPaid) return dueKey === nowKey

    return dueKey <= nowKey
  })

  const cycleAmount = (record: { amount: number; classification?: string; occurrenceAmount?: number | null }) =>
    isAmountUnset(record.classification, record.occurrenceAmount) ? 0 : record.amount

  const totalCommitted = cycleRecords.reduce((sum, r) => sum + cycleAmount(r), 0)
  const settledRecords = cycleRecords.filter(r => r.isPaid)
  const pendingRecords = cycleRecords.filter(r => !r.isPaid)
  const settledAmount = settledRecords.reduce((sum, r) => sum + cycleAmount(r), 0)
  const outstandingAmount = pendingRecords.reduce((sum, r) => sum + cycleAmount(r), 0)
  const percentSettled = totalCommitted > 0 ? Math.round((settledAmount / totalCommitted) * 100) : 0

  const allUnpaid = [
    ...bills.filter(b => b.status !== 'paid').map(b => ({
      ...b,
      type: 'bill',
      amount: Number(b.amount || 0),
      category: b.classification || 'Utilities',
    })),
    ...loans.filter(l => l.status !== 'paid').map(l => ({
      ...l,
      type: 'loan',
      amount: Number(l.amountDue || (l.totalRepayment / (l.installmentCount || 1)) || 0),
      classification: 'Loans',
      category: 'Loans',
      dueDate: l.dueDate || l.firstDueDate,
    })),
  ].sort((a, b) => String(a.dueDate || '').localeCompare(String(b.dueDate || '')))
  const nextBill = allUnpaid[0]

  const nextBillStatus = nextBill ? (() => {
    const diffDays = Math.ceil((new Date(nextBill.dueDate).getTime() - new Date().setHours(0, 0, 0, 0)) / (1000 * 60 * 60 * 24))
    if (diffDays < 0) return { label: `${Math.abs(diffDays)}d Overdue`, isUrgent: true }
    if (diffDays === 0) return { label: 'Due Today', isUrgent: true }
    if (diffDays <= 3) return { label: `Due in ${diffDays}d`, isUrgent: true }
    return { label: `Due in ${diffDays}d`, isUrgent: false }
  })() : null

  const unsetBills = bills.filter(
    bill => bill.status !== 'paid' && isAmountUnset(bill.classification, bill.occurrenceAmount),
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
    <div className="space-y-7">
      {/* Page Header */}
      <div className="flex flex-col-reverse sm:flex-row sm:items-end justify-between gap-1 sm:gap-3 pb-2 border-b border-black/10">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#C8860A]">
              Billing Cycle
            </span>
            <span className="font-mono text-xs text-[#4A6358]">
              {billingCycleLabel}
            </span>
          </div>
          <h2 className="font-serif text-2xl sm:text-3xl font-medium tracking-tight text-[#1E2D26]">
            Monthly Overview
          </h2>
        </div>
      </div>

      {/* Mobile-only amount warning: desktop shows it in the Sidebar footer */}
      {!isLoading && !error && unsetBills.length > 0 && (
        <div className="md:hidden p-3 bg-[#c03a2bdc] border border-[#a9312673] rounded-sm space-y-1.5">
          <div className="flex items-center justify-between text-[10px] font-mono">
            <span className="text-white font-semibold flex items-center gap-1.5 uppercase tracking-wider">
              <AlertTriangle className="w-3 h-3" />
              Amount missing
            </span>
          </div>
          <p className="font-mono text-[11px] leading-snug text-white">
            {unsetBills.map((bill, index) => (
              <span key={`${bill.id}-${bill.occurrenceId ?? 'none'}`}>
                <button
                  type="button"
                  onClick={() => navigate('record-detail', {
                    record: { ...bill, type: 'bill' },
                    returnTo: 'dashboard',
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

      {isLoading && (<p className="text-xs font-mono text-[#4A6358]"> Loading records... </p>)}
      {!isLoading && error && (<p className="text-sm text-red-700"> {error} </p>)}

      {/* Empty State */}
      {!isLoading && !error && !hasRecords && (
        <div className="border border-black/10 bg-[#EFECE4] rounded-sm p-10 text-center space-y-4">
          <div className="w-12 h-12 border border-black/10 bg-[#E8E4DA] text-[#4A6358] rounded-sm flex items-center justify-center mx-auto">
            <Receipt className="w-6 h-6 stroke-[1.5]" />
          </div>
          <div className="max-w-md mx-auto space-y-1.5">
            <h3 className="font-serif text-lg text-[#1E2D26]">No commitments recorded</h3>
            <p className="font-mono text-xs text-[#4A6358] leading-relaxed">
              Your ledger is currently clear. Record your monthly obligations to start tracking due dates.
            </p>
          </div>
          <button
            onClick={() => navigate('add-record', { returnTo: 'dashboard' })}
            className="inline-flex items-center gap-1.5 bg-[#386D59] hover:bg-[#2F5C4A] text-white text-xs font-semibold px-4 py-2 rounded-sm transition-colors"
          >
            <Plus className="w-3.5 h-3.5" /> Record First Bill
          </button>
        </div>
      )}

      {/* Records exist */}
      {!isLoading && !error && hasRecords && (
        <>
        <div className="border border-black/10 bg-[#EFECE4] rounded-sm">
          {/* Mobile: compact rows */}
          <div className="sm:hidden divide-y divide-black/8">
            <div className="px-4 py-2.5 flex items-center justify-between gap-3">
              <span className="font-mono text-[10px] tracking-wider uppercase text-[#4A6358]">
                Total Commitment
              </span>
              <span className="font-mono text-base font-semibold tabular-numbers text-[#1E2D26]">
                {formatMoney(totalCommitted)}
              </span>
            </div>

            <div className="px-4 py-2.5 flex items-center justify-between gap-3">
              <span className="font-mono text-[10px] tracking-wider uppercase text-[#2E7D52] flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#2E7D52]" />
                Settled
                <span className="text-[#7A9488] normal-case">· {percentSettled}%</span>
              </span>
              <span className="font-mono text-base font-semibold tabular-numbers text-[#2E7D52]">
                {formatMoney(settledAmount)}
              </span>
            </div>

            <div className="px-4 py-2.5 flex items-center justify-between gap-3">
              <span className="font-mono text-[10px] tracking-wider uppercase text-[#C8860A] flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#C8860A]" />
                Outstanding
                <span className="text-[#7A9488] normal-case">· {pendingRecords.length} due</span>
              </span>
              <span className="font-mono text-base font-semibold tabular-numbers text-[#1E2D26]">
                {formatMoney(outstandingAmount)}
              </span>
            </div>
          </div>

          {/* Desktop: three cards */}
          <div className="hidden sm:grid sm:grid-cols-3 sm:divide-x divide-black/8">
          {/* Column 1: Total Committed */}
          <div className="p-4 sm:p-5 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-mono tracking-wider uppercase text-[#4A6358]">
              <span>Total Commitment</span>
              <span className="text-[#7A9488]">{cycleRecords.length} bills</span>
            </div>
              <div className="font-mono text-2xl sm:text-3xl font-medium tabular-numbers text-[#1E2D26]">
                {formatMoney(totalCommitted)}
              </div>
            <p className="text-[11px] text-[#7A9488] font-mono">Full monthly obligation</p>
          </div>

          {/* Column 2: Settled to Date */}
          <div className="p-4 sm:p-5 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-mono tracking-wider uppercase text-[#4A6358]">
              <span className="text-[#2E7D52] flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#2E7D52]" />
                Settled
              </span>
                <span className="text-[#2E7D52] font-mono">{percentSettled}%</span>
            </div>
            <div className="font-mono text-2xl sm:text-3xl font-medium tabular-numbers text-[#2E7D52]">
              {formatMoney(settledAmount)}
            </div>
            <div className="flex items-center justify-between text-[11px] text-[#7A9488] font-mono">
              <span>{settledRecords.length} cleared</span>
              <span>{pendingRecords.length} pending</span>
            </div>
          </div>

          {/* Column 3: Remaining Outflow */}
          <div className="p-4 sm:p-5 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-mono tracking-wider uppercase text-[#4A6358]">
              <span className="text-[#C8860A] flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#C8860A]" />
                Outstanding
              </span>
                <span className="text-[#C8860A] font-mono">{pendingRecords.length} due</span>
            </div>
            <div className="font-mono text-2xl sm:text-3xl font-medium tabular-numbers text-[#1E2D26]">
              {formatMoney(outstandingAmount)}
            </div>
            <p className="text-[11px] text-[#7A9488] font-mono">Remaining unpaid balance</p>
          </div>
          </div>
        </div>
        
          {nextBill ? (
            <div className="relative border border-[#C8860A]/30 bg-linear-to-r from-[#FDF8F0] to-[#FAF5E8] rounded-sm p-4 sm:p-6 shadow-sm overflow-hidden">
              <div className="absolute top-0 right-0 w-24 h-24 pointer-events-none overflow-hidden opacity-10">
                <div className="rotate-45 transform origin-bottom-left translate-x-8 -translate-y-4 font-mono text-[10px] tracking-widest text-[#C8860A] uppercase border-b border-[#C8860A] py-1 text-center">
                  PAYMENT SLIP
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-5">
                <div className="space-y-1.5 sm:space-y-2">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="font-mono text-[10px] tracking-wider uppercase px-2 py-0.5 rounded-xs bg-[#C8860A]/12 text-[#C8860A] border border-[#C8860A]/30 font-medium">
                      Next Due Obligation
                    </span>
                    {nextBillStatus && (
                      <span
                        className={`font-mono text-xs px-2 py-0.5 rounded-xs ${
                          nextBillStatus.isUrgent
                            ? 'bg-[#C0392B]/10 text-[#C0392B] border border-[#C0392B]/30'
                            : 'bg-[#EFECE4] text-[#4A6358] border border-black/10'
                        }`}
                      >
                        {nextBillStatus.label}
                      </span>
                    )}
                    <span className="font-mono text-xs text-[#7A9488]">
                      Due {formatLongDate(nextBill.dueDate)}
                    </span>
                  </div>

                  <div>
                    <h3
                      onClick={() => navigate('record-detail', { record: nextBill, returnTo: 'dashboard' })}
                      className="font-serif text-lg sm:text-2xl text-[#1E2D26] hover:text-[#C8860A] transition-colors cursor-pointer"
                    >
                      {nextBill.name}     
                    </h3>
                    <p className="text-xs text-[#4A6358] mt-0.5 font-mono">
                      Category: <span className="text-[#1E2D26]">{nextBill.category}</span> · Recurrence: {nextBill.recurrence}
                      {nextBill.notes && <span className="text-[#7A9488] hidden sm:inline"> — {nextBill.notes}</span>}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-4 sm:gap-5 border-t sm:border-t-0 pt-3 sm:pt-0 border-black/10">
                  <div className="text-left sm:text-right">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#7A9488] block">
                      Amount Due
                    </span>
                    <span className="font-mono text-xl sm:text-3xl font-semibold tabular-numbers text-[#1E2D26]">
                      {formatAmount(nextBill.amount, nextBill.category, nextBill.occurrenceAmount)}
                    </span>
                  </div>

                  <button
                    disabled={isSettling}
                    onClick={() => setPendingSettle(nextBill)}
                    className="bg-[#386D59] hover:bg-[#2F5C4A] active:bg-[#285041] disabled:opacity-50 text-white font-semibold text-xs tracking-wide px-4 py-2.5 rounded-sm flex items-center gap-1.5 shadow-sm transition-all duration-150 shrink-0"
                  >
                    <Check className="w-4 h-4 stroke-[2.5]" />
                    <span>{isSettling ? 'Settling...' : 'Settle Bill'}</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="border border-[#2E7D52]/30 bg-[#2E7D52]/10 rounded-sm p-4 sm:p-5 flex items-center gap-3.5 text-[#2E7D52]">
              <ShieldCheck className="w-5 h-5 shrink-0" />
              <div className="text-xs font-mono">
                <span className="font-semibold block text-sm text-[#1E2D26]">Ledger Balanced &amp; Fully Settled</span>
                <span className="text-[#4A6358]">
                  All recorded obligations have been cleared. No outstanding liabilities remain.
                </span>     
              </div>
            </div>
          )}
        </>
      )}

      {/* Snapshot */}
      {!isLoading && !error && hasRecords && (
      <div className="border border-black/10 bg-[#EFECE4] rounded-sm divide-y divide-black/8">
        <div className="p-4 sm:p-5 flex items-center justify-between">
          <div>
            <h3 className="font-serif text-lg font-medium text-[#1E2D26]">Ledger Snapshot</h3>
            <p className="text-xs text-[#4A6358] font-mono">Upcoming schedules</p>
          </div>
          <button
            onClick={() => navigate('finances')}
            className="text-xs font-mono text-[#C8860A] hover:underline flex items-center gap-1 transition-colors"
          >
            <span>View All Records</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="divide-y divide-black/5">
          {snapshotRecords.slice(0, 3).map(item => {
            const catConfig =
              formatCategory[item.category as keyof typeof formatCategory] ??
              formatCategory.Utilities
            const status = getRecordStatus(item.dueDate, item.isPaid)
            return (
              <div
                key={item.key}
                className="p-3.5 sm:px-5 flex items-center justify-between gap-3 hover:bg-[#E8E4DA] transition-colors group cursor-pointer"
                onClick={() => navigate('record-detail', { record: item.record, returnTo: 'dashboard' })}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium text-[#1E2D26] group-hover:text-[#C8860A] transition-colors truncate">
                        {item.name}
                      </p>
                      <span
                        className="font-mono text-[10px] px-2 py-0.2 rounded-xs border"
                        style={{
                          color: catConfig.color,
                          backgroundColor: catConfig.bg,
                          borderColor: catConfig.border,
                        }}
                      >
                        {item.category}
                      </span>
                    </div>
                    <p className="text-xs text-[#7A9488] font-mono mt-0.5">
                      Due {item.dueDate}
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0 flex items-center gap-4">
                  <div>
                    <div className="font-mono text-sm sm:text-base font-semibold tabular-numbers text-[#1E2D26]">
                      {formatAmount(item.amount, item.category, item.occurrenceAmount)}
                    </div>
                    <span
                      className="font-mono text-[10px] uppercase tracking-wider inline-block"
                      style={{ color: status.color }}
                    >
                      {status.label}
                    </span>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-[#7A9488] group-hover:text-[#1E2D26] transition-colors hidden sm:block" />
                </div>
              </div>
            )
          })}
        </div>
      </div>
      )}
      <ProofDialog
        open={Boolean(pendingSettle)}
        recordName={pendingSettle?.name}
        onClose={() => setPendingSettle(null)}
        onConfirm={confirmSettle}
        isSubmitting={isSettling}
      />
    </div>
  );
}
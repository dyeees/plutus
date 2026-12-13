import { useState, useMemo, useEffect } from 'react'
import { ChevronLeft, ChevronRight, CalendarIcon, ArrowUpRight, Loader2 } from "lucide-react"
import { getBills, payBillOccurrence, cachedBills } from '../services/bills'
import { getLoans, payLoanInstallment, cachedLoans } from '../services/loans'
import type { PaymentProof } from '../lib/payment'
import ProofDialog from '../components/ProofDialog'

import { formatMoney, formatCategory, getRecordStatus, formatAmount } from '../lib/format'

type CalendarProps = {
  navigate: (screen: string, params?: { returnTo?: string; record?: any }) => void
}

export default function Calendar({ navigate }: CalendarProps) {
  const [bills, setBills] = useState<any[]>(cachedBills ?? [])
  const [loans, setLoans] = useState<any[]>(cachedLoans ?? [])
  
  const [currentDate, setCurrentDate] = useState(new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const [settlingId, setSettlingId] = useState<string | null>(null)
  const [pendingBill, setPendingBill] = useState<any | null>(null)
  const [selectedDay, setSelectedDay] = useState<number | null>(new Date().getDate())
  const year = currentDate.getFullYear()
  const month = currentDate.getMonth()
  const firstDayOfWeek = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const today = new Date().setHours(0, 0, 0, 0)

  function prevMonth() {
    setCurrentDate(new Date(year, month - 1, 1))
    setSelectedDay(null)
  }

  function nextMonth() {
    setCurrentDate(new Date(year, month + 1, 1))
    setSelectedDay(null)
  }

    function setToday() {
    const now = new Date()
    setCurrentDate(new Date(now.getFullYear(), now.getMonth(), 1))
    setSelectedDay(now.getDate())
  }

  async function togglePaid(bill: any, proof?: PaymentProof) {
    const key = `${bill.type}-${bill.id}-${bill.occurrenceId ?? bill.installmentId ?? ''}`
    setSettlingId(key)
    try {
      if (bill.type === 'bill') {
        await payBillOccurrence(bill.id, bill.occurrenceId, proof)
      } else {
        await payLoanInstallment(bill.id, bill.installmentId, proof)
      }
      const [billsData, loansData] = await Promise.all([getBills(), getLoans()])
      setBills(billsData)
      setLoans(loansData)
    } catch (err) {
      console.error('Failed to update status:', err)
    } finally {
      setSettlingId(null)
    }
  }

  function requestTogglePaid(bill: any) {
    if (bill.isPaid) {
      void togglePaid(bill)
      return
    }

    setPendingBill(bill)
  }

  async function confirmTogglePaid(proof: PaymentProof) {
    if (!pendingBill) return

    await togglePaid(pendingBill, proof)
    setPendingBill(null)
  }

  useEffect(() => {
    Promise.all([getBills(), getLoans()])
      .then(([billsData, loansData]) => {
        setBills(billsData)
        setLoans(loansData)
      })
      .catch(err => console.error('Failed to fetch records:', err))
  }, [])

  const safeBills = useMemo(() => [
    ...bills.map(bill => {
      const isPaid = bill.status === 'Settled'
      const isOverdue = !isPaid && bill.dueDate && new Date(bill.dueDate).getTime() < today
      return { ...bill, type: 'bill', isPaid, isOverdue, displayStatus: getRecordStatus(bill.dueDate, isPaid) }
    }),
    ...loans.map(loan => {
      const dueDate = loan.dueDate || loan.firstDueDate
      const isPaid = loan.status === 'Settled'
      const isOverdue = !isPaid && dueDate && new Date(dueDate).getTime() < today
      return {
        ...loan,
        type: 'loan',
        dueDate,
        amount: Number(loan.amountDue || (loan.totalRepayment / (loan.installmentCount || 1))),
        classification: 'Loans',
        isPaid,
        isOverdue,
        displayStatus: getRecordStatus(dueDate, isPaid),
      }
    }),
  ], [bills, loans, today])

  const billsByDay = useMemo(() => {
    const map: Record<number, any[]> = {}
    safeBills.forEach(bill => {
      if (!bill || !bill.dueDate) return
      const parts = String(bill.dueDate).slice(0, 10).split('-')
      if (parts.length < 3) return
      const [bYear, bMonth, bDay] = parts.map(Number)
      if (bYear !== year || bMonth - 1 !== month) return
      if (bDay) {
        if (!map[bDay]) map[bDay] = []
        map[bDay].push(bill)
      }
    })
    return map
  }, [safeBills, year, month])

  const monthTotal = useMemo(() => {
    return Object.values(billsByDay)
      .flat()
      .reduce((acc, b) => acc + Number(b?.amount || 0), 0)
  }, [billsByDay])

  const monthCount = useMemo(
    () => Object.values(billsByDay).flat().length,
    [billsByDay],
  )

  const activeDayBills = selectedDay ? (billsByDay[selectedDay] || []) : []
  const activeDayTotal = activeDayBills.reduce((acc, b) => acc + (b.amount || 0), 0)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-2 border-b border-black/10">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#C8860A]">
              Timeline Register
            </span>
            <span className="font-mono text-xs text-[#4A6358]">
              {monthCount} Scheduled Payment{monthCount === 1 ? '' : 's'}
            </span>
          </div>
          <h2 className="font-serif text-2xl sm:text-3xl font-medium tracking-tight text-[#1E2D26]">
            Obligation Calendar
          </h2>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            onClick={setToday}
            className="font-serif px-2.5 py-1.5 bg-[#EFECE4] hover:bg-[#E8E4DA] border border-black/10 text-sm text-[#4A6358] hover:text-[#1E2D26] rounded-sm transition-colors"
          >
            Current
          </button>
          <div className="flex items-center bg-[#EFECE4] border border-black/10 rounded-sm p-0.5">
            <button
              onClick={prevMonth}
              className="p-1.5 text-[#4A6358] hover:text-[#1E2D26] transition-colors"
              title="Previous Month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-serif font-medium text-xs text-[#1E2D26] px-3 min-w-30 text-center">
              {currentDate.toLocaleString('en-US', { month: 'long' })} {year}
            </span>
            <button
              onClick={nextMonth}
              className="p-1.5 text-[#4A6358] hover:text-[#1E2D26] transition-colors"
              title="Next Month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Calendar Grid */}
        <div className="lg:col-span-2 border border-black/10 bg-[#EFECE4] rounded-sm p-4 sm:p-5 space-y-3">
          {/* Weekday headers */}
          <div className="grid grid-cols-7 gap-1 text-center border-b border-black/8 pb-2">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => (
              <div key={d} className="font-mono text-[10px] tracking-wider uppercase text-[#7A9488]">
                {d}
              </div>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
            {/* Empty cells before start of month */}
            {Array.from({ length: firstDayOfWeek }).map((_, i) => (
              <div
                key={`empty-${i}`}
                className="min-h-12 sm:min-h-21 bg-[#F7F4EE]/60 border border-black/5 rounded-xs"
              />
            ))}

            {/* Days of current month */}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const dayNum = i + 1
              const dayBills = billsByDay[dayNum] || []
              const isSelected = selectedDay === dayNum
              const hasBills = dayBills.length > 0
              const hasOverdue = dayBills.some(b => b.displayStatus.label === 'Overdue')
              const hasPending = dayBills.some(b => b.displayStatus.label === 'Pending')
              const hasUpcoming = dayBills.some(b => b.displayStatus.label === 'Upcoming')
              const daySum = dayBills.reduce((acc, b) => acc + Number(b.amount || 0), 0)

              return (
                <button
                  key={dayNum}
                  onClick={() => setSelectedDay(dayNum)}
                  className={`min-h-12 sm:min-h-21 p-1.5 sm:p-2 rounded-xs text-left border flex flex-col justify-between transition-all duration-150 relative ${
                    isSelected
                      ? 'border-[#C8860A] bg-[#FDF8F0] ring-1 ring-[#C8860A]/30 shadow-sm'
                      : hasBills
                      ? 'border-black/15 bg-white hover:border-black/25 shadow-sm'
                      : 'border-black/8 bg-[#F7F4EE] hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={`font-mono text-xs font-semibold ${
                        isSelected
                          ? 'text-[#C8860A]'
                          : hasBills
                          ? 'text-[#1E2D26]'
                          : 'text-[#7A9488]'
                      }`}
                    >
                      {dayNum}
                    </span>

                    {hasBills && (
                      <span
                        className={`w-2 h-2 rounded-full ${
                          hasOverdue ? 'bg-[#C0392B]' :
                          hasPending ? 'bg-[#C8860A]' :
                          hasUpcoming ? 'bg-[#0284C7]' :
                          'bg-[#2E7D52]'
                        }`}
                        title={
                          hasOverdue ? 'Overdue' :
                          hasPending ? 'Pending' :
                          hasUpcoming ? 'Upcoming' :
                          'Settled'
                        }
                      />
                    )}
                  </div>

                  {hasBills ? (
                    <div className="space-y-0.5 mt-1 hidden sm:block">
                      <div className="font-mono text-[9px] text-[#4A6358] truncate leading-tight">
                        {dayBills.length === 1 ? dayBills[0].name : `${dayBills.length} obligations`}
                      </div>
                      <div className="font-mono text-[10px] font-semibold tabular-numbers text-[#1E2D26] truncate">
                        {formatMoney(daySum)}
                      </div>
                    </div>
                  ) : (
                    <div />
                  )}
                </button>
              )
            })}
          </div>
        </div>

        {/* Day Details */}
        <div className="border border-black/10 bg-[#EFECE4] rounded-sm p-4 sm:p-5 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="border-b border-black/8 pb-3">
              <span className="font-mono text-[10px] tracking-wider uppercase text-[#C8860A] block">
                Selected Date Inspector
              </span>
              <h3 className="font-serif text-xl text-[#1E2D26] mt-0.5">
                {selectedDay
                  ? `${currentDate.toLocaleString('en-US', { month: 'long' })} ${selectedDay}, ${year}`
                  : 'Select a Date'}
              </h3>
              {selectedDay && (
                <p className="font-mono text-xs text-[#4A6358] mt-1">
                  Total Due: <strong className="text-[#1E2D26] tabular-numbers">{formatMoney(activeDayTotal)}</strong>
                </p>
              )}
            </div>

            {selectedDay && activeDayBills.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <CalendarIcon className="w-6 h-6 text-[#7A9488] mx-auto stroke-[1.5]" />
                <p className="text-xs font-mono text-[#4A6358]">
                  No commitments due.
                </p>
                <button
                  onClick={() => navigate('add-record')}
                  className="text-xs font-mono text-[#C8860A] hover:underline inline-block mt-1"
                >
                  + Add bill for this date
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {activeDayBills.map(bill => {
                  const catKey = (bill.classification || 'Housing') as keyof typeof formatCategory
                  const catConfig = formatCategory[catKey] ?? formatCategory.Housing
                  const isSettling = settlingId === `${bill.type}-${bill.id}-${bill.occurrenceId ?? bill.installmentId ?? ''}`
                  const isReverting = isSettling && bill.isPaid
                  return (
                    <div
                      key={bill.id}
                      className={`p-3 bg-white border rounded-sm space-y-2.5 transition-all duration-300 shadow-sm ${
                        isReverting
                          ? 'border-[#C8860A]/60 bg-[#C8860A]/5 ring-1 ring-[#C8860A]/40 scale-[1.01]'
                          : isSettling
                          ? 'border-[#2E7D52]/60 bg-[#2E7D52]/5 ring-1 ring-[#2E7D52]/40 scale-[1.01]'
                          : 'border-black/10 hover:border-black/20'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4
                            onClick={() => navigate('record-detail', { record: bill, returnTo: 'calendar' })}
                            className="font-serif text-base text-[#1E2D26] hover:text-[#C8860A] cursor-pointer transition-colors"
                          >
                            {bill.name}
                          </h4>
                          <span
                            className="font-mono text-[10px] px-1.5 py-0.5 rounded-xs border mt-1 inline-block"
                            style={{
                              color: catConfig.color,
                              backgroundColor: catConfig.bg,
                              borderColor: catConfig.border,
                            }}
                          >
                            {catConfig.label}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="font-mono text-sm font-semibold tabular-numbers text-[#1E2D26] block">
                            {formatAmount(bill.amount, bill.classification, bill.occurrenceAmount)}
                          </span>
                          <span
                            className={`block mt-2.5 font-mono text-[10px] uppercase tracking-wider ${
                              isReverting || isSettling ? 'animate-pulse' : ''
                            }`}
                            style={{
                              color:
                                isReverting
                                  ? '#C8860A'
                                  : isSettling
                                    ? '#2E7D52'
                                    : bill.displayStatus.color,
                            }}
                          >
                            {isSettling ? (bill.isPaid ? 'Reverting' : 'Settling') :
                            bill.displayStatus.label}
                          </span>
                        </div>
                      </div>

                      {bill.notes && (
                        <p className="font-mono text-[11px] text-[#4A6358] bg-[#F7F4EE] p-2 rounded-xs border border-black/8">
                          {bill.notes}
                        </p>
                      )}

                      <div className="flex items-center justify-between pt-2.5 border-t border-black/8">
                        <button
                          onClick={() => navigate('record-detail', { record: bill, returnTo: 'calendar' })}
                          className="text-[11px] font-mono text-[#4A6358] hover:text-[#1E2D26] flex items-center gap-1 transition-colors"
                        >
                          <span>Full Statement</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => requestTogglePaid(bill)}
                          disabled={isSettling}
                          className={`text-[11px] font-mono px-3 py-1 rounded-sm border transition-all duration-300 flex items-center gap-1 ${
                            isReverting
                              ? 'border-[#C8860A]/40 bg-[#C8860A]/15 text-[#C8860A] opacity-90'
                              : isSettling
                              ? 'border-[#2E7D52]/40 bg-[#2E7D52]/15 text-[#2E7D52] opacity-90'
                              : bill.isPaid
                              ? 'border-black/15 bg-[#F7F4EE] text-[#4A6358] hover:text-[#1E2D26]'
                              : 'border-[#2E7D52]/40 bg-[#2E7D52]/10 text-[#2E7D52] hover:bg-[#2E7D52]/20'
                          }`}
                        >
                          {isSettling && <Loader2 className="w-3 h-3 animate-spin" />}
                          <span>{isSettling ? (bill.isPaid ? 'Reverting…' : 'Settling…') : bill.isPaid ? 'Undo' : 'Mark Paid'}</span>
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="pt-4 mt-4 border-t border-black/8 flex items-center justify-between text-xs font-mono text-[#4A6358]">
            <span>MONTHLY TOTAL</span>
            <span className="text-[#1E2D26] font-semibold tabular-numbers">{formatMoney(monthTotal)}</span>
          </div>
        </div>
      </div>

      <ProofDialog
        open={Boolean(pendingBill)}
        recordName={pendingBill?.name}
        onClose={() => setPendingBill(null)}
        onConfirm={confirmTogglePaid}
        isSubmitting={Boolean(settlingId)}
      />
    </div>   
  )
}
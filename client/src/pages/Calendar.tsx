import { useState, useMemo, useEffect } from 'react'
import { ChevronLeft, ChevronRight } from "lucide-react"
import { getBills, cachedBills } from '../services/bills'
import { getLoans, cachedLoans } from '../services/loans'

export default function Calendar() {
  const [bills, setBills] = useState<any[]>(cachedBills ?? [])
  const [loans, setLoans] = useState<any[]>(cachedLoans ?? [])
  
  const [currentDate, setCurrentDate] = useState(new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const [selectedDay, setSelectedDay] = useState<number | null>(new Date().getDate())
  const year = currentDate.getFullYear()
  const month = currentDate.getMonth()
  const firstDayOfWeek = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()

  useEffect(() => {
    Promise.all([getBills(), getLoans()])
      .then(([billsData, loansData]) => {
        setBills(billsData)
        setLoans(loansData)
      })
      .catch(err => console.error('Failed to fetch records:', err))
  }, [])

  const safeBills = useMemo(() => [
    ...bills.map(b => ({ ...b, type: 'bill' })),
    ...loans.map(l => ({
      ...l,
      type: 'loan',
      dueDate: l.dueDate || l.firstDueDate,
      amount: l.amountDue || (l.totalRepayment / (l.installmentCount || 1)),
      classification: 'Loans',
    })),
  ], [bills, loans])

  const billsByDay = useMemo(() => {
    const map = {}
    safeBills.forEach(bill => {
      if (!bill || !bill.dueDate) return
      const parts = bill.dueDate.split('-')
      if (parts.length < 3) return
      const [bYear, bMonth, bDay] = parts.map(Number)
      const day = bDay || bill.dueDay
      if (day) {
        if (!map[day]) map[day] = []
        map[day].push(bill)
      }
    })
    return map
  }, [safeBills])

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
              # Scheduled Payments
            </span>
          </div>
          <h2 className="font-serif text-2xl sm:text-3xl font-medium tracking-tight text-[#1E2D26]">
            Obligation Calendar
          </h2>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            /*onClick={}*/
            className="font-serif px-2.5 py-1.5 bg-[#EFECE4] hover:bg-[#E8E4DA] border border-black/10 text-sm text-[#4A6358] hover:text-[#1E2D26] rounded-sm transition-colors"
          >
            Current
          </button>
          <div className="flex items-center bg-[#EFECE4] border border-black/10 rounded-sm p-0.5">
            <button
              /*onClick={}*/
              className="p-1.5 text-[#4A6358] hover:text-[#1E2D26] transition-colors"
              title="Previous Month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-serif font-medium text-xs text-[#1E2D26] px-3 min-w-30 text-center">
              {currentDate.toLocaleString('en-US', { month: 'long' })} {year}
            </span>
            <button
              /*onClick={}*/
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
          <div className="grid grid-cols-7 gap-1.5">
            {/* Empty cells before start of month */}
            {Array.from({ length: firstDayOfWeek }).map((_, i) => (
              <div
                key={`empty-${i}`}
                className="min-h-18 sm:min-h-21 bg-[#F7F4EE]/60 border border-black/5 rounded-xs"
              />
            ))}

            {/* Days of current month */}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const dayNum = i + 1
              const dayBills = billsByDay[dayNum] || []
              const isSelected = selectedDay === dayNum
              const hasBills = dayBills.length > 0
              const hasUnpaid = dayBills.some(b => !b.isPaid)
              const daySum = dayBills.reduce((acc, b) => acc + (b.amount || 0), 0)

              return (
                <button
                  key={dayNum}
                  onClick={() => setSelectedDay(dayNum)}
                  className={`min-h-18 sm:min-h-21 p-2 rounded-xs text-left border flex flex-col justify-between transition-all duration-150 relative ${
                    isSelected
                      ? 'border-[#C8860A] bg-[#FDF8F0] ring-1 ring-[#C8860A]/30 shadow-sm'
                      : hasBills
                      ? 'border-black/15 bg-white hover:border-black/25 shadow-sm'
                      : 'border-black/8 bg-[#F7F4EE] hover:bg-white'
                  }`}
                >

                </button>
              )
            })}
          </div>
        </div>
      </div>
    </div>   
  )
}
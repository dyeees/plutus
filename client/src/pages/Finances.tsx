import { useState, useRef, useEffect, useCallback } from 'react'
import { Search, X, ChevronRight, Check, Receipt, Plus } from "lucide-react";

import { CLASSIFICATIONS } from './RecordForm'
import Dropdown from '../components/Dropdown';

import { getBills, cachedBills } from '../services/bills'
import { getLoans, cachedLoans } from '../services/loans'
import { formatMoney, formatDate, formatCategory, getRecordStatus, formatAmount, isAmountUnset } from '../lib/format'

type FinancesProps = {
  navigate: (screen: string, params?: { returnTo?: string; record?: any }) => void;
};

const CATEGORY_OPTIONS = ['All Categories', ...CLASSIFICATIONS, 'Loans']
const SORT_OPTIONS = [
  { value: 'due_asc', label: 'Due Date (Earliest)' },
  { value: 'due_desc', label: 'Due Date (Latest)' },
  { value: 'due_unsettled_first', label: 'Unsettled First' },
  { value: 'amount_desc', label: 'Amount (Highest)' },
  { value: 'amount_asc', label: 'Amount (Lowest)' },
  { value: 'name_asc', label: 'Payee Name (A-Z)' },
] as const
const SORT_LABELS = SORT_OPTIONS.map(o => o.label)

export default function Finances({ navigate }: FinancesProps) {
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [sortBy, setSortBy] = useState('due_unsettled_first')
  const [statusFilter, setStatusFilter] = useState('unpaid')
  const searchInputRef = useRef<HTMLInputElement>(null)
  
  const sortLabel = (v: string) => 
    SORT_OPTIONS.find(o => o.value === v)?.label ?? SORT_OPTIONS[0].label

  const sortValue = (label: string) =>
    SORT_OPTIONS.find(o => o.label === label)?.value ?? SORT_OPTIONS[0].value

  const [bills, setBills] = useState<any[]>(cachedBills ?? [])
  const [loans, setLoans] = useState<any[]>(cachedLoans ?? [])

  const fetchRecords = useCallback(async () => {
    try {
      const [billsData, loansData] = await Promise.all([
        getBills(),
        getLoans(),
      ])
      setBills(billsData)
      setLoans(loansData)
    } catch (error) {
      console.error('Failed to fetch records:', error)
    }
  }, [])

  useEffect(() => {
    fetchRecords()
  }, [fetchRecords])

  const today = new Date().setHours(0, 0, 0, 0)
  const records = [
    ...bills.map(bill => {
      const isPaid = bill.status === 'paid'
      const isOverdue = !isPaid && bill.dueDate && new Date(bill.dueDate).getTime() < today
      return {
        ...bill,
        type: 'bill',
        isPaid,
        isOverdue,
        displayStatus: getRecordStatus(bill.dueDate, isPaid),
      }
    }),
    ...loans.map(loan => {
      const isPaid = loan.status === 'paid'
      const isOverdue = !isPaid && loan.dueDate &&
        new Date(loan.dueDate).getTime() < today

      return {
        ...loan,
        type: 'loan',
        amount: Number(loan.amountDue),
        classification: 'Loans',
        isPaid,
        isOverdue,
        displayStatus: getRecordStatus(loan.dueDate, isPaid),
      }
    }),
  ]
  
  const categoryRecords = records.filter(record => {
    if (categoryFilter === 'all') return true
    if (categoryFilter === 'Loans') return record.type === 'loan'
    return record.type === 'bill' &&
      record.classification === categoryFilter
  })

  const searchedRecords = categoryRecords.filter(record =>
    record.name.toLowerCase().includes(search.toLowerCase()) ||
    (record.notes || '').toLowerCase().includes(search.toLowerCase()) ||
    (record.classification || 'Loans').toLowerCase().includes(search.toLowerCase())
  )

  const filterCounts = {
    all: searchedRecords.length,
    unpaid: searchedRecords.filter(record => !record.isPaid).length,
    paid: searchedRecords.filter(record => record.isPaid).length,
  }

  const statusRecords = searchedRecords.filter(record => {
    if (statusFilter === 'unpaid' && record.isPaid) return false
    if (statusFilter === 'paid' && !record.isPaid) return false
    return true
  })

  const sortedRecords = [...statusRecords].sort((a, b) => {
    if (sortBy === 'due_unsettled_first' && a.isPaid !== b.isPaid) {
      return a.isPaid ? 1 : -1
    }

    if (sortBy === 'due_asc' || sortBy === 'due_unsettled_first') {
      return String(a.dueDate || '').localeCompare(String(b.dueDate || ''))
    }
    if (sortBy === 'due_desc') return String(b.dueDate || '').localeCompare(String(a.dueDate || ''))
    if (sortBy === 'amount_desc') return b.amount - a.amount
    if (sortBy === 'amount_asc') return a.amount - b.amount
    if (sortBy === 'name_asc') return a.name.localeCompare(b.name)
    return 0
  })

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col-reverse sm:flex-row sm:items-end justify-between gap-1 sm:gap-3 pb-2 border-b border-black/10">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#C8860A]">
              General Register
            </span>
            <span className="font-mono text-xs text-[#4A6358]">
              {bills.length + loans.length} Total Commitments
            </span>
          </div>
          <h2 className="font-serif text-2xl sm:text-3xl font-medium tracking-tight text-[#1E2D26]">
            Commitments
          </h2>
        </div>
      </div>

      {/* Search & Filter */}
      <div className="border border-black/10 bg-[#EFECE4] rounded-sm p-3 sm:p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3 mb-3.5">
          {/* Search box */}
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-[#7A9488]" />
            <input
              ref={searchInputRef}
              type="text"
              placeholder="Search payees, categories, notes..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full bg-white border border-black/10 rounded-sm pl-9 pr-8 py-2 text-xs font-mono text-[#1E2D26] placeholder-[#7A9488] focus:outline-none focus:border-[#C8860A] transition-colors shadow-sm"
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-2.5 text-[#7A9488] hover:text-[#1E2D26]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Category Dropdown */}
          <div className="flex items-center gap-2">
            <Dropdown
              id="category-filter"
              value={categoryFilter === 'all' ? 'All Categories' : categoryFilter}
              options={CATEGORY_OPTIONS}
              onChange={value =>
                setCategoryFilter(value === 'All Categories' ? 'all' : value)
              }
              className="flex-1 min-w-0 sm:flex-none sm:w-48 [&>button]:gap-2 [&>button]:px-3 [&>button]:py-2 [&>button]:text-xs [&>button>svg]:size-3.5 [&>button>span]:min-w-0 [&>button>span]:truncate [&>ul>li]:px-3 [&>ul>li]:py-1.5 [&>ul>li]:text-xs"
            />

            <Dropdown
              id="sort-by"
              value={sortLabel(sortBy)}
              options={SORT_LABELS}
              onChange={label => setSortBy(sortValue(label))}
              className="flex-1 min-w-0 sm:flex-none sm:w-48 [&>button]:gap-2 [&>button]:px-3 [&>button]:py-2 [&>button]:text-xs [&>button>svg]:size-3.5 [&>button>span]:min-w-0 [&>button>span]:truncate [&>ul>li]:px-3 [&>ul>li]:py-1.5 [&>ul>li]:text-xs"
            />
          </div>
        </div>

        {/* Status Filter Tabs & Summary */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-black/8 text-xs">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-mono text-[10px] text-[#4A6358] uppercase tracking-wider mr-1">
              Filter:
            </span>

            {[
              { id: 'all', label: `All (${filterCounts.all})` },
              { id: 'unpaid', label: `Unpaid (${filterCounts.unpaid})` },
              { id: 'paid', label: `Settled (${filterCounts.paid})` },
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setStatusFilter(tab.id)}
                className={`font-mono text-xs px-2.5 py-1 rounded-sm transition-colors ${
                  statusFilter === tab.id
                    ? 'bg-[#386D59] text-white font-medium'
                    : 'bg-[#E8E4DA] text-[#4A6358] hover:text-[#1E2D26] border border-black/8'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="font-mono text-xs text-[#4A6358] flex items-center gap-1.5">
            <span>Filtered Total:</span>
            <span className="text-[#1E2D26] font-semibold tabular-numbers">
              {formatMoney(sortedRecords.reduce((total, record) => (
                total + (isAmountUnset(record.classification, record.occurrenceAmount) ? 0 : Number(record.amount))
              ), 0))}
            </span>
          </div>
        </div>
      </div>

      {/* Table */}
      {records.length === 0 ? (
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
      ) : (
        <div className="border border-black/10 bg-[#EFECE4] rounded-sm overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-black/10 bg-[#E2DED4] text-[#4A6358] font-mono uppercase tracking-[0.15em] text-[10px]">
                <th className="py-3 px-4 w-14 hidden sm:table-cell">Status</th>
                <th className="py-3 px-4">Due Date</th>
                <th className="py-3 px-4">Payee / Obligation</th>
                <th className="py-3 px-4 hidden sm:table-cell">Category</th>
                <th className="py-3 px-4 hidden sm:table-cell">Recurrence</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4 text-center hidden sm:table-cell">Audit</th>
              </tr>
            </thead>

            <tbody>
              {sortedRecords.map(record => (
                <tr
                  onClick={() => navigate('record-detail', { record, returnTo: 'finances' })}
                  key={`${record.type}-${record.id}-${record.occurrenceId ?? record.installmentId ?? 0}`}
                  className="border-b border-black/5 hover:bg-[#E8E4DA] transition-colors group cursor-pointer"
                >
                  <td className="py-3.5 px-4 text-center hidden sm:table-cell" onClick={e => e.stopPropagation()}>
                    <div
                      title={record.displayStatus.label}
                      aria-label={record.displayStatus.label}
                      className={`w-4 h-4 mx-auto rounded-xs border flex items-center justify-center ${
                        record.status === 'paid'
                          ? 'bg-[#2E7D52] border-[#2E7D52] text-white'
                          : 'border-black/20 bg-white/50 text-transparent'
                      }`}
                    >
                      <Check className="w-3 h-3 stroke-3" />
                    </div>
                  </td>

                  <td className="py-3.5 px-4 font-mono text-[#4A6358] whitespace-nowrap">
                    {formatDate(record.dueDate)}
                  </td>

                  <td className="py-3.5 px-4">
                    <div className="font-medium text-[#1E2D26]">
                      {record.name}
                    </div>
                    {record.notes && (
                      <div className="text-[11px] text-[#7A9488] font-mono truncate max-w-xs mt-0.5">
                        {record.notes}
                      </div>
                    )}
                  </td>

                  <td className="py-3.5 px-4 hidden sm:table-cell">
                    {(() => {
                      const cat = formatCategory[record.classification as keyof typeof formatCategory]
                      return cat ? (
                        <span
                          style={{ color: cat.color, backgroundColor: cat.bg, borderColor: cat.border }}
                          className="inline-block px-2 py-0.5 text-[11px] font-mono font-medium rounded-xs border"
                        >
                          {cat.label}
                        </span>
                      ) : (
                        <span className="text-[#4A6358]">{record.classification}</span>
                      )
                    })()}
                  </td>

                  <td className="py-3.5 px-4 font-mono text-[#4A6358] whitespace-nowrap hidden sm:table-cell">
                    {record.recurrence}
                  </td>

                  <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-numbers text-sm text-[#1E2D26] whitespace-nowrap">
                    {formatAmount(Number(record.amount), record.classification, record.occurrenceAmount)}
                    <div
                      className="text-[9px] font-mono uppercase tracking-wider mt-0.5"
                      style={{ color: record.displayStatus.color }}
                    >
                      {record.displayStatus.label}
                    </div>
                  </td>

                  <td className="py-3.5 px-4 text-center hidden sm:table-cell">
                    <ChevronRight className="w-4 h-4 text-[#7A9488] mx-auto" />
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-black/12 bg-[#E2DED4] font-mono text-xs hidden sm:table-row">
                <td colSpan={5} className="py-3 px-4 text-[#4A6358] uppercase tracking-wider">
                  Summary Total ({sortedRecords.length} records)
                </td>
                <td className="py-3 px-4 text-right font-mono font-semibold tabular-numbers text-sm text-[#1E2D26]">
                  {formatMoney(sortedRecords.reduce((total, record) => (
                    total + (isAmountUnset(record.classification, record.occurrenceAmount) ? 0 : Number(record.amount || 0))
                  ), 0))}
                </td>
                <td></td>
              </tr>
              <tr className="border-t-2 border-black/12 bg-[#E2DED4] font-mono text-xs sm:hidden">
                <td colSpan={2} className="py-3 px-4 text-[#4A6358] uppercase tracking-wider">
                  Summary Total ({sortedRecords.length} records)
                </td>
                <td className="py-3 px-4 text-right font-mono font-semibold tabular-numbers text-sm text-[#1E2D26]">
                  {formatMoney(sortedRecords.reduce((total, record) => (
                    total + (isAmountUnset(record.classification, record.occurrenceAmount) ? 0 : Number(record.amount || 0))
                  ), 0))}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  )
}
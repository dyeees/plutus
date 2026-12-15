import { useState } from 'react'
import { ArrowLeft, Receipt, Landmark, Calculator, Check, Lock } from 'lucide-react'

import Dropdown from '../components/Dropdown'
import { CLASSIFICATIONS } from './RecordForm'
import { formatMoney, isAmountUnset } from '../lib/format'
import { updateBill, getBills } from '../services/bills'
import { updateLoan, getLoans } from '../services/loans'
import { getCurrencyCode, getCurrencySymbol } from '../lib/currency'

type EditRecordProps = {
  record: any
  onCancel: () => void
  onSaved?: (updatedRecord?: any) => void
}

const RECURRENCES = [
  'One-time',
  'Monthly',
  'Bi-weekly',
  'Weekly',
  'Quarterly',
  'Semiannual',
  'Annually',
]

function toInputDate(value: unknown): string {
  if (!value) return new Date().toLocaleDateString('en-CA')
  if (typeof value === 'string') return value.slice(0, 10)
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  return new Date().toLocaleDateString('en-CA')
}

export default function EditRecord({ record, onCancel, onSaved }: EditRecordProps) {
  const isLoan = record?.type === 'loan'

  const [name, setName] = useState(record?.name ?? '')
  const [amount, setAmount] = useState(
    !isLoan && isAmountUnset(record?.classification, record?.occurrenceAmount)
      ? ''
      : record?.amount !== undefined && record?.amount !== null
        ? String(record.amount)
        : ''
  )
  const [loanAmount, setLoanAmount] = useState(
    record?.principalAmount !== undefined && record?.principalAmount !== null
      ? String(record.principalAmount)
      : record?.amount !== undefined && record?.amount !== null
        ? String(record.amount)
        : ''
  )
  const [interestRate, setInterestRate] = useState(
    record?.interestRate !== undefined && record?.interestRate !== null
      ? String(record.interestRate)
      : '0'
  )
  const [durationMonths, setDurationMonths] = useState(
    record?.durationMonths !== undefined && record?.durationMonths !== null
      ? String(record.durationMonths)
      : '1'
  )
  const [classification, setClassification] = useState(
    CLASSIFICATIONS.includes(record?.classification) ? record.classification : 'Utilities'
  )
  const [dueDate, setDueDate] = useState(
    toInputDate(isLoan ? record?.firstDueDate || record?.dueDate : record?.dueDate)
  )
  const [recurrence, setRecurrence] = useState(
    RECURRENCES.includes(record?.recurrence) ? record.recurrence : 'Monthly'
  )
  const [notes, setNotes] = useState(record?.notes ?? '')
  const [error, setError] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  if (!record) {
    return (
      <div className="max-w-xl mx-auto border border-black/10 bg-[#EFECE4] rounded-sm p-8 text-center space-y-3">
        <p className="font-serif text-lg text-[#1E2D26]">No entry selected</p>
        <p className="font-mono text-xs text-[#4A6358]">
          Select a bill or loan from Finances to edit its details.
        </p>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-mono text-[#4A6358] hover:text-[#1E2D26] border border-black/10 bg-[#E8E4DA] hover:bg-[#E2DED4] rounded-sm transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Go Back</span>
        </button>
      </div>
    )
  }

  const months = Number(durationMonths) || 0
  const installmentCount =
    ({
      'One-time': 1,
      Monthly: months,
      'Bi-weekly': Math.ceil(months * 2),
      Weekly: Math.ceil(months * 4),
      Quarterly: Math.ceil(months / 3),
      Semiannual: Math.ceil(months / 6),
      Annually: Math.ceil(months / 12),
    } as Record<string, number>)[recurrence] ?? 0

  const totalInterest = Number(loanAmount) * (Number(interestRate) / 100) * months
  const totalRepayment = Number(loanAmount) + totalInterest
  const installmentAmount = installmentCount > 0 ? totalRepayment / installmentCount : 0

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    try {
      setIsSaving(true)
      setError('')

      const updated = isLoan
        ? {
            ...record,
            name: name.trim(),
            principalAmount: Number(loanAmount),
            interestRate: Number(interestRate),
            durationMonths: Number(durationMonths),
            totalInterest,
            totalRepayment,
            installmentCount,
            amount: installmentAmount,
            firstDueDate: dueDate,
            dueDate,
            recurrence,
            notes,
          }
        : {
            ...record,
            name: name.trim(),
            amount: Number(amount),
            // Keep the open occurrence in sync so the saved record no longer
            // renders as "Not set" before the next bills refresh.
            occurrenceAmount: record?.occurrenceId ? Number(amount) : record?.occurrenceAmount,
            classification,
            dueDate,
            recurrence,
            notes,
          }
        
      let savedRecord = updated

      if (isLoan) {
        await updateLoan(record.id, {
          name: name.trim(),
          loanAmount: Number(loanAmount),
          interestRate: Number(interestRate),
          durationMonths: Number(durationMonths),
          dueDate,
          recurrence,
          notes,
        })

        try {
          const freshLoans = await getLoans()
          const fresh = freshLoans.find(loan =>
            loan.id === record.id &&
            (record.installmentId ? loan.installmentId === record.installmentId : true),
          )
          if (fresh) savedRecord = { ...updated, ...fresh, type: 'loan' }
        } catch (refreshError) {
          console.error('Loan refresh after save failed:', refreshError)
        }
      } else {
        await updateBill(record.id, {
          name: name.trim(),
          amount: Number(amount),
          classification,
          dueDate,
          recurrence,
          notes,
        })

        try {
          const freshBills = await getBills()
          const fresh = freshBills.find(bill =>
            bill.id === record.id &&
            (record.occurrenceId ? bill.occurrenceId === record.occurrenceId : true),
          )
          if (fresh) savedRecord = { ...fresh, type: 'bill' }
        } catch (refreshError) {
          console.error('Bill refresh after save failed:', refreshError)
        }
      }

      if (onSaved) {
        onSaved(savedRecord)
      } else {
        onCancel()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update entry.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="max-w-xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-end justify-between border-b border-black/10 pb-3">
        <div>
          <span className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#C8860A]">
            Record Revision
          </span>
          <h2 className="font-serif text-2xl font-medium tracking-tight text-[#1E2D26] mt-0.5">
            Edit Record
          </h2>
        </div>
      </div>

      <div>
        {/* Active Entry Type Tab + Reference ID */}
        <div className="relative z-10 -mb-px flex items-end justify-between">
          <div className="flex items-end">
            <div className="flex items-center gap-2 px-4 py-2.5 text-xs font-mono font-bold rounded-t-sm border border-b-0 bg-[#EFECE4] border-black/10 border-t-2 border-t-[#F6C163] text-[#386D59]">
              {isLoan ? (
                <>
                  <Landmark className="w-3.5 h-3.5 text-[#C8860A]" />
                  <span>Loan Payment</span>
                </>
              ) : (
                <>
                  <Receipt className="w-3.5 h-3.5 text-[#C8860A]" />
                  <span>Regular Bill</span>
                </>
              )}
            </div>
          </div>

          <span className="font-mono text-[10px] text-[#7A9488] pb-2 flex items-center gap-1">
            <Lock className="w-3 h-3" />
            <span>
              {isLoan ? 'LN' : 'BL'}-{String(record.id ?? 0).padStart(4, '0')}
            </span>
          </span>
        </div>

        {/* Form Card */}
        <form
          onSubmit={handleSubmit}
          className="relative border border-black/10 bg-[#EFECE4] rounded-sm rounded-tl-none p-5 sm:p-6 space-y-6 shadow-sm"
        >
          {error && (
            <div className="border border-[#C0392B]/30 bg-[#C0392B]/8 px-3.5 py-2.5 rounded-sm">
              <p className="text-xs text-[#C0392B] font-mono">{error}</p>
            </div>
          )}

          {/* ── Regular Bill Fields ── */}
          {!isLoan && (
            <div className="space-y-4">
              {/* Payment or Obligation Name */}
              <div className="space-y-1.5">
                <label
                  htmlFor="edit-bill-name"
                  className="text-xs font-mono text-[#4A6358] flex items-center justify-between"
                >
                  <span>Payment or Obligation Name</span>
                </label>
                <input
                  id="edit-bill-name"
                  type="text"
                  required
                  placeholder="e.g. Meralco, PLDT Fiber, Apartment Rent"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  className="w-full bg-white border border-black/12 rounded-sm font-mono px-3.5 py-2.5 text-[12px] sm:text-[13px] text-[#1E2D26] placeholder-[#7A9488] focus:outline-none focus:border-[#C8860A] transition-colors shadow-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Amount */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="edit-bill-amount"
                    className="text-xs font-mono text-[#4A6358] flex items-center justify-between"
                  >
                    <span>Total Amount</span>
                    <span className="text-[10px] text-[#7A9488] font-mono mr-1">{getCurrencyCode()}</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-[0.54rem] font-mono text-[#C8860A]">
                      {getCurrencySymbol()}
                    </span>
                    <input
                      id="edit-bill-amount"
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      placeholder="0.00"
                      value={amount}
                      onChange={e => setAmount(e.target.value)}
                      className="w-full bg-white border border-black/12 rounded-sm pl-8 pr-3.5 py-2.5 text-[12px] sm:text-[13px] font-mono font-semibold tabular-numbers text-[#1E2D26] placeholder-[#7A9488] focus:outline-none focus:border-[#C8860A] transition-colors shadow-sm"
                    />
                  </div>
                </div>

                {/* Classification */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="edit-bill-classification"
                    className="text-xs font-mono text-[#4A6358] flex items-center justify-between"
                  >
                    <span>Expense Classification</span>
                  </label>
                  <Dropdown
                    id="edit-bill-classification"
                    value={classification}
                    options={CLASSIFICATIONS}
                    onChange={setClassification}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Due Date */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="edit-bill-due-date"
                    className="text-xs font-mono text-[#4A6358] flex items-center justify-between"
                  >
                    <span>Due Date</span>
                  </label>
                  <input
                    id="edit-bill-due-date"
                    type="date"
                    required
                    value={dueDate}
                    onChange={e => setDueDate(e.target.value)}
                    className="w-full bg-white border border-black/12 rounded-sm px-3.5 py-2.5 text-[12px] sm:text-[13px] font-mono text-[#1E2D26] focus:outline-none focus:border-[#C8860A] transition-colors shadow-sm"
                  />
                </div>

                {/* Recurrence */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="edit-bill-recurrence"
                    className="text-xs font-mono text-[#4A6358] flex items-center justify-between"
                  >
                    <span>Payment Frequency</span>
                  </label>
                  <Dropdown
                    id="edit-bill-recurrence"
                    value={recurrence}
                    options={RECURRENCES}
                    onChange={setRecurrence}
                  />
                </div>
              </div>

              {/* Notes */}
              <div className="space-y-1.5">
                <label
                  htmlFor="edit-bill-notes"
                  className="text-xs font-mono text-[#4A6358] flex items-center justify-between"
                >
                  <span>Payment Notes / Instructions</span>
                  <span className="text-[10px] text-[#7A9488]">Optional</span>
                </label>
                <textarea
                  id="edit-bill-notes"
                  rows={3}
                  placeholder="Account number, portal URL, reference codes, bank details..."
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  className="w-full bg-white border border-black/12 rounded-sm px-3.5 py-2.5 text-[12px] sm:text-[13px] font-mono text-[#1E2D26] placeholder-[#7A9488] focus:outline-none focus:border-[#C8860A] transition-colors leading-relaxed shadow-sm"
                />
              </div>
            </div>
          )}

          {/* ── Loan Payment Fields ── */}
          {isLoan && (
            <div className="space-y-4">
              {/* Loan Name */}
              <div className="space-y-1.5">
                <label
                  htmlFor="edit-loan-name"
                  className="text-xs font-mono text-[#4A6358] flex items-center justify-between"
                >
                  <span>Loan Name</span>
                </label>
                <input
                  id="edit-loan-name"
                  type="text"
                  required
                  placeholder="e.g. Personal Loan — BDO, Car Loan, HDMF"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  className="w-full bg-white border border-black/12 rounded-sm font-mono px-3.5 py-2.5 text-[12px] sm:text-[13px] text-[#1E2D26] placeholder-[#7A9488] focus:outline-none focus:border-[#C8860A] transition-colors shadow-sm"
                />
              </div>

              {/* Loan Amount, Interest Rate, Duration */}
              <div className="grid grid-cols-1 sm:grid-cols-[2.2fr_1fr_1fr] gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="edit-loan-amount"
                    className="text-xs font-mono text-[#4A6358] flex items-center justify-between"
                  >
                    <span>Principal Amount</span>
                    <span className="text-[10px] text-[#7A9488] font-mono mr-1">{getCurrencyCode()}</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-[0.54rem] font-mono text-[#C8860A]">
                      {getCurrencySymbol()}
                    </span>
                    <input
                      id="edit-loan-amount"
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      placeholder="0.00"
                      value={loanAmount}
                      onChange={e => setLoanAmount(e.target.value)}
                      className="w-full bg-white border border-black/12 rounded-sm pl-8 pr-3.5 py-2.5 text-[12px] sm:text-[13px] font-mono font-semibold tabular-numbers text-[#1E2D26] placeholder-[#7A9488] focus:outline-none focus:border-[#C8860A] transition-colors shadow-sm"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="edit-loan-interest"
                    className="text-xs font-mono text-[#4A6358] flex items-center justify-between"
                  >
                    <span>Interest Rate</span>
                  </label>
                  <div className="relative">
                    <input
                      id="edit-loan-interest"
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      placeholder="0.00"
                      value={interestRate}
                      onChange={e => setInterestRate(e.target.value)}
                      className="w-full bg-white border border-black/12 rounded-sm pl-3.5 pr-7 py-2.5 text-[12px] sm:text-[13px] font-mono tabular-numbers text-[#1E2D26] placeholder-[#7A9488] focus:outline-none focus:border-[#C8860A] transition-colors shadow-sm"
                    />
                    <span className="absolute right-3 top-3 font-mono text-xs text-[#7A9488]">
                      %
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="edit-loan-duration"
                    className="text-xs font-mono text-[#4A6358] flex items-center justify-between"
                  >
                    <span>Duration</span>
                  </label>
                  <div className="relative">
                    <input
                      id="edit-loan-duration"
                      type="number"
                      min="1"
                      step="1"
                      required
                      placeholder="1"
                      value={durationMonths}
                      onChange={e => setDurationMonths(e.target.value)}
                      className="w-full bg-white border border-black/12 rounded-sm pl-3.5 pr-12 py-2.5 text-[12px] sm:text-[13px] font-mono tabular-numbers text-[#1E2D26] placeholder-[#7A9488] focus:outline-none focus:border-[#C8860A] transition-colors shadow-sm"
                    />
                    <span className="absolute right-3 top-3 font-mono text-xs text-[#7A9488]">
                      Month(s)
                    </span>
                  </div>
                </div>
              </div>

              {/* First Due Date & Payment Frequency */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="edit-loan-due-date"
                    className="text-xs font-mono text-[#4A6358] flex items-center justify-between"
                  >
                    <span>First Due Date</span>
                  </label>
                  <input
                    id="edit-loan-due-date"
                    type="date"
                    required
                    value={dueDate}
                    onChange={e => setDueDate(e.target.value)}
                    className="w-full bg-white border border-black/12 rounded-sm px-3.5 py-2.5 text-[12px] sm:text-[13px] font-mono text-[#1E2D26] focus:outline-none focus:border-[#C8860A] transition-colors shadow-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="edit-loan-recurrence"
                    className="text-xs font-mono text-[#4A6358] flex items-center justify-between"
                  >
                    <span>Payment Frequency</span>
                  </label>
                  <Dropdown
                    id="edit-loan-recurrence"
                    value={recurrence}
                    options={RECURRENCES}
                    onChange={setRecurrence}
                  />
                </div>
              </div>

              {/* Visual Loan Projection Summary */}
              <div className="rounded-sm overflow-hidden border border-[#386D59]">
                <div className="bg-[#386D59] px-4 py-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Calculator className="w-3.5 h-3.5 text-[#F6C163]" />
                    <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#C8E0D6] font-semibold">
                      Updated Loan Projection
                    </span>
                  </div>
                  <span className="text-[9px] font-mono uppercase tracking-wider text-[#F6C163] opacity-90">
                    {installmentCount} Installment{installmentCount === 1 ? '' : 's'}
                  </span>
                </div>

                <div className="bg-[#F5F2EA] divide-y divide-dashed divide-black/15">
                  <div className="flex items-center justify-between px-4 py-3 gap-4">
                    <span className="text-[11px] font-mono text-[#4A6358] flex-1">
                      Total Interest
                    </span>
                    <div className="flex-1 border-b border-dotted border-black/15 self-end mb-1" />
                    <span className="font-mono text-sm font-semibold tabular-numbers text-[#1E2D26] shrink-0">
                      {formatMoney(totalInterest)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between px-4 py-3 gap-4">
                    <span className="text-[11px] font-mono text-[#4A6358] flex-1">
                      Total Repayment
                    </span>
                    <div className="flex-1 border-b border-dotted border-black/15 self-end mb-1" />
                    <span className="font-mono text-sm font-semibold tabular-numbers text-[#1E2D26] shrink-0">
                      {formatMoney(totalRepayment)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between px-4 py-3 gap-4 bg-[#386D59]/8">
                    <div className="flex-1">
                      <span className="text-[11px] font-mono text-[#1E2D26] font-medium block">
                        Per Installment
                      </span>
                    </div>
                    <div className="flex-1 border-b border-dotted border-black/15 self-center" />
                    <span className="font-mono text-base font-bold tabular-numbers text-[#386D59] shrink-0">
                      {formatMoney(installmentAmount)}
                    </span>
                  </div>
                </div>

                <div className="bg-[#386D59]/8 border-t border-black/10 px-4 py-2">
                  <p className="text-[9px] font-mono text-[#7A9488]">
                    ※ Figures are recalculated based on the edited terms above.
                  </p>
                </div>
              </div>

              {/* Notes */}
              <div className="space-y-1.5">
                <label
                  htmlFor="edit-loan-notes"
                  className="text-xs font-mono text-[#4A6358] flex items-center justify-between"
                >
                  <span>Payment Notes / Instructions</span>
                  <span className="text-[10px] text-[#7A9488]">Optional</span>
                </label>
                <textarea
                  id="edit-loan-notes"
                  rows={3}
                  placeholder="Account number, portal URL, reference codes, bank details..."
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  className="w-full bg-white border border-black/12 rounded-sm px-3.5 py-2.5 text-[12px] sm:text-[13px] font-mono text-[#1E2D26] placeholder-[#7A9488] focus:outline-none focus:border-[#C8860A] transition-colors leading-relaxed shadow-sm"
                />
              </div>
            </div>
          )}

          {/* Form Actions */}
          <div className="pt-3 border-t border-black/8 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 text-xs font-mono text-[#4A6358] hover:text-[#1E2D26] border border-black/10 bg-[#E8E4DA] hover:bg-[#E2DED4] rounded-sm transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2 bg-[#386D59] hover:bg-[#2F5C4A] active:bg-[#285041] disabled:opacity-60 text-white font-mono text-xs font-semibold rounded-sm transition-colors shadow-sm flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>{isSaving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

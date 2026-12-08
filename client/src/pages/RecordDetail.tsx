import { useState, useEffect, useCallback } from 'react'
import { 
  ArrowLeft, Edit3, Trash2, Repeat, Check, Clock, AlertCircle, 
  Calendar, Layers, FileText, TrendingDown, ShieldCheck, Hash, CreditCard, Paperclip 
} from "lucide-react"

import { formatMoney, formatCategory, formatLongDate, getRecordStatus, formatAmount } from '../lib/format'
import type { PaymentHistoryItem, PaymentProof } from '../lib/payment'
import ProofDialog from '../components/ProofDialog'
import ConfirmDialog from '../components/ConfirmDialog'
import { payBillOccurrence, unpayBillOccurrence, deleteBillOccurrence, deleteBill, getBillPayment, updateBillPayment } from '../services/bills'
import {
  payLoanInstallment,
  unpayLoanInstallment,
  getLoanInstallments,
  getLoanPayments,
  updateLoanPayment,
  deleteLoan,
} from '../services/loans'

const paymentHistoryCache = new Map<string, PaymentHistoryItem[]>()

function getHistoryKey (record: any): string | null {
  if (!record?.id) return null

  if (record.type === 'bill' && record.occurrenceId) {
    return `bill-${record.id}-${record.occurrenceId}`
  }

  if (record.type === 'loan' && record.id) {
    return `loan-${record.id}`
  }

  return null
}

function itemHasProof (item: PaymentHistoryItem): boolean {
  const proof = item.proof

  if (!proof) return false

  const method =
    proof.method && proof.method !== 'Not recorded' ? proof.method : ''

  return !!(method || proof.reference || proof.note || proof.receiptData)
}

export default function RecordDetail({ record, navigate, returnTo }: any) {
  const classification =
    record?.classification || (record?.type === 'loan' ? 'Loans' : 'Housing')
  const categoryKey = classification as keyof typeof formatCategory
  const catConfig = formatCategory[categoryKey] ?? formatCategory.Housing
  const recordAmount = Number(record?.amount ?? record?.amountDue ?? 0)
  
  const [isPaid, setIsPaid] = useState(record?.status === 'paid' || Boolean(record?.isPaid))
  const [isUpdating, setIsUpdating] = useState(false)
  const [showProof, setShowProof] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [historyProof, setHistoryProof] = useState<PaymentHistoryItem | null>(null)
  const [confirmDeletePayment, setConfirmDeletePayment] = useState(false)
  const [installments, setInstallments] = useState<any[] | null>(null)
  const [paymentHistory, setPaymentHistory] = useState<PaymentHistoryItem[]>(() => {
    if (Array.isArray(record?.paymentHistory)) {
      return record.paymentHistory as PaymentHistoryItem[]
    }

    const key = getHistoryKey(record)
    return key ? paymentHistoryCache.get(key) ?? [] : []
  })
  const [isLoadingHistory, setIsLoadingHistory] = useState(() => {
    if (Array.isArray(record?.paymentHistory)) return false

    const key = getHistoryKey(record)
    return key ? !paymentHistoryCache.has(key) : false
  })
  const status = getRecordStatus(record?.dueDate, isPaid)

  const loadInstallments = useCallback(async () => {
    if (record?.type !== 'loan' || !record?.id) return
    try {
      const rows = await getLoanInstallments(record.id)
      setInstallments(rows)
    } catch (error) {
      console.error('Failed to load installments:', error)
    }
  }, [record?.type, record?.id])

  const loadPaymentHistory = useCallback(async () => {
    const key = getHistoryKey(record)

    if (!key) {
      setPaymentHistory([])
      setIsLoadingHistory(false)
      return
    }

    const prefetched = Array.isArray(record?.paymentHistory)
      ? record.paymentHistory as PaymentHistoryItem[]
      : null

    if (prefetched && !paymentHistoryCache.has(key)) {
      paymentHistoryCache.set(key, prefetched)
    }

    const cached = prefetched ?? paymentHistoryCache.get(key)
    if (cached) {
      setPaymentHistory(cached)
    }
    setIsLoadingHistory(!cached)

    try {
      let next: PaymentHistoryItem[] = []

      if (record.type === 'bill') {
        const item = await getBillPayment(record.id, record.occurrenceId)
        next = item ? [item] : []
      } else if (record.type === 'loan') {
        next = await getLoanPayments(record.id)
      }

      paymentHistoryCache.set(key, next)
      setPaymentHistory(next)
    } catch (error) {
      console.error('Failed to load payment history:', error)
    } finally {
      setIsLoadingHistory(false)
    }
  }, [record?.type, record?.id, record?.occurrenceId, record?.installmentId])

  useEffect(() => {
    loadInstallments()
  }, [loadInstallments])

  useEffect(() => {
    loadPaymentHistory()
  }, [loadPaymentHistory])

  const summary = installments?.[0]

  const loan = record?.type === 'loan' ? {
    total: Number(record.installmentCount || installments?.length || 1),
    paid: Number(summary?.paidInstallmentCount ?? record.paidInstallmentCount ?? 0),
    paidAmount: Number(summary?.paidAmount ?? record.paidAmount ?? 0),
    amount: recordAmount,
    totalRepayment: Number(record.totalRepayment || 0),
  } : null

  async function togglePaid(proof?: PaymentProof) {
    const nextStatus = !isPaid
    try {
      setIsUpdating(true)

      if (record?.type === 'bill') {
        if (nextStatus) {
          await payBillOccurrence(record.id, record.occurrenceId, proof)
        } else {
          await unpayBillOccurrence(record.id, record.occurrenceId)
        }
      } else if (nextStatus) {
        await payLoanInstallment(record.id, record.installmentId, proof)
      } else {
        await unpayLoanInstallment(record.id, record.installmentId)
      }

      setIsPaid(nextStatus)

      if (nextStatus && proof) {
        const key = getHistoryKey(record)
        if (key) {
          const optimistic: PaymentHistoryItem = {
            id: `pending-${Date.now()}`,
            date: new Date().toISOString(),
            status: record.type === 'loan' && record.installmentNumber
              ? `Installment ${record.installmentNumber} of ${record.installmentCount}`
              : 'Settled',
            amount: recordAmount,
            proof: {
              method: proof.method,
              reference: proof.reference || undefined,
              note: proof.note || undefined,
            },
          }
          const nextHistory = record.type === 'loan'
            ? [
                ...paymentHistory.filter(
                  item => !String(item.id).startsWith('pending-'),
                ),
                optimistic,
              ]
            : [optimistic]

          paymentHistoryCache.set(key, nextHistory)
          setPaymentHistory(nextHistory)
        }
      }

      await loadInstallments()
      await loadPaymentHistory()
    } catch (error) {
      console.error('Failed to toggle status:', error)
    } finally {
      setIsUpdating(false)
    }
  }

  function requestTogglePaid() {
    if (isPaid) {
      void togglePaid()
      return
    }

    setShowProof(true)
  }

  async function confirmTogglePaid(proof: PaymentProof) {
    await togglePaid(proof)
    setShowProof(false)
  }

  async function saveHistoryProof(proof: PaymentProof) {
    if (!historyProof) return

    try {
      setIsUpdating(true)

      const updated = record?.type === 'bill'
        ? await updateBillPayment(Number(historyProof.id), proof)
        : await updateLoanPayment(Number(historyProof.id), proof)

      const merged: PaymentHistoryItem = {
        ...updated,
        id: historyProof.id,
        date: historyProof.date,
        status: historyProof.status,
        amount: historyProof.amount,
      }

      const key = getHistoryKey(record)
      const next = paymentHistory.map(item =>
        item.id === historyProof.id ? merged : item,
      )

      if (key) paymentHistoryCache.set(key, next)
      setPaymentHistory(next)
      setHistoryProof(null)
    } catch (error) {
      console.error('Failed to update payment proof:', error)
    } finally {
      setIsUpdating(false)
    }
  }

  async function deleteHistoryPayment() {
    if (!historyProof) return

    try {
      setIsUpdating(true)

      if (record?.type === 'bill') {
        await unpayBillOccurrence(record.id, record.occurrenceId)
        setIsPaid(false)
      } else {
        const installmentId = historyProof.installmentId

        if (!installmentId) {
          throw new Error('Missing installment ID.')
        }

        await unpayLoanInstallment(record.id, Number(installmentId))

        if (Number(installmentId) === Number(record.installmentId)) {
          setIsPaid(false)
        }

        await loadInstallments()
      }

      await loadPaymentHistory()
      setHistoryProof(null)
    } catch (error) {
      console.error('Failed to delete payment record:', error)
    } finally {
      setIsUpdating(false)
    }
  }

  async function handleRemove() {
    const isLoan = record?.type === 'loan'

    try {
      setIsUpdating(true)

      if (isLoan) {
        await deleteLoan(record.id)
      } else if (record.occurrenceId) {
        await deleteBillOccurrence(record.id, record.occurrenceId)
      } else {
        await deleteBill(record.id)
      }

      navigate(returnTo === 'dashboard' ? 'dashboard' : returnTo === 'calendar' ? 'calendar' : 'finances')
    } catch (error) {
      console.error('Failed to delete record:', error)
    } finally {
      setIsUpdating(false)
    }
  }

  if (!record) return null

  const backTarget = returnTo === 'dashboard' ? 'dashboard' : returnTo === 'calendar' ? 'calendar' : 'finances'
  const backLabel =
    backTarget === 'dashboard'
      ? 'Return to Dashboard'
      : backTarget === 'calendar'
        ? 'Return to Calendar'
        : 'Return to Finances'

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="flex items-center justify-between border-b border-black/10 pb-3">
        <button
          onClick={() => navigate(backTarget)}
          className="text-xs font-mono text-[#4A6358] hover:text-[#1E2D26] flex items-center gap-1.5 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{backLabel}</span>
        </button>

        <div className="flex items-center gap-2">
          {!isPaid && (
            <button
              onClick={() => navigate('edit-record', { record, returnTo: 'record-detail' })}
              className="text-xs font-mono text-[#1E2D26] hover:text-[#C8860A] px-3 py-1.5 rounded-sm border border-black/10  hover:bg-[#E8E4DA] flex items-center gap-1.5 transition-colors"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit Entry</span>
            </button>
          )}
          {!isPaid && (
            <button
              type="button"
              onClick={() => setShowDeleteConfirm(true)}
              disabled={isUpdating}
              className="text-xs font-mono text-[#C0392B] hover:text-white px-3 py-1.5 rounded-sm border border-[#C0392B]/30 bg-[#C0392B]/8 hover:bg-[#C0392B] flex items-center gap-1.5 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Remove</span>
            </button>
          )}
        </div>
      </div>

      <div className="border border-black/10 bg-[#EFECE4] rounded-sm divide-y divide-black/8 shadow-sm">
        {/* Header Strip */}
        <div className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span
                  className="font-mono text-[10px] px-2 py-0.5 rounded-xs border"
                  style={{
                    color: catConfig.color,
                    backgroundColor: catConfig.bg,
                    borderColor: catConfig.border,
                  }}
                >
                  {catConfig.label}
                </span>
                <span className="font-mono text-xs text-[#4A6358] flex items-center gap-1">
                  <Repeat className="w-3 h-3 text-[#C8860A]" />
                  {record?.recurrence}
                </span>
              </div>
              <h2 className="font-serif text-2xl sm:text-3xl font-medium tracking-tight text-[#1E2D26]">
                {record?.name}
              </h2>
            </div>

            <div className="text-left sm:text-right border-t sm:border-t-0 pt-3 sm:pt-0 border-black/8">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#7A9488] block">
                Total Amount To Pay
              </span>
              <span className="font-mono text-3xl sm:text-4xl font-semibold tabular-numbers text-[#1E2D26]">
                {formatAmount(recordAmount, classification, record?.occurrenceAmount)}
              </span>
            </div>
          </div>
        </div>

        {/* Settlement Status Banner */}
        <div className="p-4 sm:p-5 bg-[#E8E4DA] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div 
              className={`w-9 h-9 rounded-sm border flex items-center justify-center shrink-0 ${
              status.label === 'Settled'
                ? 'bg-[#2E7D52]/12 text-[#2E7D52] border-[#2E7D52]/30' 
                : status.label === 'Overdue'
                  ? 'bg-[#C0392B]/12 text-[#C0392B] border-[#C0392B]/30'  
                  : status.label === 'Upcoming'
                    ? 'bg-[#0284C7]/12 text-[#0284C7] border-[#0284C7]/30'
                    : 'bg-[#C8860A]/12 text-[#C8860A] border-[#C8860A]/30'
              }`}
            >
              {status.label === 'Settled' ? (
                <Check className="w-5 h-5 stroke-[2.5]" />
              ) : status.label === 'Overdue' ? (
                <AlertCircle className="w-5 h-5 stroke-2" />
              ) : (
                <Clock className="w-5 h-5 stroke-2" />
              )}
            </div>

            <div>
              <div className="font-serif text-base text-[#1E2D26]">
                {status.label}
              </div>
              <p className="font-mono text-xs text-[#4A6358]">
                {status.label === 'Settled'
                  ? `Marked paid on ${formatLongDate(record?.paidAt || record?.dueDate)}`
                  : status.label === 'Overdue'
                    ? `Not paid since ${formatLongDate(record?.dueDate)}`
                    : status.label === 'Upcoming'
                      ? `Payment scheduled for ${formatLongDate(record?.dueDate)}`
                      : `Due ${formatLongDate(record?.dueDate)}`
                }
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isUpdating}
            onClick={requestTogglePaid}
            className={`font-mono text-xs font-semibold px-4 py-2.5 rounded-sm border transition-all duration-150 flex items-center justify-center gap-1.5 shrink-0 ${
              isPaid
                ? 'border-black/15 bg-white text-[#4A6358] hover:text-[#1E2D26] hover:border-black/25'
                : 'border-[#2E7D52] bg-[#2E7D52] text-white hover:bg-[#256645]'
            }`}
          >
            <Check className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>
              {isUpdating ? 'Updating...' : isPaid ? 'Reopen as Unpaid' : 'Settle This Bill'}
            </span>
          </button>
        </div>

        {/* Specifications */}
        <div className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-mono">
          <div className="p-3 bg-white border border-black/10 rounded-xs space-y-1 shadow-sm">
            <span className="text-[#7A9488] block uppercase tracking-wider text-[10px]">
              Due Date / Scheduled Date
            </span>
            <div className="text-sm font-semibold text-[#1E2D26] flex items-center gap-2">
              <Calendar className="w-3.5 h-3.5 text-[#C8860A]" />
              <span>{formatLongDate(record.dueDate)}</span>
            </div>
            <p className="text-[11px] text-[#7A9488]">
              {isPaid 
                ? 'Payment completed' 
                : (() => {
                    const diffDays = Math.ceil((new Date(record.dueDate).getTime() - new Date().setHours(0,0,0,0)) / (1000 * 60 * 60 * 24))
                    if (diffDays < 0) return `${Math.abs(diffDays)} day${Math.abs(diffDays) === 1 ? '' : 's'} past due`
                    if (diffDays === 0) return 'Due today'
                    return `Due in ${diffDays} day${diffDays === 1 ? '' : 's'}`
                  })()}
            </p>
          </div>
          
          <div className="p-3 bg-white border border-black/10 rounded-xs space-y-1 shadow-sm">
            <span className="text-[#7A9488] block uppercase tracking-wider text-[10px]">
              Classification
            </span>
            <div className="text-sm font-semibold text-[#1E2D26] flex items-center gap-2">
              <Layers className="w-3.5 h-3.5 text-[#C8860A]" />
              <span>{classification}</span>
            </div>
            <p className="text-[11px] text-[#7A9488]">Recurrence: {record.recurrence}</p>
          </div>
        </div>

        {/* Loan Installment Progress */}
        {loan && (
          <div className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-[10px] tracking-wider uppercase text-[#7A9488] flex items-center gap-1.5">
                <TrendingDown className="w-3.5 h-3.5 text-[#0F766E]" />
                Loan Installment Tracker
              </span>
              <span
                className={`font-mono text-[10px] px-2 py-0.5 rounded-xs border flex items-center gap-1 ${
                  loan.total - loan.paid === 0
                    ? 'text-[#2E7D52] bg-[#2E7D52]/10 border-[#2E7D52]/25'
                    : 'text-[#C8860A] bg-[#C8860A]/10 border-[#C8860A]/25'
                }`}
              >
                {loan.total - loan.paid === 0 ? (
                  <>
                    <ShieldCheck className="w-3 h-3" />
                    Fully Settled
                  </>
                ) : (
                  <>
                    <AlertCircle className="w-3 h-3" />
                    {loan.total - loan.paid} Remaining
                  </>
                )}
              </span>
            </div>

            <div className="bg-white border border-[#0F766E]/20 rounded-xs p-4 space-y-3 shadow-sm">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-wider text-[#7A9488]">
                    Installments Cleared
                  </div>
                  <div className="font-mono text-2xl font-semibold tabular-numbers text-[#0F766E]">
                    {loan.paid}
                    <span className="text-sm font-normal text-[#7A9488]"> / {loan.total}</span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-[#7A9488]">
                    Remaining Balance
                  </div>
                  <div className="font-mono text-base font-semibold tabular-numbers text-[#1E2D26]">
                    {formatMoney(loan.totalRepayment - loan.paidAmount)}
                  </div>
                </div>
              </div>

              <div className="h-2.5 bg-[#E2DED4] rounded-full overflow-hidden border border-black/5">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    loan.total - loan.paid === 0 ? 'bg-[#2E7D52]' : 'bg-[#0F766E]'
                  }`}
                  style={{ width: `${(loan.paid / loan.total) * 100}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-[10px] font-mono text-[#7A9488]">
                <span>{((loan.paid / loan.total) * 100).toFixed(0)}% complete</span>
                <span>
                  {loan.total - loan.paid === 0
                    ? 'All installments cleared'
                    : `${loan.total - loan.paid} installment(s) of ${formatMoney(loan.amount)} left`}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono text-xs">
              <div className="p-3 bg-[#E8E4DA] border border-black/8 rounded-xs space-y-1">
                <span className="text-[#7A9488] flex uppercase tracking-wider text-[10px] items-center gap-1">
                  <Hash className="w-3 h-3" />
                  Per Installment
                </span>
                <div className="font-semibold tabular-numbers text-[#1E2D26]">
                  {formatMoney(loan.amount)}
                </div>
              </div>

              <div className="p-3 bg-[#E8E4DA] border border-black/8 rounded-xs space-y-1">
                <span className="text-[#7A9488] flex uppercase tracking-wider text-[10px] items-center gap-1">
                  <Check className="w-3 h-3" />
                  Paid to Date
                </span>
                <div className="font-semibold tabular-numbers text-[#2E7D52]">
                  {formatMoney(loan.paidAmount)}
                </div>
              </div>

              <div className="p-3 bg-[#E8E4DA] border border-black/8 rounded-xs space-y-1">
                <span className="text-[#7A9488] flex uppercase tracking-wider text-[10px] items-center gap-1">
                  <Layers className="w-3 h-3" />
                  Total Commitment
                </span>
                <div className="font-semibold tabular-numbers text-[#1E2D26]">
                  {formatMoney(loan.totalRepayment)}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Optional Notes & Instructions */}
        {record.notes && (
          <div className="p-5 sm:p-6 space-y-2">
            <span className="font-mono text-[10px] tracking-wider uppercase text-[#7A9488] flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-[#C8860A]" />
              Payment Notes &amp; Instructions
            </span>
            <p className="font-mono text-xs text-[#1E2D26] bg-white border border-black/10 p-3.5 rounded-xs whitespace-pre-line leading-relaxed shadow-sm">
              {record.notes}
            </p>
          </div>
        )}
      </div>

      {/* Payment Audit History Trail */}
      <div className="border border-black/10 bg-[#EFECE4] rounded-sm divide-y divide-black/8">
        <div className="p-4 sm:p-5 flex items-center justify-between">
          <div>
            <h3 className="font-serif text-lg font-medium text-[#1E2D26]">
              Payment Audit History
            </h3>
            <p className="font-mono text-xs text-[#4A6358]">
              Chronological log of past settlements
            </p>
          </div>
          <span className="font-mono text-[10px] uppercase text-[#7A9488]">
            {isLoadingHistory ? 'Loading…' : `${paymentHistory.length} Records`}
          </span>
        </div>

        {isLoadingHistory ? (
          <div className="p-8 text-center text-xs font-mono text-[#7A9488] animate-pulse">
            Loading payment history...
          </div>
        ) : paymentHistory.length === 0 ? (
          <div className="p-8 text-center text-xs font-mono text-[#4A6358]">
            No historical settlements recorded yet. When marked as paid, transactions will appear here.
          </div>
        ) : (
        <div className="divide-y divide-black/5">
          <div className="px-4 sm:px-5 py-2 bg-[#E8E4DA]/60 flex items-center gap-3 font-mono text-[9px] uppercase tracking-[0.18em] text-[#7A9488]">
            <span className="w-14 sm:w-16 shrink-0">Date</span>
            <span className="flex-1">Entry</span>
            <span className="shrink-0">Amount</span>
          </div>
          
          {paymentHistory.map(item => {
            const proof = item.proof
            const hasProof = itemHasProof(item)
            const historyDate = new Date(item.date)
            const stamp = {
              day: historyDate.toLocaleDateString('en-US', { day: '2-digit' }),
              month: historyDate.toLocaleDateString('en-US', { month: 'short' }),
              year: String(historyDate.getFullYear()),
            }

            return (
              <div
                key={item.id}
                className="px-4 sm:px-5 py-3 text-xs font-mono hover:bg-[#E8E4DA]/60 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="w-14 sm:w-16 shrink-0">
                    <span className="block text-sm font-semibold tabular-numbers text-[#1E2D26] leading-tight">
                      {stamp.day} {stamp.month}
                    </span>
                    <span className="block text-[10px] text-[#7A9488] tracking-wider">
                      {stamp.year}
                    </span>
                  </div>

                  <div className="min-w-0 max-w-[55%]">
                    <span className="block text-[#1E2D26] truncate">{item.status}</span>
                    <span className="text-[10px] text-[#7A9488] flex items-center gap-1.5">
                      <span className={`w-1.5 h-1.5 rounded-full ${hasProof ? 'bg-[#2E7D52]' : 'bg-[#C8860A]/70'}`} />
                      {hasProof ? 'Proof on file' : 'No proof attached'}
                    </span>
                  </div>

                  <div className="hidden sm:block flex-1 border-b border-dotted border-black/25 mb-1" />

                  <div className="ml-auto sm:ml-0 text-right shrink-0">
                    <div className="font-semibold tabular-numbers text-sm text-[#1E2D26]">
                      {formatMoney(item.amount)}
                    </div>
                    <button
                      type="button"
                      onClick={() => setHistoryProof(item)}
                      className="text-[10px] text-[#4A6358] hover:text-[#2E7D52] underline decoration-dotted underline-offset-2 transition-colors"
                    >
                      {hasProof ? 'View proof' : 'Attach proof'}
                    </button>
                  </div>
                </div>

                {hasProof && proof && (
                  <div className="mt-2 ml-17 sm:ml-19 pl-3 border-l border-[#2E7D52]/30 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-[#4A6358]">
                    {proof.method && (
                      <span className="flex items-center gap-1">
                        <CreditCard className="w-3 h-3 text-[#7A9488]" />
                        {proof.method}
                      </span>
                    )}
                    {proof.reference && (
                      <span className="flex items-center gap-1">
                        <Hash className="w-3 h-3 text-[#7A9488]" />
                        Ref {proof.reference}
                      </span>
                    )}
                    {proof.receiptData && (
                      <a
                        href={proof.receiptData}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1 text-[#2E7D52] underline decoration-dotted underline-offset-2 hover:text-[#256645]"
                      >
                        <Paperclip className="w-3 h-3" />
                        Receipt
                      </a>
                    )}
                    {proof.note && (
                      <span className="basis-full text-[#4A6358] whitespace-pre-line leading-relaxed">
                        {proof.note}
                      </span>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
        )}
      </div>

      <ProofDialog
        open={showProof}
        recordName={record?.name}
        onClose={() => setShowProof(false)}
        onConfirm={confirmTogglePaid}
        isSubmitting={isUpdating}
      />

      <ProofDialog
        open={Boolean(historyProof)}
        mode={
          historyProof
            ? itemHasProof(historyProof) ? 'view' : 'edit'
            : undefined
        }
        initialProof={
          historyProof
            ? {
                method: historyProof.proof?.method,
                reference: historyProof.proof?.reference,
                note: historyProof.proof?.note,
                receiptUrl: historyProof.proof?.receiptData,
              }
            : undefined
        }
        onClose={() => setHistoryProof(null)}
        onConfirm={saveHistoryProof}
        onDelete={() => setConfirmDeletePayment(true)}
        isSubmitting={isUpdating}
      />

      <ConfirmDialog
        open={showDeleteConfirm}
        title={record?.type === 'loan' ? 'Delete loan' : 'Delete occurrence'}
        message={
          record?.type === 'loan'
            ? `Delete "${record?.name}" and all its installments? This cannot be undone.`
            : `Delete "${record?.name}"? This cannot be undone.`
        }
        confirmLabel={record?.type === 'loan' ? 'Delete loan' : 'Delete occurrence'}
        isSubmitting={isUpdating}
        onCancel={() => setShowDeleteConfirm(false)}
        onConfirm={async () => {
          await handleRemove()
          setShowDeleteConfirm(false)
        }}
      />

      <ConfirmDialog
        open={confirmDeletePayment}
        title="Delete payment record"
        message={
          record?.type === 'loan'
            ? 'Delete this payment record? The installment will be marked unpaid. This cannot be undone.'
            : 'Delete this payment record? The occurrence will be marked unpaid. This cannot be undone.'
        }
        confirmLabel="Delete payment"
        isSubmitting={isUpdating}
        onCancel={() => setConfirmDeletePayment(false)}
        onConfirm={async () => {
          await deleteHistoryPayment()
          setConfirmDeletePayment(false)
        }}
      />
    </div>
  )
}
import { useEffect, useState, type ChangeEvent } from 'react'
import { X, ShieldCheck, Paperclip, AlertCircle, Pencil, Trash2 } from 'lucide-react'

import Dropdown from './Dropdown'
import type { PaymentProof } from '../lib/payment'

type InitialProof = {
  method?: string
  reference?: string
  note?: string
  receiptUrl?: string
}

type ProofDialogProps = {
  open: boolean
  recordName?: string
  mode?: 'create' | 'view' | 'edit'
  initialProof?: InitialProof
  onClose: () => void
  onConfirm: (proof: PaymentProof) => void
  onDelete?: () => void
  isSubmitting?: boolean
}

const PAYMENT_METHODS = [
  'Not recorded',
  'Bank transfer',
  'Credit card',
  'Debit card',
  'Cash',
  'Check',
  'E-wallet',
  'Auto-debit',
  'Other',
]

const fieldClass =
  'w-full bg-white border border-black/12 rounded-sm px-3.5 py-2.5 text-sm text-[#1E2D26] placeholder-[#7A9488] transition-colors shadow-sm focus:outline-none focus:border-[#C8860A] focus:ring-2 focus:ring-[#C8860A]/20 disabled:cursor-not-allowed disabled:opacity-60'

const labelClass = 'block text-[10px] font-mono uppercase tracking-wider leading-none text-[#7A9488]'

export default function ProofDialog ({
  open,
  mode = 'create',
  initialProof,
  onClose,
  onConfirm,
  onDelete,
  isSubmitting = false,
}: ProofDialogProps) {
  const [method, setMethod] = useState('Not recorded')
  const [reference, setReference] = useState('')
  const [note, setNote] = useState('')
  const [receipt, setReceipt] = useState<File | null>(null)
  const [fileError, setFileError] = useState('')
  const [editing, setEditing] = useState(mode !== 'view')

  useEffect(() => {
    if (!open) return

    setMethod(initialProof?.method || 'Not recorded')
    setReference(initialProof?.reference || '')
    setNote(initialProof?.note || '')
    setReceipt(null)
    setFileError('')
    setEditing(mode !== 'view')
  }, [
    open,
    mode,
    initialProof?.method,
    initialProof?.reference,
    initialProof?.note,
    initialProof?.receiptUrl,
  ])

  if (!open) return null

  const readOnly = !editing
  const existingReceipt = initialProof?.receiptUrl

  function handleReceiptChange (event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null
    event.target.value = ''

    if (!file) {
      setReceipt(null)
      setFileError('')
      return
    }

    if (!file.type.startsWith('image/')) {
      setReceipt(null)
      setFileError('Only image files are allowed.')
      return
    }

    if (file.size > 5 * 1024 * 1024) {
      setReceipt(null)
      setFileError('Image must be 5 MB or smaller.')
      return
    }

    setReceipt(file)
    setFileError('')
  }

  function handleConfirm () {
    onConfirm({ method, reference, note, receipt })
  }

  function handleCancel () {
    if (mode === 'view' && editing) {
      setEditing(false)
      return
    }

    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/40 p-4 overflow-y-auto">
      <div className="w-full max-w-lg my-8 bg-[#EFECE4] border border-black/15 rounded-sm shadow-xl divide-y divide-black/10">
        <div className="p-4 sm:p-5 flex items-start justify-between gap-3">
          <div>
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#C8860A] flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" />
              Payment Evidence
            </span>
            <h3 className="font-serif text-lg text-[#1E2D26] mt-1">Proof of Payment</h3>
            <p className="font-mono text-[11px] text-[#4A6358] mt-0.5">
              {mode === 'view'
                ? 'Saved payment record'
                : mode === 'edit'
                  ? 'Update payment record'
                  : 'Marked Paid'}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#7A9488] hover:text-[#1E2D26] hover:bg-[#E8E4DA] rounded-sm transition-colors"
            aria-label="Close proof dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5.5">
            <div className="space-y-1.5">
              <label className={labelClass} htmlFor="proof-method">Payment method</label>
              <Dropdown
                id="proof-method"
                value={method}
                options={PAYMENT_METHODS}
                onChange={setMethod}
                disabled={readOnly}
                buttonClassName="font-mono text-xs focus:ring-2 focus:ring-[#C8860A]/20"
              />
            </div>

            <div className="space-y-1.5">
              <label className={labelClass} htmlFor="proof-reference">Reference number</label>
              <input
                id="proof-reference"
                type="text"
                value={reference}
                onChange={e => setReference(e.target.value)}
                placeholder="Transaction ID"
                disabled={readOnly}
                className={`${fieldClass} font-mono text-xs`}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className={labelClass} htmlFor="proof-note">Note</label>
            <textarea
              id="proof-note"
              value={note}
              onChange={e => setNote(e.target.value)}
              rows={3}
              placeholder="Confirmation details, payer name, remarks"
              disabled={readOnly}
              className={`${fieldClass} font-mono text-xs resize-y`}
            />
          </div>

          <div className="space-y-1.5">
            <span className={labelClass}>Receipt image</span>

            {existingReceipt && (
              <a
                href={existingReceipt}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2 p-3 bg-white border border-[#2E7D52]/25 rounded-sm text-[#2E7D52] hover:border-[#2E7D52]/50 transition-colors"
              >
                <Paperclip className="w-4 h-4 shrink-0" />
                <span className="font-mono text-[11px] underline decoration-dotted underline-offset-2">
                  View attached receipt
                </span>
              </a>
            )}

            {editing ? (
              <>
                <label className="flex items-center justify-center gap-2 p-4 bg-white border border-dashed border-black/20 rounded-sm cursor-pointer hover:border-[#C8860A]/60 transition-colors">
                  <Paperclip className="w-4 h-4 text-[#7A9488]" />
                  <span className="font-mono text-[11px] text-[#4A6358] truncate max-w-60">
                    {receipt ? receipt.name : existingReceipt ? 'Replace image' : 'Attach image'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleReceiptChange}
                    className="hidden"
                  />
                </label>
                {receipt && (
                  <button
                    type="button"
                    onClick={() => setReceipt(null)}
                    className="font-mono text-[10px] text-[#C0392B] hover:underline"
                  >
                    Remove selected image
                  </button>
                )}
                {fileError && (
                  <p className="font-mono text-[10px] text-[#C0392B] flex items-center gap-1.5">
                    <AlertCircle className="w-3 h-3 shrink-0" />
                    {fileError}
                  </p>
                )}
                <p className="font-mono text-[10px] text-[#7A9488]">
                  Images only, up to 5 MB.
                </p>
              </>
            ) : (
              !existingReceipt && (
                <p className="font-mono text-[11px] text-[#7A9488] p-3 bg-white border border-black/10 rounded-sm">
                  No receipt attached.
                </p>
              )
            )}
          </div>
        </div>

        <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-2">
          {readOnly && onDelete && (
            <button
              type="button"
              onClick={onDelete}
              disabled={isSubmitting}
              className="font-mono text-xs font-semibold px-4 py-2 rounded-sm border border-[#C0392B] bg-[#C0392B] text-white hover:bg-[#A93226] transition-colors flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete
            </button>
          )}

          <div className="flex items-center gap-2 ml-auto">
            {readOnly ? (
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="font-mono text-xs font-semibold px-4 py-2 rounded-sm border border-[#C8860A] bg-[#C8860A] text-white hover:bg-[#B07609] transition-colors flex items-center gap-1.5"
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleCancel}
                  className="font-mono text-xs px-4 py-2 rounded-sm border border-black/15 bg-white text-[#4A6358] hover:text-[#1E2D26] hover:border-black/25 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirm}
                  disabled={isSubmitting}
                  className="font-mono text-xs font-semibold px-4 py-2 rounded-sm border border-[#2E7D52] bg-[#2E7D52] text-white hover:bg-[#256645] transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isSubmitting
                    ? mode === 'create' ? 'Settling...' : 'Saving...'
                    : mode === 'create' ? 'Mark as Settled' : 'Save Changes'}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

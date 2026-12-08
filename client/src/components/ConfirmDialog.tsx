import { AlertTriangle, X } from 'lucide-react'

type ConfirmDialogProps = {
  open: boolean
  title?: string
  message: string
  confirmLabel?: string
  isSubmitting?: boolean
  onCancel: () => void
  onConfirm: () => void
}

export default function ConfirmDialog ({
  open,
  title = 'Delete record',
  message,
  confirmLabel = 'Delete',
  isSubmitting = false,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/40 p-4 overflow-y-auto">
      <div className="w-full max-w-md my-8 bg-[#EFECE4] border border-black/15 rounded-sm shadow-xl divide-y divide-black/10">
        <div className="p-4 sm:p-5 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-sm border border-[#C0392B]/30 bg-[#C0392B]/10 text-[#C0392B] flex items-center justify-center shrink-0 leading-none">
              <AlertTriangle className="w-4 h-4" />
            </span>
            <div>
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#C0392B]">
                Destructive action
              </span>
              <h3 className="font-serif text-lg text-[#1E2D26]">{title}</h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="p-1.5 text-[#7A9488] hover:text-[#1E2D26] hover:bg-[#E8E4DA] rounded-sm transition-colors disabled:opacity-50"
            aria-label="Close confirmation dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5">
          <p className="font-mono text-xs text-[#4A6358] leading-relaxed whitespace-pre-line">
            {message}
          </p>
        </div>

        <div className="p-4 sm:p-5 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="font-mono text-xs px-4 py-2 rounded-sm border border-black/15 bg-white text-[#4A6358] hover:text-[#1E2D26] hover:border-black/25 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isSubmitting}
            className="font-mono text-xs font-semibold px-4 py-2 rounded-sm border border-[#C0392B] bg-[#C0392B] text-white hover:bg-[#A93226] transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isSubmitting ? 'Deleting...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

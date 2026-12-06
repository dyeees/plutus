import { X, ShieldCheck } from 'lucide-react'

type ProofDialogProps = {
  open: boolean
  recordName?: string
  onClose: () => void
  onConfirm: () => void
  isSubmitting?: boolean
}

export default function ProofDialog ({
  open,
  recordName,
  onClose,
  onConfirm,
  isSubmitting = false,
}: ProofDialogProps) {
  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/40 p-4 overflow-y-auto">
      <div className="w-full max-w-md bg-[#EFECE4] border border-black/10 rounded-sm shadow-xl my-auto">
        <div className="flex items-start justify-between gap-4 p-5 border-b border-black/8">
          <div className="space-y-1">
            <span className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#C8860A] flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" />
              Payment Proof
            </span>
            <h2 className="font-serif text-xl text-[#1E2D26]">
              Settle {recordName || 'this record'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#4A6358] hover:text-[#1E2D26] hover:bg-black/5 rounded-sm transition-colors"
            aria-label="Close payment proof dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5">
          <div className="border border-dashed border-black/15 bg-white/60 rounded-sm p-8 text-center">
            <p className="font-mono text-xs text-[#7A9488]">
              Payment proof form goes here.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 p-5 border-t border-black/8">
          <button
            type="button"
            onClick={onClose}
            className="font-mono text-xs px-4 py-2 rounded-sm border border-black/15 bg-white text-[#4A6358] hover:text-[#1E2D26] hover:border-black/25 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isSubmitting}
            className="font-mono text-xs font-semibold px-4 py-2 rounded-sm border border-[#2E7D52] bg-[#2E7D52] text-white hover:bg-[#256645] transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isSubmitting ? 'Settling...' : 'Mark as Settled'}
          </button>
        </div>
      </div>
    </div>
  )
}

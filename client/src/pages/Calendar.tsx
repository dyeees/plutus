import { useState } from 'react'
import { ChevronLeft, ChevronRight } from "lucide-react"

export default function Calendar() {
  const [currentDate, setCurrentDate] = useState(new Date(new Date().getFullYear(), new Date().getMonth(), 1))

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
              {currentDate.toLocaleString('en-US', { month: 'long' })} {currentDate.getFullYear()}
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
    </div>   
  )
}
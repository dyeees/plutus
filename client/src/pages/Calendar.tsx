export default function Calendar() {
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


      </div>
    </div>   
  )
}
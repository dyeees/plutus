import { useState } from 'react'
import { UserRound, ChevronRight, LogOut, LoaderCircle } from 'lucide-react'

type SettingsProps = {
  signOut: () => void
  isLoggingOut: boolean
}

function Settings({ signOut, isLoggingOut }: SettingsProps) {
  const [activeSection, setActiveSection] = useState<string | null>(null)

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Page Header */}
      <div className="border-b border-black/10 pb-3">
        <span className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#C8860A]">
          Settings &amp; Configuration
        </span>
        <h2 className="font-serif text-2xl sm:text-3xl font-medium tracking-tight text-[#1E2D26] mt-0.5">
          Preferences
        </h2>
      </div>

      {/* Settings Sections */}
      {activeSection === null ? (
        <div className="space-y-3">
          {[
          { title: 'Account', description: 'Manage your account information', icon: UserRound },
        ].map(({ title, description, icon: Icon }) => (
          <button
            key={title}
            onClick={() => setActiveSection(title)}
            className="w-full bg-[#EFECE4] border border-[#1E2D26]/10 rounded-sm p-4 flex items-center gap-3 text-left hover:border-[#C8860A]/30 transition-colors"
          >
            <div className="w-10 h-10 rounded-lg flex items-center justify-center">
              <Icon size={22} className="text-[#C8860A]" />
            </div>

            <div className="flex-1">
              <h3 className="font-mono font-semibold uppercase text-sm text-[#1E2D26]">{title}</h3>
              <p className="font-mono text-xs text-[#4A6358]">{description}</p>
            </div>

            <ChevronRight size={18} className="text-[#1E2D26]/40" />
          </button>
        ))}
        </div>
      ) : (
        <div>

        </div>
      )}

      {/* Log Out */}
      {activeSection === null && (
        <div>
          <button
            type="button"
            onClick={signOut}
            disabled={isLoggingOut}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-sm border border-[#C0392B]/30 bg-[#C0392B]/8 text-[#C0392B] hover:bg-[#C0392B] hover:text-white transition-colors font-mono text-xs font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isLoggingOut ? (
              <LoaderCircle className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <LogOut className="w-3.5 h-3.5" />
            )}
            <span>{isLoggingOut ? 'Logging Out...' : 'Log Out'}</span>
          </button>
        </div>
      )}
    </div>
  )
}

export default Settings

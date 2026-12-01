import { useEffect, useState } from 'react'
import { UserRound, ChevronRight, LogOut, LoaderCircle } from 'lucide-react'

import { updateProfile } from '../services/auth'

type SettingsProps = {
  user: { name: string; email: string } | null
  signOut: () => void
  isLoggingOut: boolean
  onUserUpdated: (user: { name: string; email: string }) => void
}

function Settings({ user, signOut, isLoggingOut, onUserUpdated }: SettingsProps) {
  const [activeSection, setActiveSection] = useState<string | null>(null)

  const [name, setName] = useState(user?.name ?? '')
  const [email, setEmail] = useState(user?.email ?? '')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    setName(user?.name ?? '')
    setEmail(user?.email ?? '')
  }, [user?.name, user?.email])

  useEffect(() => {
    function handlePopState() {
      setActiveSection(window.history.state?.settingsSection ?? null)
    }

    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  function openSection(title: string) {
    setActiveSection(title)
    window.history.pushState(
      { screen: 'settings', settingsSection: title },
      '',
      window.location.pathname,
    )
  }

  async function handleAccountSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (newPassword !== confirmPassword) {
      return
    }

    try {
      setIsSaving(true)

      const updated = await updateProfile({
        name: name.trim(),
        email: email.trim(),
        currentPassword: currentPassword || undefined,
        newPassword: newPassword || undefined,
      })

      onUserUpdated(updated)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    } catch (error) {
      console.error('Failed to update account:', error)
    } finally {
      setIsSaving(false)
    }
  }

  const inputClass =
    'w-full bg-white border border-black/12 rounded-sm px-3.5 py-2.5 text-[12px] font-mono text-[#1E2D26] placeholder-[#7A9488] focus:outline-none focus:border-[#C8860A] transition-colors shadow-sm'

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Page Header */}
      <div className="border-b border-black/10 pb-3">
        <span className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#C8860A]">
          {activeSection === 'Account' ? 'Manage your account information' : 'Settings & Configuration'}
        </span>
        <h2 className="font-serif text-2xl sm:text-3xl font-medium tracking-tight text-[#1E2D26] mt-0.5">
          {activeSection === 'Account' ? 'Account' : 'Preferences'}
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
            onClick={() => openSection(title)}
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
        <div className="bg-[#EFECE4] border border-[#1E2D26]/10 rounded-sm p-4 sm:p-5 space-y-4">
          <form onSubmit={handleAccountSubmit}>
            <div className="space-y-1.5">
              <label htmlFor="account-name" className="text-xs font-mono text-[#4A6358]">
                Name
              </label>
              <input
                id="account-name"
                type="text"
                required
                value={name}
                onChange={event => setName(event.target.value)}
                className={inputClass}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="account-email" className="text-xs font-mono text-[#4A6358]">
                Email
              </label>
              <input
                id="account-email"
                type="email"
                required
                value={email}
                onChange={event => setEmail(event.target.value)}
                className={inputClass}
              />
            </div>

            <div className="space-y-3 border-t border-black/8 pt-4">
              <p className="font-mono text-[10px] uppercase tracking-wider text-[#7A9488]">
                Change Password (optional)
              </p>

              <div className="space-y-1.5">
                <label htmlFor="account-current-password" className="text-xs font-mono text-[#4A6358]">
                  Current Password
                </label>
                <input
                  id="account-current-password"
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={event => setCurrentPassword(event.target.value)}
                  placeholder="Required to change email or password"
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="account-new-password" className="text-xs font-mono text-[#4A6358]">
                    New Password
                  </label>
                  <input
                    id="account-new-password"
                    type="password"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={event => setNewPassword(event.target.value)}
                    placeholder="At least 8 characters"
                    className={inputClass}
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="account-confirm-password" className="text-xs font-mono text-[#4A6358]">
                    Confirm New Password
                  </label>
                  <input
                    id="account-confirm-password"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={event => setConfirmPassword(event.target.value)}
                    placeholder="Repeat new password"
                    className={inputClass}
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSaving}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-sm border border-[#386D59] bg-[#386D59] text-white hover:bg-[#2F5C4A] transition-colors font-mono text-xs font-semibold uppercase tracking-wider disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isSaving && <LoaderCircle className="w-3.5 h-3.5 animate-spin" />}
              <span>{isSaving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </form>
        </div>
      )}

      {/* Log Out */}
      {activeSection === null && (
        <div>
          <button
            type="button"
            onClick={signOut}
            disabled={isLoggingOut}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-sm border border-[#C0392B]/30 bg-[#C0392B]/8 text-[#C0392B] hover:bg-[#a12d20] hover:text-white transition-colors font-mono text-xs font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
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

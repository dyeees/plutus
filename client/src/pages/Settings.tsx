import { useEffect, useRef, useState } from 'react'
import { UserRound, ChevronRight, LogOut, LoaderCircle, Pencil, Trash2, Sliders, Bell } from 'lucide-react'

import Dropdown from '../components/Dropdown'
import { CURRENCIES, getCurrencyCode, setCurrencyCode, type CurrencyCode } from '../lib/currency'
import { formatMoney } from '../lib/format'
import { getRemindersEnabled, setRemindersEnabled } from '../lib/notifications'
import { updateProfile, deleteAccount } from '../services/auth'

type SettingsProps = {
  user: { name: string; email: string } | null
  signOut: () => void
  isLoggingOut: boolean
  onUserUpdated: (user: { name: string; email: string }) => void
  onAccountDeleted: () => void
  resetToken: number
}

type EditingField = 'name' | 'email' | 'password' | null

const settingsSections = [
  { title: 'Account', description: 'Manage your account', icon: UserRound },
  { title: 'Preferences', description: 'App defaults', icon: Sliders },
  { title: 'Notifications', description: 'Reminders and alerts', icon: Bell },
]

function Settings({
  user,
  signOut,
  isLoggingOut,
  onUserUpdated,
  onAccountDeleted,
  resetToken,
}: SettingsProps) {
  const [activeSection, setActiveSection] = useState<string | null>(null)
  const [editing, setEditing] = useState<EditingField>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  const [currency, setCurrency] = useState<CurrencyCode>(() => getCurrencyCode())
  const currencyLabels = CURRENCIES.map(item => item.label)
  const currencyLabel =
    CURRENCIES.find(item => item.code === currency)?.label ?? currencyLabels[0]

  function changeCurrency(label: string) {
    const match = CURRENCIES.find(item => item.label === label)
    if (!match) return
    setCurrencyCode(match.code)
    setCurrency(match.code)
  }

  const [remindersEnabled, setReminders] = useState(() => getRemindersEnabled())

  function changeReminders(enabled: boolean) {
    setRemindersEnabled(enabled)
    setReminders(enabled)
  }

  const [nameDraft, setNameDraft] = useState('')
  const [emailDraft, setEmailDraft] = useState('')
  const [emailPassword, setEmailPassword] = useState('')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [deletePassword, setDeletePassword] = useState('')
  const [deleteConfirmText, setDeleteConfirmText] = useState('')
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  useEffect(() => {
    function handlePopState() {
      setActiveSection(window.history.state?.settingsSection ?? null)
    }

    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  const previousResetToken = useRef(resetToken)

  useEffect(() => {
    if (previousResetToken.current === resetToken) return
    previousResetToken.current = resetToken
    setActiveSection(null)
    window.history.replaceState({ screen: 'settings' }, '', window.location.pathname)
  }, [resetToken])

  function openSection(title: string) {
    setActiveSection(title)
    window.history.pushState(
      { screen: 'settings', settingsSection: title },
      '',
      window.location.pathname,
    )
  }

  function resetEditing() {
    setEditing(null)
    setSaveError('')
    setEmailPassword('')
    setCurrentPassword('')
    setNewPassword('')
    setConfirmPassword('')
  }

  async function runUpdate(payload: {
    name?: string
    email?: string
    password?: string
    currentPassword?: string
  }) {
    if (!user) return

    try {
      setIsSaving(true)
      setSaveError('')

      const updated = await updateProfile({
        name: payload.name ?? user.name,
        email: payload.email ?? user.email,
        currentPassword: payload.currentPassword || undefined,
        newPassword: payload.password || undefined,
      })

      onUserUpdated(updated)
      resetEditing()
    } catch (error) {
      console.error('Failed to update account:', error)
      setSaveError(
        error instanceof Error ? error.message : 'Unable to update account.',
      )
    } finally {
      setIsSaving(false)
    }
  }

  function startEditing(field: Exclude<EditingField, null>) {
    if (field === 'name') setNameDraft(user?.name ?? '')
    if (field === 'email') setEmailDraft(user?.email ?? '')
    setSaveError('')
    setEditing(field)
  }

  function saveName() {
    runUpdate({ name: nameDraft.trim() })
  }

  function saveEmail() {
    runUpdate({ email: emailDraft.trim(), currentPassword: emailPassword })
  }

  function savePassword() {
    if (!newPassword || newPassword !== confirmPassword) return
    runUpdate({ currentPassword, password: newPassword })
  }

  async function handleDeleteAccount() {
    if (!deletePassword || deleteConfirmText !== 'DELETE') return

    try {
      setIsDeleting(true)
      setDeleteError('')
      await deleteAccount(deletePassword)
      onAccountDeleted()
    } catch (error) {
      console.error('Failed to delete account:', error)
      setDeleteError(
        error instanceof Error ? error.message : 'Unable to delete account.',
      )
    } finally {
      setIsDeleting(false)
    }
  }

  const inputClass =
    'w-full bg-white border border-black/12 rounded-sm px-3.5 py-2 text-sm text-[#1E2D26] placeholder-[#7A9488] focus:outline-none focus:border-[#C8860A] transition-colors shadow-sm'

  const changeButtonClass =
    'inline-flex items-center gap-1 text-[11px] font-mono uppercase tracking-wider text-[#386D59] hover:text-[#C8860A] hover:underline underline-offset-2 px-1 py-1.5 transition-colors shrink-0'

  const saveButtonClass =
    'inline-flex items-center justify-center gap-1.5 h-8 px-3 text-[11px] font-mono uppercase tracking-wider text-white bg-[#386D59] border border-[#386D59] hover:bg-[#2F5C4A] rounded-sm transition-colors shrink-0 disabled:opacity-60 disabled:cursor-not-allowed'

  const cancelButtonClass =
    'inline-flex items-center justify-center gap-1.5 h-8 px-3 text-[11px] font-mono uppercase tracking-wider text-[#386D59] bg-transparent border border-[#386D59]/40 hover:bg-[#386D59]/10 hover:text-[#2F5C4A] rounded-sm transition-colors shrink-0 disabled:opacity-60 disabled:cursor-not-allowed'

  const deleteButtonClass =
    'inline-flex items-center justify-center gap-1.5 h-8 px-3 text-[11px] font-mono uppercase tracking-wider text-[#A93226] bg-transparent border border-[#C0392B]/30 hover:bg-[#C0392B]/10 hover:border-[#C0392B]/50 rounded-sm transition-colors shrink-0 disabled:opacity-60 disabled:cursor-not-allowed'

  const activeSectionMeta = settingsSections.find(
    section => section.title === activeSection,
  )

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Page Header */}
      <div className="border-b border-black/10 pb-3">
        <span className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#C8860A]">
          {activeSectionMeta ? activeSectionMeta.description : 'Settings & Configuration'}
        </span>
        <h2 className="font-serif text-2xl sm:text-3xl font-medium tracking-tight text-[#1E2D26] mt-0.5">
          {activeSectionMeta ? activeSectionMeta.title : 'Preferences'}
        </h2>
      </div>

      {/* Settings Sections */}
      {activeSection === null ? (
        <div className="space-y-3">
          {settingsSections.map(({ title, description, icon: Icon }) => (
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
      ) : activeSection === 'Preferences' ? (
        <div className="bg-[#EFECE4] border border-[#1E2D26]/10 rounded-sm p-4 sm:p-5 space-y-4">
          <div className="space-y-2">
            <label htmlFor="pref-currency" className="text-xs font-mono text-[#4A6358]">
              Currency
            </label>
            <p className="font-mono text-[11px] text-[#7A9488]">
              Used for every amount in the app. Existing records are not converted.
            </p>
            <Dropdown
              id="pref-currency"
              value={currencyLabel}
              options={currencyLabels}
              onChange={changeCurrency}
              buttonClassName="font-mono text-[12px]"
              optionClassName="text-[12px]"
            />
            <div className="flex items-center justify-between text-xs font-mono text-[#4A6358]">
              <span>Preview</span>
              <span className="text-[#1E2D26] font-semibold tabular-numbers">
                {formatMoney(1234.5)}
              </span>
            </div>
          </div>
        </div>
      ) : activeSection === 'Notifications' ? (
        <div className="bg-[#EFECE4] border border-[#1E2D26]/10 rounded-sm px-4 pb-4 pt-2.5 sm:px-5 sm:pb-5 sm:pt-3 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <label htmlFor="pref-reminders" className="text-xs uppercase font-mono font-bold text-[#1E2D26]">
                Reminders
              </label>
              <p className="font-mono text-xs text-[#4A6358] mt-1">
                Due-date reminders for bills and loans.
              </p>
            </div>
            <button
              id="pref-reminders"
              type="button"
              role="switch"
              aria-checked={remindersEnabled}
              onClick={() => changeReminders(!remindersEnabled)}
              className={`relative mt-1 inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                remindersEnabled
                  ? 'bg-[#386D59] border-[#386D59]'
                  : 'bg-[#1E2D26]/15 border-[#1E2D26]/30'
              }`}
            >
              <span
                className={`absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full shadow-sm transition-all ${
                  remindersEnabled
                    ? 'left-6 bg-white'
                    : 'left-1 bg-white'
                }`}
              />
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-[#EFECE4] border border-[#1E2D26]/10 rounded-sm p-4 sm:p-5 space-y-4">
          {saveError && (
            <div className="border border-[#C0392B]/30 bg-[#C0392B]/8 px-3.5 py-2.5 rounded-sm">
              <p className="text-xs text-[#C0392B] font-mono">{saveError}</p>
            </div>
          )}

          {/* Name */}
          <div className="space-y-2 border-b border-black/8 pb-4">
            {editing === 'name' ? (
              <>
                <label htmlFor="account-name" className="text-xs font-mono text-[#4A6358]">
                  Display Name
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="account-name"
                    type="text"
                    value={nameDraft}
                    onChange={event => setNameDraft(event.target.value)}
                    className={inputClass}
                  />
                  <button
                    type="button"
                    onClick={saveName}
                    disabled={isSaving || !nameDraft.trim()}
                    className={saveButtonClass}
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={resetEditing}
                    disabled={isSaving}
                    className={cancelButtonClass}
                  >
                    Cancel
                  </button>
                </div>
              </>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-[#7A9488]">
                    Display Name
                  </p>
                  <p className="text-sm font-medium text-[#1E2D26] truncate">
                    {user?.name || '—'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => startEditing('name')}
                  className={changeButtonClass}
                >
                  <Pencil className="w-3 h-3" />
                  Edit
                </button>
              </div>
            )}
          </div>

          {/* Email */}
          <div className="space-y-2 border-b border-black/8 pb-4">
            {editing === 'email' ? (
              <>
                <label htmlFor="account-email" className="text-xs font-mono text-[#4A6358]">
                  Email
                </label>
                <input
                  id="account-email"
                  type="email"
                  value={emailDraft}
                  onChange={event => setEmailDraft(event.target.value)}
                  className={inputClass}
                />
                <label htmlFor="account-email-password" className="text-xs font-mono text-[#4A6358]">
                  Current Password
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="account-email-password"
                    type="password"
                    autoComplete="current-password"
                    placeholder="Required to change email"
                    value={emailPassword}
                    onChange={event => setEmailPassword(event.target.value)}
                    className={inputClass}
                  />
                  <button
                    type="button"
                    onClick={saveEmail}
                    disabled={isSaving || !emailDraft.trim() || !emailPassword}
                    className={saveButtonClass}
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={resetEditing}
                    disabled={isSaving}
                    className={cancelButtonClass}
                  >
                    Cancel
                  </button>
                </div>
              </>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-[#7A9488]">
                    Email
                  </p>
                  <p className="text-sm font-medium text-[#1E2D26] truncate">
                    {user?.email || '—'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => startEditing('email')}
                  className={changeButtonClass}
                >
                  <Pencil className="w-3 h-3" />
                  Edit
                </button>
              </div>
            )}
          </div>

          {/* Password */}
          <div className="space-y-2">
            {editing === 'password' ? (
              <>
                <label htmlFor="account-current-password" className="text-xs font-mono text-[#4A6358]">
                  Current Password
                </label>
                <input
                  id="account-current-password"
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={event => setCurrentPassword(event.target.value)}
                  className={inputClass}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label htmlFor="account-new-password" className="text-xs font-mono text-[#4A6358]">
                      New Password
                    </label>
                    <input
                      id="account-new-password"
                      type="password"
                      autoComplete="new-password"
                      placeholder="New password"
                      value={newPassword}
                      onChange={event => setNewPassword(event.target.value)}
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
                      placeholder="Repeat new password"
                      value={confirmPassword}
                      onChange={event => setConfirmPassword(event.target.value)}
                      className={inputClass}
                    />
                  </div>
                </div>

                {newPassword && confirmPassword && newPassword !== confirmPassword && (
                  <p className="font-mono text-xs text-[#C0392B]">Passwords do not match.</p>
                )}

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={resetEditing}
                    disabled={isSaving}
                    className={cancelButtonClass}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={savePassword}
                    disabled={
                      isSaving ||
                      !currentPassword ||
                      !newPassword ||
                      newPassword !== confirmPassword
                    }
                    className={saveButtonClass}
                  >
                    {isSaving && <LoaderCircle className="w-3 h-3 animate-spin inline" />} Save
                  </button>
                </div>
              </>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-[#7A9488]">
                    Password
                  </p>
                  <p className="text-sm font-medium text-[#1E2D26]">••••••••</p>
                </div>
                <button
                  type="button"
                  onClick={() => startEditing('password')}
                  className={changeButtonClass}
                >
                  <Pencil className="w-3 h-3" />
                  Edit
                </button>
              </div>
            )}
          </div>

          {/* Delete Account */}
          <div className="border-t border-black/8 pt-4 space-y-3">
            {showDeleteConfirm ? (
              <>
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-wider text-[#C0392B]">
                    Delete Account
                  </p>
                  <p className="font-mono text-xs text-[#4A6358] mt-1">
                    This permanently removes your account, bills, and loans. This cannot be undone.
                  </p>
                  {deleteError && (
                    <p className="font-mono text-xs text-[#C0392B] mt-2">{deleteError}</p>
                  )}
                </div>

                <label htmlFor="delete-password" className="text-xs font-mono text-[#4A6358]">
                  Current Password
                </label>
                <input
                  id="delete-password"
                  type="password"
                  autoComplete="current-password"
                  value={deletePassword}
                  onChange={event => {
                    setDeletePassword(event.target.value)
                    setDeleteError('')
                  }}
                  className={inputClass}
                />

                <label htmlFor="delete-confirm" className="text-xs font-mono text-[#4A6358]">
                  Type DELETE to confirm
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="delete-confirm"
                    type="text"
                    value={deleteConfirmText}
                    onChange={event => {
                      setDeleteConfirmText(event.target.value)
                      setDeleteError('')
                    }}
                    placeholder="DELETE"
                    className={inputClass}
                  />
                  <button
                    type="button"
                    onClick={handleDeleteAccount}
                    disabled={isDeleting || !deletePassword || deleteConfirmText !== 'DELETE'}
                    className={deleteButtonClass}
                  >
                    {isDeleting && <LoaderCircle className="w-3 h-3 animate-spin" />}
                    Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowDeleteConfirm(false)
                      setDeletePassword('')
                      setDeleteConfirmText('')
                      setDeleteError('')
                    }}
                    disabled={isDeleting}
                    className={cancelButtonClass}
                  >
                    Cancel
                  </button>
                </div>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setDeleteError('')
                  setShowDeleteConfirm(true)
                }}
                className={deleteButtonClass}
              >
                <Trash2 className="w-3 h-3" />
                Delete Account
              </button>
            )}
          </div>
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

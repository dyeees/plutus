const STORAGE_KEY = 'plutus:reminders-enabled'
export const REMINDERS_CHANGED_EVENT = 'plutus:reminders-changed'

export function getRemindersEnabled(): boolean {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored !== null) return stored === 'true'
  } catch {
    // Ignore storage failures (private mode, quota).
  }

  return true
}

export function setRemindersEnabled(enabled: boolean) {
  try {
    localStorage.setItem(STORAGE_KEY, String(enabled))
  } catch {
    // Ignore storage failures (private mode, quota).
  }

  window.dispatchEvent(new Event(REMINDERS_CHANGED_EVENT))
}

export const RECORDS_CHANGED_EVENT = 'plutus:records-changed'

export function notifyRecordsChanged () {
  window.dispatchEvent(new Event(RECORDS_CHANGED_EVENT))
}

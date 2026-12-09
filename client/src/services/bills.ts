import {
  toPaymentFormData,
  toPaymentHistoryItem,
  type PaymentHistoryItem,
  type PaymentProof,
  type PaymentRecord,
} from '../lib/payment'
import { notifyRecordsChanged } from '../lib/records'

const API_URL = '/api'

type BillData = {
  name: string
  amount: number
  classification: string
  dueDate: string
  recurrence: string
  notes: string
}

export let cachedBills: any[] | null = null

export async function saveBill(data: BillData) {
  const response = await fetch(`${API_URL}/bills`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  })

  const result = await response.json()

  if (!response.ok) {
    throw new Error(result.error || 'Something went wrong.')
  }

  return result
}

export async function updateBill(billId: number, data: BillData) {
  const response = await fetch(`${API_URL}/bills/${billId}`, {
    method: 'PUT',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  })

  const result = await response.json()

  if (!response.ok) {
    throw new Error(result.error || 'Failed to update bill.')
  }

  return result
}

export async function getBills() {
  const response = await fetch(`${API_URL}/bills`, {
    credentials: 'include',
  })

  const result = await response.json()

  if (!response.ok) {
    throw new Error(result.error || 'Failed to fetch bills.')
  }

  cachedBills = result
  notifyRecordsChanged()
  return result
}

export async function setBillOccurrenceAmount(
  billId: number,
  occurrenceId: number,
  amount: number,
) {
  const response = await fetch(
    `/api/bills/${billId}/occurrences/${occurrenceId}`,
    {
      method: 'PATCH',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ amount }),
    },
  )
  const result = await response.json()

  if (!response.ok) {
    throw new Error(result.error || 'Failed to save amount.')
  }

  return result
}

export async function payBillOccurrence(
  billId: number,
  occurrenceId: number,
  proof?: PaymentProof,
) {
  const response = await fetch(
    `/api/bills/${billId}/occurrences/${occurrenceId}/pay`,
    {
      method: 'POST',
      credentials: 'include',
      body: proof ? toPaymentFormData(proof) : undefined,
    },
  )
  const result = await response.json()

  if (!response.ok) {
    throw new Error(result.error || 'Failed to pay occurrence.')
  }

  return result
}

export async function getBillPayment(
  billId: number,
  occurrenceId: number,
): Promise<PaymentHistoryItem | null> {
  const response = await fetch(
    `/api/bills/${billId}/occurrences/${occurrenceId}/payment`,
    { credentials: 'include' },
  )
  const result = await response.json()

  if (!response.ok) {
    throw new Error(result.error || 'Failed to load payment history.')
  }

  return result.payment
    ? toPaymentHistoryItem(result.payment as PaymentRecord)
    : null
}

export async function updateBillPayment(
  paymentId: number,
  proof: PaymentProof,
): Promise<PaymentHistoryItem> {
  const response = await fetch(`/api/bills/payments/${paymentId}`, {
    method: 'PATCH',
    credentials: 'include',
    body: toPaymentFormData(proof),
  })
  const result = await response.json()

  if (!response.ok) {
    throw new Error(result.error || 'Failed to update payment proof.')
  }

  return toPaymentHistoryItem(result.payment as PaymentRecord)
}

export async function unpayBillOccurrence(billId: number, occurrenceId: number) {
  const response = await fetch(`${API_URL}/bills/${billId}/occurrences/${occurrenceId}/unpay`, {
    method: 'POST',
    credentials: 'include',
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || 'Failed to unpay bill.')
  return result
}

export async function deleteBillOccurrence(billId: number, occurrenceId: number) {
  const response = await fetch(`${API_URL}/bills/${billId}/occurrences/${occurrenceId}`, {
    method: 'DELETE',
    credentials: 'include',
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || 'Failed to delete occurrence.')
  return result
}

export async function deleteBill(billId: number) {
  const response = await fetch(`${API_URL}/bills/${billId}`, {
    method: 'DELETE',
    credentials: 'include',
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || 'Failed to delete bill.')
  return result
}
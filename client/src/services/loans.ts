import {
  toPaymentFormData,
  toPaymentHistoryItem,
  type PaymentHistoryItem,
  type PaymentProof,
  type PaymentRecord,
} from '../lib/payment'
import { notifyRecordsChanged } from '../lib/records'

const API_URL = '/api'

type LoanData = {
  name: string
  loanAmount: number
  interestRate: number
  durationMonths: number
  dueDate: string
  recurrence: string
  notes: string
}

export let cachedLoans: any[] | null = null

export async function saveLoan(data: LoanData) {
  const response = await fetch(`${API_URL}/loans`, {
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

export async function getLoans() {
  const response = await fetch(`${API_URL}/loans`, {
    credentials: 'include',
  })

  const result = await response.json()
  if (!response.ok) {
    throw new Error(result.error || 'Failed to fetch loans.')
  }

  cachedLoans = result
  notifyRecordsChanged()
  return result
}

export async function getLoanInstallments(loanId: number) {
  const response = await fetch(
    `${API_URL}/loans/${loanId}/installments`,
    {
      credentials: 'include',
    },
  )

  const result = await response.json()
  if (!response.ok) {
    throw new Error(result.error || 'Failed to fetch loan installments.')
  }

  return result
}

export async function payLoanInstallment(
  loanId: number,
  installmentId: number,
  proof?: PaymentProof,
) {
  const response = await fetch(
    `/api/loans/${loanId}/installments/${installmentId}/pay`,
    {
      method: 'POST',
      credentials: 'include',
      body: proof ? toPaymentFormData(proof) : undefined,
    },
  )

  const result = await response.json()

  if (!response.ok) {
    throw new Error(result.error || 'Failed to pay installment.')
  }

  return result
}

export async function getLoanPayments(
  loanId: number,
): Promise<PaymentHistoryItem[]> {
  const response = await fetch(`/api/loans/${loanId}/payments`, {
    credentials: 'include',
  })
  const result = await response.json()

  if (!response.ok) {
    throw new Error(result.error || 'Failed to load payment history.')
  }

  const installmentCount = result.installmentCount as number | string | null

  return (result.payments ?? []).map((payment: PaymentRecord & {
    installmentNumber?: number | string | null
  }) => {
    const status =
      payment.installmentNumber && installmentCount
        ? `Installment ${payment.installmentNumber} of ${installmentCount}`
        : 'Settled'

    return toPaymentHistoryItem({ ...payment, status })
  })
}

export async function updateLoanPayment(
  paymentId: number,
  proof: PaymentProof,
): Promise<PaymentHistoryItem> {
  const response = await fetch(`/api/loans/payments/${paymentId}`, {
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

export async function unpayLoanInstallment(loanId: number, installmentId: number) {
  const response = await fetch(`${API_URL}/loans/${loanId}/installments/${installmentId}/unpay`, {
    method: 'POST',
    credentials: 'include',
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || 'Failed to unpay installment.')
  return result
}

export async function deleteLoanInstallment(loanId: number, installmentId: number) {
  const response = await fetch(`${API_URL}/loans/${loanId}/installments/${installmentId}`, {
    method: 'DELETE',
    credentials: 'include',
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || 'Failed to delete installment.')
  return result
}

export async function deleteLoan(loanId: number) {
  const response = await fetch(`${API_URL}/loans/${loanId}`, {
    method: 'DELETE',
    credentials: 'include',
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || 'Failed to delete loan.')
  return result
}

export async function updateLoan(loanId: number, data: LoanData) {  const response = await fetch(`${API_URL}/loans/${loanId}`, {
    method: 'PUT',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  })

  const result = await response.json()

  if (!response.ok) {
    throw new Error(result.error || 'Failed to update loan.')
  }

  return result
}
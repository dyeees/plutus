export type PaymentProof = {
  method: string
  reference: string
  note: string
  receipt: File | null
}

export type PaymentHistoryItem = {
  id: number | string
  date: string
  status?: string
  amount: number
  installmentId?: number | string | null
  proof?: {
    method?: string
    reference?: string
    note?: string
    receiptData?: string
    receiptType?: string
    receiptName?: string
  }
}

export type PaymentRecord = {
  id: number | string
  paymentDate: string
  amountPaid: number | string
  paymentMethod: string | null
  referenceNumber: string | null
  notes: string | null
  receiptUrl: string | null
  status?: string
  installmentId?: number | string | null
}

export function toPaymentHistoryItem (
  record: PaymentRecord,
): PaymentHistoryItem {
  return {
    id: record.id,
    date: record.paymentDate,
    status: record.status ?? 'Settled',
    amount: Number(record.amountPaid),
    installmentId: record.installmentId,
    proof: {
      method: record.paymentMethod || undefined,
      reference: record.referenceNumber || undefined,
      note: record.notes || undefined,
      receiptData: record.receiptUrl || undefined,
      receiptType: record.receiptUrl ? 'image/jpeg' : undefined,
      receiptName: record.receiptUrl ? 'Receipt image' : undefined,
    },
  }
}

export function toPaymentFormData (proof: PaymentProof): FormData {
  const form = new FormData()

  form.append('paymentMethod', proof.method)
  form.append('reference', proof.reference)
  form.append('note', proof.note)

  if (proof.receipt) {
    form.append('receipt', proof.receipt)
  }

  return form
}

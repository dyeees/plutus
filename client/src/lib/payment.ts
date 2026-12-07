export type PaymentProof = {
  method: string
  reference: string
  note: string
  receipt: File | null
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

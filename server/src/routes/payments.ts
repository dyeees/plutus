
import { Router } from 'express'
import multer from 'multer'
import { fileTypeFromBuffer } from 'file-type'
import { randomUUID } from 'crypto'

import { pool } from '../db.js'
import cloudinary from '../config/cloudinary.js'

export const paymentsRouter = Router()

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1,
  },
})

const allowedFormats = ['jpg', 'jpeg', 'png', 'webp']

function uploadReceipt(
  buffer: Buffer,
  folder: string
): Promise<{ publicId: string; format: string }> {
  return new Promise((resolve, reject) => {
    const publicId = `${folder}/${randomUUID()}`

    const stream = cloudinary.uploader.upload_stream(
      {
        public_id: publicId,
        resource_type: 'image',
        type: 'authenticated',
        overwrite: false,
        allowed_formats: allowedFormats,
      },
      (error, result) => {
        if (error || !result) {
          reject(error ?? new Error('Receipt upload failed.'))
          return
        }

        resolve({
          publicId: result.public_id,
          format: result.format,
        })
      }
    )

    stream.end(buffer)
  })
}

paymentsRouter.post('/', upload.single('receipt'), async (req, res) => {
  if (!req.session.user) {
    res.status(401).json({ error: 'Not authenticated.' })
    return
  }

  const userId = req.session.user.id
  const { recordType, recordId, paymentDate, paymentMethod,
    referenceNumber, notes } = req.body

  if (
    !['bill', 'loan'].includes(recordType) ||
    !recordId ||
    !paymentDate ||
    !paymentMethod?.trim()
  ) {
    res.status(400).json({ error: 'Missing or invalid payment details.' })
    return
  }

  if (!/^\d+$/.test(String(recordId))) {
    res.status(400).json({ error: 'Invalid record ID.' })
    return
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(paymentDate) ||
      Number.isNaN(Date.parse(`${paymentDate}T00:00:00Z`))) {
    res.status(400).json({ error: 'Invalid payment date.' })
    return
  }

  let uploadedPublicId: string | null = null
  let client

  try {
    let amountDue: string | null = null
    let folder = ''

    if (recordType === 'bill') {
      const result = await pool.query(
        `SELECT bo.amount_due
         FROM bill_occurrences bo
         JOIN bills b ON b.id = bo.bill_id
         WHERE bo.id = $1
           AND b.user_id = $2
           AND bo.status <> 'paid'`,
        [recordId, userId]
      )

      if (result.rows.length === 0) {
        res.status(404).json({
          error: 'Bill occurrence not found or already paid.',
        })
        return
      }

      amountDue = result.rows[0].amount_due
      folder = 'plutus/receipts/bills'
    } else {
      const result = await pool.query(
        `SELECT li.amount_due
         FROM loan_installments li
         JOIN loans l ON l.id = li.loan_id
         WHERE li.id = $1
           AND l.user_id = $2
           AND li.status <> 'paid'`,
        [recordId, userId]
      )

      if (result.rows.length === 0) {
        res.status(404).json({
          error: 'Loan installment not found or already paid.',
        })
        return
      }

      amountDue = result.rows[0].amount_due
      folder = 'plutus/receipts/loans'
    }

    if (amountDue === null || Number(amountDue) <= 0) {
      res.status(400).json({ error: 'Invalid amount due.' })
      return
    }

    // Validate the actual image file format.
    if (req.file) {
      const detected = await fileTypeFromBuffer(req.file.buffer)

      if (!detected || !allowedFormats.includes(detected.ext)) {
        res.status(400).json({
          error: 'Only JPG, JPEG, PNG, and WEBP images are allowed.',
        })
        return
      }

      const uploaded = await uploadReceipt(req.file.buffer, folder)
      uploadedPublicId = uploaded.publicId
    }

    client = await pool.connect()
    await client.query('BEGIN')

    // Lock the target record to prevent duplicate concurrent payments.
    let lockedRecord

    if (recordType === 'bill') {
      lockedRecord = await client.query(
        `SELECT bo.id, bo.amount_due
         FROM bill_occurrences bo
         JOIN bills b ON b.id = bo.bill_id
         WHERE bo.id = $1
           AND b.user_id = $2
           AND bo.status <> 'paid'
         FOR UPDATE OF bo`,
        [recordId, userId]
      )
    } else {
      lockedRecord = await client.query(
        `SELECT li.id, li.amount_due
         FROM loan_installments li
         JOIN loans l ON l.id = li.loan_id
         WHERE li.id = $1
           AND l.user_id = $2
           AND li.status <> 'paid'
         FOR UPDATE OF li`,
        [recordId, userId]
      )
    }

    if (lockedRecord.rows.length === 0) {
      throw new Error('This payment has already been recorded.')
    }

    const finalAmount = lockedRecord.rows[0].amount_due

    const payment = await client.query(
      `INSERT INTO payment_history (
        user_id,
        bill_occurrence_id,
        loan_installment_id,
        amount_paid,
        payment_date,
        payment_method,
        reference_number,
        notes,
        cloudinary_public_id
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *`,
      [
        userId,
        recordType === 'bill' ? recordId : null,
        recordType === 'loan' ? recordId : null,
        finalAmount,
        paymentDate,
        paymentMethod.trim(),
        referenceNumber?.trim() || null,
        notes?.trim() || null,
        uploadedPublicId,
      ]
    )

    if (recordType === 'bill') {
      await client.query(
        `UPDATE bill_occurrences
         SET status = 'paid',
             paid_at = $1,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $2`,
        [paymentDate, recordId]
      )
    } else {
      await client.query(
        `UPDATE loan_installments
         SET status = 'paid',
             paid_at = $1,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $2`,
        [paymentDate, recordId]
      )
    }

    await client.query('COMMIT')

    res.status(201).json({
      message: 'Payment recorded successfully.',
      payment: payment.rows[0],
    })
  } catch (error) {
    if (client) {
      await client.query('ROLLBACK').catch(() => {})
    }

    if (uploadedPublicId) {
      await cloudinary.uploader.destroy(uploadedPublicId, {
        resource_type: 'image',
        type: 'authenticated',
        invalidate: true,
      }).catch(() => {})
    }

    console.error('Record payment error:', error)

    res.status(500).json({
      error: error instanceof Error
        ? error.message
        : 'Failed to record payment.',
    })
  } finally {
    client?.release()
  }
})

import { Router } from 'express'
import { pool } from '../db.js'
import { uploadReceipt } from '../config/upload.js'
import {
  deleteReceiptImage,
  getReceiptImageUrl,
  uploadReceiptImage,
} from '../utils/cloudinaryUpload.js'

export const billsRouter = Router()

billsRouter.get('/', async (req, res) => {
  try {
    if (!req.session.user) {
      res.status(401).json({
        error: 'Not authenticated.',
      })
      return
    }

    const result = await pool.query(
      `SELECT
        b.id,
        b.name,
        COALESCE(bo.amount_due, b.amount) AS amount,
        bo.amount_due AS "occurrenceAmount",
        b.classification,
        b.recurrence,
        b.notes,
        COALESCE(bo.due_date, b.due_date) AS "dueDate",
        COALESCE(bo.status, 'pending') AS status,
        bo.paid_at AS "paidAt",
        bo.id AS "occurrenceId",
        bo.occurrence_number AS "occurrenceNumber",
        ph.id AS "paymentId",
        ph.payment_date AS "paymentDate",
        ph.amount_paid AS "paymentAmount",
        ph.payment_method AS "paymentMethod",
        ph.reference_number AS "paymentReference",
        ph.notes AS "paymentNotes",
        ph.cloudinary_public_id AS "paymentReceiptId"
      FROM bills b
      LEFT JOIN bill_occurrences bo ON bo.bill_id = b.id
      LEFT JOIN payment_history ph ON ph.bill_occurrence_id = bo.id
      WHERE b.user_id = $1
      ORDER BY COALESCE(bo.due_date, b.due_date) DESC, b.id DESC`,
      [req.session.user.id],
    )

    res.json(result.rows.map(row => {
      const {
        paymentId,
        paymentDate,
        paymentAmount,
        paymentMethod,
        paymentReference,
        paymentNotes,
        paymentReceiptId,
        ...bill
      } = row

      return {
        ...bill,
        paymentHistory: paymentId
          ? [{
              id: paymentId,
              date: paymentDate,
              status: 'Settled',
              amount: Number(paymentAmount),
              proof: {
                method: paymentMethod || undefined,
                reference: paymentReference || undefined,
                note: paymentNotes || undefined,
                receiptData: paymentReceiptId
                  ? getReceiptImageUrl(paymentReceiptId)
                  : undefined,
                receiptType: paymentReceiptId ? 'image/jpeg' : undefined,
                receiptName: paymentReceiptId ? 'Receipt image' : undefined,
              },
            }]
          : [],
      }
    }))
  } catch (error) {
    console.error(error)
    res.status(500).json({
      error: 'Internal server error',
    })
  }
})

billsRouter.post('/', async (req, res) => {
  try {
    if (!req.session.user) {
      res.status(401).json({
        error: 'Not authenticated.',
      })
      return
    }

    const {
      name,
      amount,
      classification,
      dueDate,
      recurrence,
      notes,
    } = req.body

    if (
      typeof name !== 'string' ||
      !name.trim() ||
      amount === undefined ||
      !Number.isFinite(Number(amount)) ||
      Number(amount) < 0 ||
      typeof classification !== 'string' ||
      typeof dueDate !== 'string' ||
      typeof recurrence !== 'string'
    ) {
      res.status(400).json({
        error: 'Invalid or missing bill information.',
      })
      return
    }

    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const result = await client.query(
        `INSERT INTO bills
          (user_id, name, amount, classification, due_date, recurrence, notes)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING id`,
        [
          req.session.user.id,
          name.trim(),
          Number(amount),
          classification,
          dueDate,
          recurrence,
          notes || null,
        ],
      )
      const billId = result.rows[0].id

      await client.query(
        `INSERT INTO bill_occurrences
          (bill_id, occurrence_number, due_date, amount_due, status)
        VALUES ($1, 1, $2, $3, 'upcoming')`,
        [billId, dueDate, Number(amount)],
      )

      await client.query('COMMIT')

      res.status(201).json({
        message: 'Bill and occurrence saved successfully!',
        billId,
      })
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  } catch (error) {
    console.error(error)
    res.status(500).json({
      error: 'Internal server error',
    })
  }
})


billsRouter.put('/:billId', async (req, res) => {
  try {
    if (!req.session.user) {
      res.status(401).json({ error: 'Not authenticated.' })
      return
    }

    const billId = Number(req.params.billId)
    const {
      name,
      amount,
      classification,
      dueDate,
      recurrence,
      notes,
    } = req.body

    if (!Number.isInteger(billId) || billId <= 0 ||
        typeof name !== 'string' || !name.trim() ||
        !Number.isFinite(Number(amount)) || Number(amount) < 0 ||
        typeof classification !== 'string' ||
        typeof dueDate !== 'string' ||
        typeof recurrence !== 'string') {
      res.status(400).json({ error: 'Invalid bill information.' })
      return
    }

    const result = await pool.query(
      `UPDATE bills
      SET name = $1,
          amount = $2,
          classification = $3,
          due_date = $4,
          recurrence = $5,
          notes = $6
      WHERE id = $7 AND user_id = $8
      RETURNING id`,
      [
        name.trim(),
        Number(amount),
        classification,
        dueDate,
        recurrence,
        notes || null,
        billId,
        req.session.user.id,
      ],
    )

    if (result.rows.length === 0) {
      res.status(404).json({ error: 'Bill not found.' })
      return
    }

    await pool.query(
      `UPDATE bill_occurrences
      SET due_date = $1, amount_due = $2
      WHERE bill_id = $3
        AND occurrence_number = 1
        AND status != 'paid'`,
      [dueDate, Number(amount), billId],
    )

    res.json({ message: 'Bill updated successfully.' })
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Internal server error.' })
  }
})

billsRouter.delete('/:billId', async (req, res) => {
  try {
    if (!req.session.user) {
      res.status(401).json({ error: 'Not authenticated.' })
      return
    }

    const billId = Number(req.params.billId)

    if (!Number.isInteger(billId) || billId <= 0) {
      res.status(400).json({ error: 'Invalid bill ID.' })
      return
    }

    const result = await pool.query(
      `DELETE FROM bills WHERE id = $1 AND user_id = $2 RETURNING id`,
      [billId, req.session.user.id],
    )

    if (result.rows.length === 0) {
      res.status(404).json({ error: 'Bill not found.' })
      return
    }

    res.json({ message: 'Bill deleted successfully.' })
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Internal server error.' })
  }
})

billsRouter.delete('/:billId/occurrences/:occurrenceId', async (req, res) => {
  try {
    if (!req.session.user) {
      res.status(401).json({ error: 'Not authenticated.' })
      return
    }

    const billId = Number(req.params.billId)
    const occurrenceId = Number(req.params.occurrenceId)

    if (!Number.isInteger(billId) || billId <= 0 ||
        !Number.isInteger(occurrenceId) || occurrenceId <= 0) {
      res.status(400).json({ error: 'Invalid bill or occurrence ID.' })
      return
    }

    const result = await pool.query(
      `DELETE FROM bill_occurrences
       WHERE id = $1
         AND bill_id = $2
         AND bill_id IN (SELECT id FROM bills WHERE user_id = $3)
       RETURNING bill_id`,
      [occurrenceId, billId, req.session.user.id],
    )

    if (result.rows.length === 0) {
      res.status(404).json({ error: 'Occurrence not found.' })
      return
    }

    const remaining = await pool.query(
      `SELECT COUNT(*)::int AS count FROM bill_occurrences WHERE bill_id = $1`,
      [billId],
    )

    if (remaining.rows[0].count === 0) {
      await pool.query(
        `DELETE FROM bills WHERE id = $1 AND user_id = $2`,
        [billId, req.session.user.id],
      )
    }

    res.json({ message: 'Occurrence deleted successfully.' })
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Internal server error.' })
  }
})

billsRouter.patch('/:billId/occurrences/:occurrenceId', async (req, res) => {
  try {
    if (!req.session.user) {
      res.status(401).json({
        error: 'Not authenticated.',
      })
      return
    }

    const billId = Number(req.params.billId)
    const occurrenceId = Number(req.params.occurrenceId)
    const { amount } = req.body

    if (!Number.isInteger(billId) || billId <= 0 ||
        !Number.isInteger(occurrenceId) || occurrenceId <= 0) {
      res.status(400).json({
        error: 'Invalid bill or occurrence ID.',
      })
      return
    }

    if (amount === undefined ||
        !Number.isFinite(Number(amount)) ||
        Number(amount) < 0) {
      res.status(400).json({
        error: 'A valid amount is required.',
      })
      return
    }

    const occurrenceResult = await pool.query(
      `SELECT bo.id, bo.status
      FROM bill_occurrences bo
      INNER JOIN bills b ON b.id = bo.bill_id
      WHERE bo.id = $1
        AND bo.bill_id = $2
        AND b.user_id = $3`,
      [occurrenceId, billId, req.session.user.id],
    )

    const occurrence = occurrenceResult.rows[0]
    if (!occurrence) {
      res.status(404).json({
        error: 'Occurrence not found.',
      })
      return
    }

    if (occurrence.status !== 'upcoming') {
      res.status(409).json({
        error: 'Only upcoming occurrences can receive an amount.',
      })
      return
    }

    await pool.query(
      `UPDATE bill_occurrences
      SET amount_due = $1, status = 'pending'
      WHERE id = $2`,
      [Number(amount), occurrenceId],
    )

    res.json({
      message: 'Amount saved.',
      occurrenceId,
      amount: Number(amount),
      status: 'pending',
    })
  } catch (error) {
    console.error(error)
    res.status(500).json({
      error: 'Internal server error',
    })
  }
})

billsRouter.get('/:billId/occurrences/:occurrenceId/payment', async (req, res) => {
  if (!req.session.user) {
    res.status(401).json({ error: 'Not authenticated.' })
    return
  }

  const billId = Number(req.params.billId)
  const occurrenceId = Number(req.params.occurrenceId)

  if (
    !Number.isInteger(billId) || billId <= 0 ||
    !Number.isInteger(occurrenceId) || occurrenceId <= 0
  ) {
    res.status(400).json({ error: 'Invalid bill or occurrence ID.' })
    return
  }

  try {
    const result = await pool.query(
      `SELECT
        ph.id,
        ph.payment_date AS "paymentDate",
        ph.amount_paid AS "amountPaid",
        ph.payment_method AS "paymentMethod",
        ph.reference_number AS "referenceNumber",
        ph.notes,
        ph.cloudinary_public_id AS "receiptPublicId"
      FROM payment_history ph
      INNER JOIN bill_occurrences bo ON bo.id = ph.bill_occurrence_id
      INNER JOIN bills b ON b.id = bo.bill_id
      WHERE ph.bill_occurrence_id = $1
        AND bo.bill_id = $2
        AND b.user_id = $3
      LIMIT 1`,
      [occurrenceId, billId, req.session.user.id],
    )

    const payment = result.rows[0]

    res.json({
      payment: payment
        ? {
            id: payment.id,
            paymentDate: payment.paymentDate,
            amountPaid: payment.amountPaid,
            paymentMethod: payment.paymentMethod,
            referenceNumber: payment.referenceNumber,
            notes: payment.notes,
            receiptUrl: payment.receiptPublicId
              ? getReceiptImageUrl(payment.receiptPublicId)
              : null,
          }
        : null,
    })
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

billsRouter.patch('/payments/:paymentId', uploadReceipt, async (req, res) => {
  if (!req.session.user) {
    res.status(401).json({ error: 'Not authenticated.' })
    return
  }

  const paymentId = Number(req.params.paymentId)

  if (!Number.isInteger(paymentId) || paymentId <= 0) {
    res.status(400).json({ error: 'Invalid payment ID.' })
    return
  }

  let uploadedPublicId: string | null = null

  try {
    const existing = await pool.query(
      `SELECT ph.cloudinary_public_id AS "publicId"
      FROM payment_history ph
      INNER JOIN bill_occurrences bo ON bo.id = ph.bill_occurrence_id
      INNER JOIN bills b ON b.id = bo.bill_id
      WHERE ph.id = $1 AND b.user_id = $2`,
      [paymentId, req.session.user.id],
    )

    if (existing.rows.length === 0) {
      res.status(404).json({ error: 'Payment record not found.' })
      return
    }

    const oldPublicId = existing.rows[0].publicId as string | null

    if (req.file) {
      uploadedPublicId = await uploadReceiptImage(req.file.buffer)
    }

    const paymentMethod =
      String(req.body.paymentMethod ?? 'Not recorded').trim() || 'Not recorded'
    const referenceNumber =
      String(req.body.reference ?? '').trim() || null
    const notes = String(req.body.note ?? '').trim() || null

    const updated = await pool.query(
      `UPDATE payment_history
      SET payment_method = $1,
          reference_number = $2,
          notes = $3,
          cloudinary_public_id = $4,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = $5
      RETURNING
        id,
        payment_date AS "paymentDate",
        amount_paid AS "amountPaid",
        payment_method AS "paymentMethod",
        reference_number AS "referenceNumber",
        notes,
        cloudinary_public_id AS "receiptPublicId"`,
      [
        paymentMethod,
        referenceNumber,
        notes,
        uploadedPublicId ?? oldPublicId,
        paymentId,
      ],
    )

    if (uploadedPublicId && oldPublicId && oldPublicId !== uploadedPublicId) {
      await deleteReceiptImage(oldPublicId)
    }

    const payment = updated.rows[0]

    res.json({
      payment: {
        ...payment,
        receiptUrl: payment.receiptPublicId
          ? getReceiptImageUrl(payment.receiptPublicId)
          : null,
      },
    })
  } catch (error) {
    if (uploadedPublicId) {
      await deleteReceiptImage(uploadedPublicId)
    }

    console.error(error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

billsRouter.post('/:billId/occurrences/:occurrenceId/pay', uploadReceipt, async (req, res) => {
  if (!req.session.user) {
    res.status(401).json({ error: 'Not authenticated.' })
    return
  }

  const billId = Number(req.params.billId)
  const occurrenceId = Number(req.params.occurrenceId)

  const client = await pool.connect()
  let uploadedPublicId: string | null = null

  try {
    await client.query('BEGIN')

    const result = await client.query(
      `SELECT bo.status, bo.occurrence_number, b.recurrence,
        COALESCE(bo.amount_due, b.amount) AS "amountPaid"
      FROM bill_occurrences bo
      INNER JOIN bills b ON b.id = bo.bill_id
      WHERE bo.id = $1 AND bo.bill_id = $2 AND b.user_id = $3
      FOR UPDATE`,
      [occurrenceId, billId, req.session.user.id],
    )

    const occurrence = result.rows[0]
    if (!occurrence) {
      await client.query('ROLLBACK')
      res.status(404).json({ error: 'Occurrence not found.' })
      return
    }

    if (occurrence.status === 'paid') {
      await client.query(
        `DELETE FROM payment_history WHERE bill_occurrence_id = $1`,
        [occurrenceId],
      )

      await client.query(
        `UPDATE bill_occurrences
        SET status = 'pending', paid_at = NULL
        WHERE id = $1`,
        [occurrenceId],
      )

      await client.query(
        `DELETE FROM bill_occurrences
        WHERE bill_id = $1
          AND occurrence_number = $2 + 1
          AND status = 'upcoming'`,
        [billId, occurrence.occurrence_number],
      )

      await client.query('COMMIT')
      res.json({ action: 'unpaid', occurrenceId, nextOccurrenceNumber: occurrence.occurrence_number + 1 })
    } else {
      const amountPaid = Number(occurrence.amountPaid ?? 0)

      if (!Number.isFinite(amountPaid) || amountPaid < 0) {
        await client.query('ROLLBACK')
        res.status(400).json({ error: 'Bill amount is invalid.' })
        return
      }

      if (req.file) {
        uploadedPublicId = await uploadReceiptImage(req.file.buffer)
      }

      const paymentMethod =
        String(req.body.paymentMethod ?? req.body.method ?? 'Not recorded').trim() ||
        'Not recorded'
      const referenceNumber =
        String(req.body.reference ?? '').trim() || null
      const notes = String(req.body.note ?? '').trim() || null

      await client.query(
        `INSERT INTO payment_history
          (user_id, bill_occurrence_id, amount_paid, payment_date,
           payment_method, reference_number, notes, cloudinary_public_id)
        VALUES ($1, $2, $3, CURRENT_DATE, $4, $5, $6, $7)
        ON CONFLICT (bill_occurrence_id) DO UPDATE SET
          amount_paid = EXCLUDED.amount_paid,
          payment_date = EXCLUDED.payment_date,
          payment_method = EXCLUDED.payment_method,
          reference_number = EXCLUDED.reference_number,
          notes = EXCLUDED.notes,
          cloudinary_public_id = EXCLUDED.cloudinary_public_id,
          updated_at = CURRENT_TIMESTAMP`,
        [
          req.session.user.id,
          occurrenceId,
          amountPaid,
          paymentMethod,
          referenceNumber,
          notes,
          uploadedPublicId,
        ],
      )

      await client.query(
        `UPDATE bill_occurrences
        SET status = 'paid', paid_at = CURRENT_TIMESTAMP
        WHERE id = $1`,
        [occurrenceId],
      )

      let newOccurrence: any = null
      if (occurrence.recurrence !== 'One-time') {
        const insertResult = await client.query(
          `INSERT INTO bill_occurrences
            (bill_id, occurrence_number, due_date, amount_due, status)
          SELECT
            $1,
            COALESCE(MAX(occurrence_number), 0) + 1,
            CASE $2
              WHEN 'Weekly'     THEN MAX(due_date) + INTERVAL '7 days'
              WHEN 'Bi-weekly'  THEN MAX(due_date) + INTERVAL '14 days'
              WHEN 'Monthly'    THEN MAX(due_date) + INTERVAL '1 month'
              WHEN 'Quarterly'  THEN MAX(due_date) + INTERVAL '3 months'
              WHEN 'Semiannual' THEN MAX(due_date) + INTERVAL '6 months'
              WHEN 'Annually'   THEN MAX(due_date) + INTERVAL '1 year'
            END,
            NULL,
            'upcoming'
          FROM bill_occurrences
          WHERE bill_id = $1
          RETURNING id`,
          [billId, occurrence.recurrence],
        )

        const createdResult = await client.query(
          `SELECT
            id AS "occurrenceId",
            occurrence_number AS "occurrenceNumber",
            due_date AS "dueDate",
            amount_due AS amount,
            status
          FROM bill_occurrences
          WHERE id = $1`,
          [insertResult.rows[0].id],
        )
        newOccurrence = createdResult.rows[0]
      }

      await client.query('COMMIT')
      res.json({ action: 'paid', occurrenceId, newOccurrence })
    }
  } catch (error) {
    await client.query('ROLLBACK')

    if (uploadedPublicId) {
      await deleteReceiptImage(uploadedPublicId)
    }

    console.error(error)
    res.status(500).json({ error: 'Internal server error' })
  } finally {
    client.release()
  }
})

billsRouter.post('/:billId/occurrences/:occurrenceId/unpay', async (req, res) => {
  if (!req.session.user) {
    res.status(401).json({ error: 'Not authenticated.' })
    return
  }

  const billId = Number(req.params.billId)
  const occurrenceId = Number(req.params.occurrenceId)

  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    const result = await client.query(
      `SELECT bo.occurrence_number
      FROM bill_occurrences bo
      INNER JOIN bills b ON b.id = bo.bill_id
      WHERE bo.id = $1
        AND bo.bill_id = $2
        AND b.user_id = $3
        AND bo.status = 'paid'
      FOR UPDATE`,
      [occurrenceId, billId, req.session.user.id],
    )

    const occurrence = result.rows[0]
    if (!occurrence) {
      await client.query('ROLLBACK')
      res.status(404).json({ error: 'Paid occurrence not found.' })
      return
    }

    await client.query(
      `DELETE FROM payment_history WHERE bill_occurrence_id = $1`,
      [occurrenceId],
    )

    await client.query(
      `UPDATE bill_occurrences
      SET status = 'pending', paid_at = NULL
      WHERE id = $1`,
      [occurrenceId],
    )

    await client.query(
      `DELETE FROM bill_occurrences
      WHERE bill_id = $1
        AND occurrence_number = $2 + 1
        AND status = 'upcoming'`,
      [billId, occurrence.occurrence_number],
    )

    await client.query('COMMIT')
    res.json({ message: 'Occurrence marked as unpaid.', occurrenceId, status: 'pending' })
  } catch (error) {
    await client.query('ROLLBACK')
    console.error(error)
    res.status(500).json({ error: 'Internal server error' })
  } finally {
    client.release()
  }
})


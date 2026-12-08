import { Router } from 'express'
import { pool } from '../db.js'
import { calculateLoan } from '../utils/loanCalculations.js'
import { generateInstallments } from '../utils/loanInstallments.js'
import { uploadReceipt } from '../config/upload.js'
import {
  deleteReceiptImage,
  getReceiptImageUrl,
  uploadReceiptImage,
} from '../utils/cloudinaryUpload.js'

export const loansRouter = Router()

loansRouter.get('/', async (req, res) => {
  try {
    if (!req.session.user) {
      res.status(401).json({
        error: 'Not authenticated.',
      })
      return
    }

    const { rows } = await pool.query(
      `SELECT l.id, l.name,
        l.principal_amount AS "principalAmount",
        l.interest_rate AS "interestRate",
        l.duration_months AS "durationMonths",
        l.total_interest AS "totalInterest",
        l.total_repayment AS "totalRepayment",
        l.installment_count AS "installmentCount",
        l.first_due_date AS "firstDueDate",
        l.recurrence, l.notes,
        (SELECT COUNT(*)
           FROM loan_installments x
          WHERE x.loan_id = l.id AND x.status = 'paid') AS "paidInstallmentCount",
        (SELECT COALESCE(SUM(x.amount_due), 0)
           FROM loan_installments x
          WHERE x.loan_id = l.id AND x.status = 'paid') AS "paidAmount",
        li.id AS "installmentId",
        li.installment_number AS "installmentNumber",
        li.status AS status,
        li.due_date AS "dueDate",
        li.amount_due AS "amountDue",
        li.paid_at AS "paidAt",
        pay.history AS "paymentHistoryRaw"
      FROM loans l
      LEFT JOIN loan_installments li
        ON li.loan_id = l.id
      LEFT JOIN LATERAL (
        SELECT json_agg(json_build_object(
          'id', ph.id,
          'date', ph.payment_date,
          'amount', ph.amount_paid,
          'method', ph.payment_method,
          'reference', ph.reference_number,
          'note', ph.notes,
          'receiptPublicId', ph.cloudinary_public_id,
          'installmentId', ph.loan_installment_id,
          'installmentNumber', paid_li.installment_number
        ) ORDER BY ph.payment_date, ph.id) AS history
        FROM payment_history ph
        INNER JOIN loan_installments paid_li
          ON paid_li.id = ph.loan_installment_id
        WHERE paid_li.loan_id = l.id
      ) pay ON TRUE
      WHERE l.user_id = $1
      ORDER BY l.id DESC`,
      [req.session.user.id],
    )

    res.json(rows.map((row: any) => {
      const { paymentHistoryRaw, ...loan } = row
      const history = Array.isArray(paymentHistoryRaw) ? paymentHistoryRaw : []

      return {
        ...loan,
        classification: 'Loans',
        amount: Number(
          loan.amountDue ||
          (Number(loan.totalRepayment) / (Number(loan.installmentCount) || 1)) ||
          0,
        ),
        dueDate: loan.dueDate || loan.firstDueDate,
        paymentHistory: history.map((item: any) => ({
          id: item.id,
          date: item.date,
          installmentId: item.installmentId,
          status: item.installmentNumber && loan.installmentCount
            ? `Installment ${item.installmentNumber} of ${loan.installmentCount}`
            : 'Settled',
          amount: Number(item.amount),
          proof: {
            method: item.method || undefined,
            reference: item.reference || undefined,
            note: item.note || undefined,
            receiptData: item.receiptPublicId
              ? getReceiptImageUrl(item.receiptPublicId)
              : undefined,
            receiptType: item.receiptPublicId ? 'image/jpeg' : undefined,
            receiptName: item.receiptPublicId ? 'Receipt image' : undefined,
          },
        })),
      }
    }))
  } catch (error) {
    console.error(error)
    res.status(500).json({
      error: 'Internal server error',
    })
  }
})

loansRouter.get('/:loanId/payments', async (req, res) => {
  if (!req.session.user) {
    res.status(401).json({ error: 'Not authenticated.' })
    return
  }

  const loanId = Number(req.params.loanId)

  if (!Number.isInteger(loanId) || loanId <= 0) {
    res.status(400).json({ error: 'Invalid loan ID.' })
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
        ph.cloudinary_public_id AS "receiptPublicId",
        ph.loan_installment_id AS "installmentId",
        paid_li.installment_number AS "installmentNumber",
        l.installment_count AS "installmentCount"
      FROM payment_history ph
      INNER JOIN loan_installments paid_li
        ON paid_li.id = ph.loan_installment_id
      INNER JOIN loans l
        ON l.id = paid_li.loan_id
      WHERE paid_li.loan_id = $1
        AND l.user_id = $2
      ORDER BY ph.payment_date ASC, ph.id ASC`,
      [loanId, req.session.user.id],
    )

    res.json({
      installmentCount: result.rows[0]?.installmentCount ?? null,
      payments: result.rows.map(row => ({
        id: row.id,
        paymentDate: row.paymentDate,
        amountPaid: row.amountPaid,
        paymentMethod: row.paymentMethod,
        referenceNumber: row.referenceNumber,
        notes: row.notes,
        receiptUrl: row.receiptPublicId
          ? getReceiptImageUrl(row.receiptPublicId)
          : null,
        installmentId: row.installmentId,
        installmentNumber: row.installmentNumber,
      })),
    })
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

loansRouter.get('/:id/installments', async (req, res) => {
  try {
    if (!req.session.user) {
      res.status(401).json({ error: 'Not authenticated.' })
      return
    }

    const loanId = Number(req.params.id)

    if (!Number.isInteger(loanId) || loanId <= 0) {
      res.status(400).json({ error: 'Invalid loan ID.' })
      return
    }

    const { rows } = await pool.query(
      `SELECT
        li.id,
        li.installment_number AS "installmentNumber",
        li.due_date AS "dueDate",
        li.amount_due AS "amountDue",
        COUNT(li.id) FILTER (WHERE li.status = 'paid')
          OVER (PARTITION BY l.id) AS "paidInstallmentCount",
          COALESCE(
            SUM(li.amount_due) FILTER (WHERE li.status = 'paid')
              OVER (PARTITION BY l.id),
            0
          ) AS "paidAmount",
        li.status,
        li.paid_at AS "paidAt",
        CASE WHEN li.due_date < CURRENT_DATE AND li.status <> 'paid'
          THEN 1 ELSE 0 END AS overdue
        FROM loan_installments li
        INNER JOIN loans l ON l.id = li.loan_id
        WHERE li.loan_id = $1
          AND l.user_id = $2
        ORDER BY li.installment_number ASC`,
      [loanId, req.session.user.id],
    )

    res.json(
      (rows as any[]).map(row => ({
        ...row,
        overdue: Boolean(row.overdue),
      })),
    )
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

loansRouter.post('/', async (req, res) => {
  try {
    if (!req.session.user) {
      res.status(401).json({
        error: 'Not authenticated.',
      })
      return
    }

    const {
      name,
      loanAmount,
      interestRate,
      durationMonths,
      dueDate,
      recurrence,
      notes,
    } = req.body

    if (
      typeof name !== 'string' ||
      !name.trim() ||
      !Number.isFinite(Number(loanAmount)) ||
      Number(loanAmount) <= 0 ||
      !Number.isFinite(Number(interestRate)) ||
      Number(interestRate) < 0 ||
      !Number.isInteger(Number(durationMonths)) ||
      Number(durationMonths) <= 0 ||
      typeof dueDate !== 'string' ||
      typeof recurrence !== 'string'
    ) {
      res.status(400).json({
        error: 'Invalid or missing loan information.',
      })
      return
    }

    const calculations = calculateLoan({
      principalAmount: Number(loanAmount),
      interestRate: Number(interestRate),
      durationMonths: Number(durationMonths),
    })

    const installments = generateInstallments({
      totalRepayment: calculations.totalRepayment,
      firstDueDate: dueDate,
      durationMonths: Number(durationMonths),
      recurrence,
    })

    if (installments.length === 0) {
      res.status(400).json({
        error: 'No installments could be generated.',
      })
      return
    }

    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const result = await client.query(
        `INSERT INTO loans (
          user_id,
          name,
          principal_amount,
          interest_rate,
          duration_months,
          total_interest,
          total_repayment,
          installment_count,
          recurrence,
          first_due_date,
          notes
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        RETURNING id`,
        [
          req.session.user.id,
          name.trim(),
          Number(loanAmount),
          Number(interestRate),
          Number(durationMonths),
          calculations.totalInterest,
          calculations.totalRepayment,
          installments.length,
          recurrence,
          dueDate,
          notes || null,
        ],
      )

      for (const installment of installments) {
        await client.query(
          `INSERT INTO loan_installments (
            loan_id,
            installment_number,
            due_date,
            amount_due
          )
          VALUES ($1, $2, $3, $4)`,
          [
            result.rows[0].id,
            installment.installmentNumber,
            installment.dueDate,
            installment.amountDue,
          ],
        )
      }

      await client.query('COMMIT')

      res.status(201).json({
        message: 'Loan and installments saved successfully!',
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

loansRouter.get('/:loanId/installments/:installmentId/payment', async (req, res) => {
  if (!req.session.user) {
    res.status(401).json({ error: 'Not authenticated.' })
    return
  }

  const loanId = Number(req.params.loanId)
  const installmentId = Number(req.params.installmentId)

  if (
    !Number.isInteger(loanId) || loanId <= 0 ||
    !Number.isInteger(installmentId) || installmentId <= 0
  ) {
    res.status(400).json({ error: 'Invalid loan or installment ID.' })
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
        ph.cloudinary_public_id AS "receiptPublicId",
        li.installment_number AS "installmentNumber",
        l.installment_count AS "installmentCount"
      FROM payment_history ph
      INNER JOIN loan_installments li ON li.id = ph.loan_installment_id
      INNER JOIN loans l ON l.id = li.loan_id
      WHERE ph.loan_installment_id = $1
        AND li.loan_id = $2
        AND l.user_id = $3
      LIMIT 1`,
      [installmentId, loanId, req.session.user.id],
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
            installmentNumber: payment.installmentNumber,
            installmentCount: payment.installmentCount,
          }
        : null,
    })
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

loansRouter.patch('/payments/:paymentId', uploadReceipt, async (req, res) => {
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
      INNER JOIN loan_installments li ON li.id = ph.loan_installment_id
      INNER JOIN loans l ON l.id = li.loan_id
      WHERE ph.id = $1 AND l.user_id = $2`,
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

loansRouter.post('/:loanId/installments/:installmentId/pay', uploadReceipt, async (req, res) => {
  if (!req.session.user) {
    res.status(401).json({ error: 'Not authenticated.' })
    return
  }

  const loanId = Number(req.params.loanId)
  const installmentId = Number(req.params.installmentId)

  if (!Number.isInteger(loanId) || loanId <= 0 ||
      !Number.isInteger(installmentId) || installmentId <= 0) {
    res.status(400).json({ error: 'Invalid loan or installment ID.' })
    return
  }

  const client = await pool.connect()
  let uploadedPublicId: string | null = null

  try {
    await client.query('BEGIN')

    const result = await client.query(
      `SELECT li.amount_due AS "amountDue"
      FROM loan_installments li
      INNER JOIN loans l ON l.id = li.loan_id
      WHERE li.id = $1
        AND li.loan_id = $2
        AND l.user_id = $3
        AND li.status = 'pending'
      FOR UPDATE`,
      [installmentId, loanId, req.session.user.id],
    )

    const installment = result.rows[0]
    if (!installment) {
      await client.query('ROLLBACK')
      res.status(409).json({
        error: 'Installment not found, not yours, or already paid.',
      })
      return
    }

    const amountPaid = Number(installment.amountDue)

    if (!Number.isFinite(amountPaid) || amountPaid <= 0) {
      await client.query('ROLLBACK')
      res.status(400).json({ error: 'Installment amount is invalid.' })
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
        (user_id, loan_installment_id, amount_paid, payment_date,
         payment_method, reference_number, notes, cloudinary_public_id)
      VALUES ($1, $2, $3, CURRENT_DATE, $4, $5, $6, $7)
      ON CONFLICT (loan_installment_id) DO UPDATE SET
        amount_paid = EXCLUDED.amount_paid,
        payment_date = EXCLUDED.payment_date,
        payment_method = EXCLUDED.payment_method,
        reference_number = EXCLUDED.reference_number,
        notes = EXCLUDED.notes,
        cloudinary_public_id = EXCLUDED.cloudinary_public_id,
        updated_at = CURRENT_TIMESTAMP`,
      [
        req.session.user.id,
        installmentId,
        amountPaid,
        paymentMethod,
        referenceNumber,
        notes,
        uploadedPublicId,
      ],
    )

    await client.query(
      `UPDATE loan_installments
      SET status = 'paid', paid_at = NOW()
      WHERE id = $1`,
      [installmentId],
    )

    await client.query('COMMIT')

    res.json({
      message: 'Installment paid.',
      installmentId,
      status: 'paid',
    })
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

loansRouter.post('/:loanId/installments/:installmentId/unpay', async (req, res) => {
  try {
    if (!req.session.user) {
      res.status(401).json({ error: 'Not authenticated.' })
      return
    }

    const loanId = Number(req.params.loanId)
    const installmentId = Number(req.params.installmentId)

    const result = await pool.query(
      `UPDATE loan_installments li
      SET status = 'pending',
          paid_at = NULL
      FROM loans l
      WHERE l.id = li.loan_id
        AND li.id = $1
        AND li.loan_id = $2
        AND l.user_id = $3
        AND li.status = 'paid'
      RETURNING li.id`,
      [installmentId, loanId, req.session.user.id],
    )

    if (result.rowCount === 0) {
      res.status(409).json({ error: 'Installment not found or already unpaid.' })
      return
    }

    await pool.query(
      `DELETE FROM payment_history WHERE loan_installment_id = $1`,
      [installmentId],
    )

    res.json({ message: 'Installment marked as unpaid.', installmentId, status: 'pending' })
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

loansRouter.delete('/:id', async (req, res) => {
  try {
    if (!req.session.user) {
      res.status(401).json({ error: 'Not authenticated.' })
      return
    }

    const loanId = Number(req.params.id)

    if (!Number.isInteger(loanId) || loanId <= 0) {
      res.status(400).json({ error: 'Invalid loan ID.' })
      return
    }

    const result = await pool.query(
      `DELETE FROM loans WHERE id = $1 AND user_id = $2 RETURNING id`,
      [loanId, req.session.user.id],
    )

    if (result.rows.length === 0) {
      res.status(404).json({ error: 'Loan not found.' })
      return
    }

    res.json({ message: 'Loan deleted successfully.' })
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Internal server error.' })
  }
})

loansRouter.delete('/:loanId/installments/:installmentId', async (req, res) => {
  try {
    if (!req.session.user) {
      res.status(401).json({ error: 'Not authenticated.' })
      return
    }

    const loanId = Number(req.params.loanId)
    const installmentId = Number(req.params.installmentId)

    if (!Number.isInteger(loanId) || loanId <= 0 ||
        !Number.isInteger(installmentId) || installmentId <= 0) {
      res.status(400).json({ error: 'Invalid loan or installment ID.' })
      return
    }

    const result = await pool.query(
      `DELETE FROM loan_installments
       WHERE id = $1
         AND loan_id = $2
         AND loan_id IN (SELECT id FROM loans WHERE user_id = $3)
       RETURNING id`,
      [installmentId, loanId, req.session.user.id],
    )

    if (result.rows.length === 0) {
      res.status(404).json({ error: 'Installment not found.' })
      return
    }

    res.json({ message: 'Installment deleted successfully.' })
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Internal server error.' })
  }
})

loansRouter.put('/:id', async (req, res) => {
  try {
    if (!req.session.user) {
      res.status(401).json({ error: 'Not authenticated.' })
      return
    }

    const loanId = Number(req.params.id)

    if (!Number.isInteger(loanId) || loanId <= 0) {
      res.status(400).json({ error: 'Invalid loan ID.' })
      return
    }

    const {
      name,
      loanAmount,
      interestRate,
      durationMonths,
      dueDate,
      recurrence,
      notes,
    } = req.body

    if (
      typeof name !== 'string' ||
      !name.trim() ||
      !Number.isFinite(Number(loanAmount)) ||
      Number(loanAmount) <= 0 ||
      !Number.isFinite(Number(interestRate)) ||
      Number(interestRate) < 0 ||
      !Number.isInteger(Number(durationMonths)) ||
      Number(durationMonths) <= 0 ||
      typeof dueDate !== 'string' ||
      typeof recurrence !== 'string'
    ) {
      res.status(400).json({ error: 'Invalid or missing loan information.' })
      return
    }

    const calculations = calculateLoan({
      principalAmount: Number(loanAmount),
      interestRate: Number(interestRate),
      durationMonths: Number(durationMonths),
    })

    const installments = generateInstallments({
      totalRepayment: calculations.totalRepayment,
      firstDueDate: dueDate,
      durationMonths: Number(durationMonths),
      recurrence,
    })

    const result = await pool.query(
      `UPDATE loans
       SET name = $1,
           principal_amount = $2,
           interest_rate = $3,
           duration_months = $4,
           total_interest = $5,
           total_repayment = $6,
           installment_count = $7,
           first_due_date = $8,
           recurrence = $9,
           notes = $10
       WHERE id = $11 AND user_id = $12
       RETURNING id`,
      [
        name.trim(),
        Number(loanAmount),
        Number(interestRate),
        Number(durationMonths),
        calculations.totalInterest,
        calculations.totalRepayment,
        installments.length,
        dueDate,
        recurrence,
        notes || null,
        loanId,
        req.session.user.id,
      ],
    )

    if (result.rowCount === 0) {
      res.status(404).json({ error: 'Loan not found.' })
      return
    }

    res.json({ message: 'Loan updated successfully.' })
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Internal server error.' })
  }
})
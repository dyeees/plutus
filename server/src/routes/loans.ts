import { Router } from 'express'
import { pool } from '../db.js'
import { calculateLoan } from '../utils/loanCalculations.js'
import { generateInstallments } from '../utils/loanInstallments.js'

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
        li.status AS status,
        li.due_date AS "dueDate",
        li.amount_due AS "amountDue"
      FROM loans l
      LEFT JOIN loan_installments li
        ON li.loan_id = l.id
      WHERE l.user_id = $1
      ORDER BY l.id DESC`,
      [req.session.user.id],
    )

    res.json(rows)
  } catch (error) {
    console.error(error)
    res.status(500).json({
      error: 'Internal server error',
    })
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

loansRouter.post('/:loanId/installments/:installmentId/pay', async (req, res) => {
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
      `UPDATE loan_installments li
      SET status = 'paid',
          paid_at = NOW()
      FROM loans l
      WHERE l.id = li.loan_id
        AND li.id = $1
        AND li.loan_id = $2
        AND l.user_id = $3
        AND li.status = 'pending'
      RETURNING li.id`,
      [installmentId, loanId, req.session.user.id],
    )

    if (result.rowCount === 0) {
      res.status(409).json({
        error: 'Installment not found, not yours, or already paid.',
      })
      return
    }

    res.json({
      message: 'Installment paid.',
      installmentId,
      status: 'paid',
    })
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Internal server error' })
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
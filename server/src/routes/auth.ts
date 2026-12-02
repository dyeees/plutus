import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { pool } from '../db.js'

export const authRouter = Router()

authRouter.post('/signup', async (req, res) => {
  try {
    const { name, email, password } = req.body

    if (!name || !email || !password) {
      res.status(400).json({
        error: 'Name, email, and password are required.',
      })
      return
    }

    const passwordHash = await bcrypt.hash(password, 12)

    await pool.query(    
      `INSERT INTO users (name, email, password_hash)
      VALUES ($1, $2, $3)`    ,
      [name, email, passwordHash    ],
    )

    res.status(201).json({
      message: 'Account created successfully!',
    })
  } catch (error) {
    console.error(error)
    res.status(500).json({
      error: 'Internal server error',
    })
  }
})

authRouter.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body
    const normalizedEmail = email.trim().toLowerCase()

    if (
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      !email.trim() ||
      !password
    ) {
      res.status(400).json({
        error: 'Email and password are required.',
      })
      return
    }

    const result = await pool.query(
      `SELECT id, name, email, password_hash
      FROM users
      WHERE email = $1
      LIMIT 1`,
      [normalizedEmail],
    )

    const users = result.rows as {
      id: number
      name: string
      email: string
      password_hash: string
    }[]

    if (users.length === 0) {
      res.status(401).json({
        error: 'Invalid email or password.',
      })
      return
    }

    const user = users[0]!

    const isPasswordValid = await bcrypt.compare(
      password,
      user.password_hash,
    )

    if (!isPasswordValid) {
      res.status(401).json({
        error: 'Invalid email or password.',
      })
      return
    }

    req.session.regenerate((error) => {
      if (error) {
        console.error(error)
        res.status(500).json({
          error: 'Unable to create session.',
        })
        return
      }

      req.session.user = {
        id: user.id,
        name: user.name,
        email: user.email,
      }

      req.session.save((error) => {
        if (error) {
          console.error(error)
          res.status(500).json({
            error: 'Unable to save session.',
          })
          return
        }

        res.status(200).json({
          message: 'Login successful!',
          user: req.session.user,
        })
      })
    })
  } catch (error) {
    console.error(error)
    res.status(500).json({
      error: 'Internal server error',
    })
  }
})

authRouter.get('/me', (req, res) => {
  if (!req.session.user) {
    res.status(401).json({
      error: 'Not authenticated.',
    })
    return
  }

  res.status(200).json({
    user: req.session.user,
  })
})

authRouter.patch('/me', async (req, res) => {
  try {
    if (!req.session.user) {
      res.status(401).json({ error: 'Not authenticated.' })
      return
    }

    const { name, email, currentPassword, newPassword } = req.body

    if (
      typeof name !== 'string' ||
      !name.trim() ||
      typeof email !== 'string' ||
      !email.trim()
    ) {
      res.status(400).json({ error: 'Name and email are required.' })
      return
    }

    const normalizedEmail = email.trim().toLowerCase()

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      res.status(400).json({ error: 'Enter a valid email address.' })
      return
    }

    const { rows } = await pool.query(
      `SELECT id, name, email, password_hash
       FROM users
       WHERE id = $1
       LIMIT 1`,
      [req.session.user.id],
    )

    const user = rows[0] as
      | { id: number; name: string; email: string; password_hash: string }
      | undefined

    if (!user) {
      res.status(401).json({ error: 'Not authenticated.' })
      return
    }

    const wantsEmail = normalizedEmail !== user.email
    const wantsPassword = typeof newPassword === 'string' && newPassword.length > 0

    if (wantsEmail || wantsPassword) {
      if (typeof currentPassword !== 'string' || !currentPassword) {
        res.status(400).json({
          error: 'Enter your current password to change email or password.',
        })
        return
      }

      const isPasswordValid = await bcrypt.compare(currentPassword, user.password_hash)

      if (!isPasswordValid) {
        res.status(401).json({ error: 'Current password is incorrect.' })
        return
      }
    }

    if (wantsPassword && newPassword.length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters.' })
      return
    }

    if (wantsEmail) {
      const duplicate = await pool.query(
        `SELECT id FROM users WHERE email = $1 AND id <> $2 LIMIT 1`,
        [normalizedEmail, user.id],
      )

      if (duplicate.rows.length > 0) {
        res.status(409).json({ error: 'That email is already in use.' })
        return
      }
    }

    const passwordHash = wantsPassword
      ? await bcrypt.hash(newPassword, 12)
      : user.password_hash

    const updated = await pool.query(
      `UPDATE users
       SET name = $1, email = $2, password_hash = $3
       WHERE id = $4
       RETURNING id, name, email`,
      [name.trim(), normalizedEmail, passwordHash, user.id],
    )

    const updatedUser = updated.rows[0]

    req.session.user = {
      id: updatedUser.id,
      name: updatedUser.name,
      email: updatedUser.email,
    }

    req.session.save(error => {
      if (error) {
        console.error(error)
        res.status(500).json({ error: 'Unable to save session.' })
        return
      }

      res.status(200).json({
        message: 'Account updated successfully.',
        user: req.session.user,
      })
    })
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

authRouter.delete('/me', async (req, res) => {
  try {
    if (!req.session.user) {
      res.status(401).json({ error: 'Not authenticated.' })
      return
    }

    const { currentPassword } = req.body

    if (typeof currentPassword !== 'string' || !currentPassword) {
      res.status(400).json({ error: 'Enter your current password.' })
      return
    }

    const { rows } = await pool.query(
      `SELECT password_hash FROM users WHERE id = $1 LIMIT 1`,
      [req.session.user.id],
    )

    const user = rows[0] as { password_hash: string } | undefined

    if (!user) {
      res.status(401).json({ error: 'Not authenticated.' })
      return
    }

    const isPasswordValid = await bcrypt.compare(currentPassword, user.password_hash)

    if (!isPasswordValid) {
      res.status(401).json({ error: 'Current password is incorrect.' })
      return
    }

    await pool.query(`DELETE FROM users WHERE id = $1`, [req.session.user.id])

    req.session.destroy(error => {
      if (error) {
        console.error(error)
        res.status(500).json({ error: 'Unable to delete account.' })
        return
      }

      res.clearCookie('plutus.sid', {
        path: '/',
      })

      res.status(200).json({
        message: 'Account deleted successfully.',
      })
    })
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

authRouter.post('/logout', (req, res) => {
  req.session.destroy((error) => {
    if (error) {
      console.error(error)
      res.status(500).json({
        error: 'Unable to log out.',
      })
      return
    }

    res.clearCookie('plutus.sid', {
      path: '/',
    })

    res.status(200).json({
      message: 'Logged out successfully!',
    })
  })
})
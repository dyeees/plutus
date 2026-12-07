import multer from 'multer'
import type { NextFunction, Request, Response } from 'express'

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1,
  },
  fileFilter: (_req, file, callback) => {
    if (file.mimetype.startsWith('image/')) {
      callback(null, true)
      return
    }

    callback(new Error('Only image uploads are allowed.'))
  },
})

export function uploadReceipt (
  req: Request,
  res: Response,
  next: NextFunction,
) {
  upload.single('receipt')(req, res, (error: unknown) => {
    if (!error) {
      next()
      return
    }

    const message =
      error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE'
        ? 'Image must be 5 MB or smaller.'
        : error instanceof Error
          ? error.message
          : 'Invalid image upload.'

    res.status(400).json({ error: message })
  })
}

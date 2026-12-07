import 'dotenv/config'
import cloudinary from '../config/cloudinary.js'

export async function uploadReceiptImage (
  buffer: Buffer,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: 'plutus/receipts',
        resource_type: 'image',
      },
      (error, result) => {
        if (error || !result) {
          reject(error ?? new Error('Failed to upload receipt image.'))
          return
        }

        resolve(result.public_id)
      },
    )

    stream.end(buffer)
  })
}

export async function deleteReceiptImage (publicId: string): Promise<void> {
  try {
    await cloudinary.uploader.destroy(publicId, { resource_type: 'image' })
  } catch (error) {
    console.error('Failed to delete receipt image:', error)
  }
}

export function getReceiptImageUrl (publicId: string): string {
  return cloudinary.url(publicId, {
    secure: true,
    resource_type: 'image',
    format: 'jpg',
  })
}

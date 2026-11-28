import pg from 'pg'
import { config } from './config.js'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const { Pool } = pg
pg.types.setTypeParser(1082, (val: string) => val)

export const pool = new Pool({
  connectionString: config.db.url,
  host: config.db.host,
  port: config.db.port,
  user: config.db.user,
  password: config.db.password,
  database: config.db.database,
  ssl: config.db.ssl,
  max: 10
})

export async function pingDb (): Promise<void> {
  const client = await pool.connect()

  try {
    await client.query('SELECT 1')
    console.log('Database connected successfully!')
  } finally {
    client.release()
  }
}

export async function initializeDatabase (): Promise<void> {
  const schemaPath = resolve(process.cwd(), 'schema.sql')
  const schema = await readFile(schemaPath, 'utf8')

  await pool.query(schema)

  console.log('Database schema initialized successfully!')
}
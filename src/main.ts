import { Hono } from 'hono'
import { logger } from 'hono/logger'
import { basicAuth } from 'hono/basic-auth'
import type { RowDataPacket } from 'mysql2'
import { PORT, BASIC_USERS } from './config'
import { pool } from './db'

interface RegistrationRow extends RowDataPacket {
  id: string
  customerId: string
  subscriberId: string
}

const app = new Hono()

app.use(logger())

app.use(
  '/registrations',
  basicAuth({
    verifyUser: (username, password, _c) => {
      const validUser = JSON.parse(BASIC_USERS!)
      return (
        Array.isArray(validUser) &&
        validUser.includes(`${username}:${password}`)
      )
    },
  }),
)

app.get('/', (context) => {
  return context.text('OK')
})

app.get('/registrations', async (c) => {
  const o = c.req.query('o')
  const oid = c.req.query('oid')

  if (!o || !oid) {
    return c.json(
      {
        error: 'Missing required query params: o and oid',
      },
      400,
    )
  }

  if (!(o === 'homepass_id')) {
    return c.json(
      {
        error: 'Only o=homepass_id supported',
      },
      400,
    )
  }

  try {
    const sql = [
      'SELECT id, customer_id customerId, customer_service_id subscriberId',
      'FROM customer_registrations',
      'WHERE homepass_id = ?',
      'ORDER BY updated_at DESC, created_at DESC',
      'LIMIT 1',
    ].join(' ')
    const [rows] = await pool.execute<RegistrationRow[]>(sql, [oid])

    if (rows.length === 0) {
      return c.json({ data: null, message: 'Not found' }, 404)
    }

    return c.json({ data: rows[0] }, 200)
  } catch (err) {
    console.error('DB error:', err)
    return c.json({ error: 'Database error' }, 500)
  }
})

Bun.serve({
  port: Number(PORT),
  fetch: app.fetch,
})

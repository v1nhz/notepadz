import { Hono } from 'hono'
import { z } from 'zod'
import { bearerToken } from '../../middleware/auth.js'
import { AppError, ok } from '../../lib/response.js'
import { validate } from '../../lib/validate.js'
import type { AppEnv } from '../../types.js'
import * as service from './service.js'

const username = z
  .string()
  .trim()
  .min(3)
  .max(32)
  .regex(/^[a-zA-Z0-9_.-]+$/, 'Only letters, numbers, _ . -')

// bcrypt chỉ dùng 72 byte đầu
const password = z
  .string()
  .min(8)
  .refine((v) => Buffer.byteLength(v) <= 72, 'Password too long (max 72 bytes)')

const registerBody = z.object({ username, password, syncCurrentData: z.boolean().default(false) })
const loginBody = z.object({ username: z.string().trim().min(1).max(64), password: z.string().min(1).max(200) })

const auth = new Hono<AppEnv>()

auth.post('/register', validate('json', registerBody), async (c) =>
  ok(c, await service.register(c.req.valid('json'), c.get('device')?.id), 201),
)

auth.post('/login', validate('json', loginBody), async (c) =>
  ok(c, await service.login(c.req.valid('json'), c.get('device')?.id)),
)

auth.post('/logout', (c) => {
  const token = bearerToken(c.req.header('Authorization'))
  if (token) service.logout(token)
  return ok(c)
})

auth.get('/me', (c) => {
  const user = c.get('user')
  if (!user) throw new AppError(401, 'UNAUTHORIZED', 'Not authenticated')
  return ok(c, user)
})

export default auth

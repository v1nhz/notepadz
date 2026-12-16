import type { Context } from 'hono'
import { createMiddleware } from 'hono/factory'
import { z } from 'zod'
import { db } from '../db/index.js'
import { devices } from '../db/schema.js'
import { AppError } from '../lib/response.js'
import type { AppEnv, Owner } from '../types.js'

const deviceIdSchema = z.uuid()

// Đọc X-Device-Id (nếu có), đăng ký thiết bị và cập nhật last_seen_at
export const device = createMiddleware<AppEnv>(async (c, next) => {
  const header = c.req.header('X-Device-Id')
  if (header !== undefined) {
    const parsed = deviceIdSchema.safeParse(header.trim().toLowerCase())
    if (!parsed.success) throw new AppError(400, 'INVALID_REQUEST', 'Invalid X-Device-Id')

    const now = new Date()
    const row = db
      .insert(devices)
      .values({ deviceId: parsed.data, userAgentRegister: c.req.header('User-Agent')?.slice(0, 255) })
      .onConflictDoUpdate({ target: devices.deviceId, set: { lastSeenAt: now } })
      .returning({ id: devices.id })
      .get()

    c.set('device', { id: row.id, deviceId: parsed.data })
  }
  await next()
})

// Route dữ liệu cần Guest (device) hoặc User (token)
export const requireIdentity = createMiddleware<AppEnv>(async (c, next) => {
  getOwner(c)
  await next()
})

export const getOwner = (c: Context<AppEnv>): Owner => {
  if (c.get('tokenInvalid')) throw new AppError(401, 'UNAUTHORIZED', 'Invalid or expired token')
  const user = c.get('user')
  const device = c.get('device')
  if (user) return { kind: 'user', userId: user.id, deviceId: device?.id }
  if (device) return { kind: 'guest', deviceId: device.id }
  throw new AppError(401, 'UNAUTHORIZED', 'Missing X-Device-Id or Authorization')
}

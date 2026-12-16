import { createMiddleware } from 'hono/factory'
import { authenticate } from '../api/auth/service.js'
import type { AppEnv } from '../types.js'

export const bearerToken = (header: string | undefined) => /^Bearer\s+(\S+)$/i.exec(header ?? '')?.[1]

// Token hợp lệ → set user. Token sai/hết hạn → đánh dấu để route dữ liệu trả 401
// (login/register vẫn dùng được khi client còn giữ token cũ).
export const auth = createMiddleware<AppEnv>(async (c, next) => {
  const header = c.req.header('Authorization')
  if (header) {
    const token = bearerToken(header)
    const user = token ? authenticate(token) : null
    if (user) c.set('user', user)
    else c.set('tokenInvalid', true)
  }
  await next()
})

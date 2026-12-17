import { Hono, type Context } from 'hono'
import { z } from 'zod'
import { getOwner } from '../../middleware/device.js'
import { ok } from '../../lib/response.js'
import { validate } from '../../lib/validate.js'
import type { AppEnv } from '../../types.js'
import * as service from './service.js'

export const LANGUAGES = [
  'plaintext', 'javascript', 'typescript', 'python', 'html', 'css', 'sql',
  'json', 'java', 'cpp', 'csharp', 'php', 'bash',
] as const

// Không trùng route webview/api
const RESERVED_SLUGS = ['api', 'static', 'login', 'register', 'config', 'health', 'share']

const slugSchema = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9_-]{3,64}$/, 'URL chỉ gồm chữ, số, "_" hoặc "-", dài 3–64 ký tự')
  .refine((v) => !RESERVED_SLUGS.includes(v.toLowerCase()), 'URL này đã được hệ thống dùng')

const itemBody = z.object({
  title: z
    .string()
    .trim()
    .max(200)
    .nullable()
    .optional()
    .transform((v) => (v === '' ? null : v)),
  content: z.string().max(1_000_000).optional(),
  language: z.enum(LANGUAGES).optional(),
  slug: slugSchema.optional(),
  isPublic: z.boolean().optional(),
})

const passwordBody = z.object({
  password: z
    .string()
    .min(4, 'Mật khẩu tối thiểu 4 ký tự')
    .refine((v) => Buffer.byteLength(v) <= 72, 'Mật khẩu tối đa 72 byte'),
})

const unlockToken = (c: Context<AppEnv>) => c.req.header('X-Unlock-Token') || undefined

const items = new Hono<AppEnv>()

items.get('/', (c) => ok(c, service.listItems(getOwner(c))))

items.post('/', validate('json', itemBody), (c) =>
  ok(c, service.createItem(getOwner(c), c.req.valid('json')), 201),
)

// Mỗi thao tác có 2 đường dẫn: theo id (chủ sở hữu) và theo slug (truy cập qua URL)
const refOf = (c: Context<AppEnv>): service.ItemRef => {
  const slug = c.req.param('slug')
  return slug !== undefined ? { slug } : { id: Number(c.req.param('id')) }
}

for (const base of ['/:id{[0-9]+}', '/s/:slug{[a-zA-Z0-9_-]{3,64}}']) {
  items.get(base, (c) => ok(c, service.getItem(getOwner(c), refOf(c), unlockToken(c))))

  items.put(base, validate('json', itemBody), (c) =>
    ok(c, service.updateItem(getOwner(c), refOf(c), c.req.valid('json'), unlockToken(c))),
  )

  items.delete(base, (c) => {
    service.deleteItem(getOwner(c), refOf(c), unlockToken(c))
    return ok(c)
  })

  items.post(`${base}/unlock`, validate('json', passwordBody), async (c) =>
    ok(c, await service.unlockItem(getOwner(c), refOf(c), c.req.valid('json').password)),
  )

  items.put(`${base}/lock`, validate('json', passwordBody), async (c) =>
    ok(c, await service.setLock(getOwner(c), refOf(c), c.req.valid('json').password, unlockToken(c))),
  )

  items.delete(`${base}/lock`, (c) => ok(c, service.removeLock(getOwner(c), refOf(c), unlockToken(c))))
}

export default items

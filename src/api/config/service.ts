import { and, eq, isNull } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../../db/index.js'
import { configs } from '../../db/schema.js'
import type { Owner } from '../../types.js'

export const configSchema = z.object({
  theme: z.enum(['light', 'dark']),
  fontSize: z.number().int().min(11).max(28),
  autoSave: z.boolean(),
  // Trạng thái public/private của item mới tạo
  defaultPublic: z.boolean(),
})

export type Config = z.infer<typeof configSchema>

export const DEFAULT_CONFIG: Config = { theme: 'light', fontSize: 16, autoSave: true, defaultPublic: true }

const ownerWhere = (owner: Owner) =>
  owner.kind === 'user'
    ? eq(configs.userId, owner.userId)
    : and(eq(configs.deviceId, owner.deviceId), isNull(configs.userId))

const findRow = (owner: Owner) => db.select().from(configs).where(ownerWhere(owner)).get()

// Bỏ qua field lạ/không hợp lệ trong dữ liệu cũ, bù bằng default
const normalize = (data: unknown): Config => {
  const result: Config = { ...DEFAULT_CONFIG }
  if (data && typeof data === 'object') {
    for (const key of Object.keys(configSchema.shape) as (keyof Config)[]) {
      const parsed = configSchema.shape[key].safeParse((data as Record<string, unknown>)[key])
      if (parsed.success) Object.assign(result, { [key]: parsed.data })
    }
  }
  return result
}

export const getConfig = (owner: Owner) => normalize(findRow(owner)?.data)

export const updateConfig = (owner: Owner, patch: Partial<Config>) => {
  const row = findRow(owner)
  const next = { ...normalize(row?.data), ...patch }
  if (row) {
    db.update(configs).set({ data: next }).where(eq(configs.id, row.id)).run()
  } else {
    db.insert(configs)
      .values({
        deviceId: owner.deviceId ?? null,
        userId: owner.kind === 'user' ? owner.userId : null,
        data: next,
      })
      .run()
  }
  return next
}

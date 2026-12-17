import { sql } from 'drizzle-orm'
import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'

const timestamp = (name: string) => integer(name, { mode: 'timestamp_ms' })
const createdAt = () => timestamp('created_at').notNull().$defaultFn(() => new Date())
const updatedAt = () =>
  timestamp('updated_at')
    .notNull()
    .$defaultFn(() => new Date())
    .$onUpdateFn(() => new Date())

export const users = sqliteTable('users', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  username: text('username').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const devices = sqliteTable('devices', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  deviceId: text('device_id', { length: 64 }).notNull().unique(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  type: text('type', { enum: ['guest', 'user'] }).notNull().default('guest'),
  userAgentRegister: text('user_agent_register'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  lastSeenAt: timestamp('last_seen_at').notNull().$defaultFn(() => new Date()),
})

export const sessions = sqliteTable(
  'sessions',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    deviceId: integer('device_id').references(() => devices.id, { onDelete: 'set null' }),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: createdAt(),
    lastUsedAt: timestamp('last_used_at').notNull().$defaultFn(() => new Date()),
  },
  (t) => [index('sessions_user_idx').on(t.userId)],
)

export const items = sqliteTable(
  'items',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    deviceId: integer('device_id')
      .notNull()
      .references(() => devices.id),
    userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
    slug: text('slug').unique(),
    title: text('title'),
    content: text('content').notNull().default(''),
    language: text('language').notNull().default('plaintext'),
    passwordHash: text('password_hash'),
    // Public: ai có URL cũng xem/sửa được; private: chỉ chủ sở hữu
    isPublic: integer('is_public', { mode: 'boolean' }).notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: timestamp('deleted_at'),
  },
  (t) => [
    index('items_user_updated_idx').on(t.userId, t.updatedAt),
    index('items_device_updated_idx').on(t.deviceId, t.updatedAt),
  ],
)

// Token mở khóa item (hiệu lực 1 ngày), lưu dạng sha256
export const itemUnlocks = sqliteTable(
  'item_unlocks',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    itemId: integer('item_id')
      .notNull()
      .references(() => items.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('item_unlocks_item_idx').on(t.itemId)],
)

export const configs = sqliteTable(
  'configs',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    deviceId: integer('device_id').references(() => devices.id),
    userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
    data: text('data', { mode: 'json' }).notNull().$type<Record<string, unknown>>(),
    updatedAt: updatedAt(),
  },
  // 1 config/user; 1 config Guest/device (bản ghi đã sync sang user không chặn Guest mới)
  (t) => [
    uniqueIndex('configs_user_uq').on(t.userId),
    uniqueIndex('configs_guest_device_uq').on(t.deviceId).where(sql`${t.userId} IS NULL`),
  ],
)

import { randomInt } from 'node:crypto'
import { and, desc, eq, gt, isNull } from 'drizzle-orm'
import { db } from '../../db/index.js'
import { itemUnlocks, items } from '../../db/schema.js'
import { generateToken, hashPassword, hashToken, verifyPassword } from '../../lib/auth.js'
import { AppError } from '../../lib/response.js'
import { getConfig } from '../config/service.js'
import type { Owner } from '../../types.js'

export type ItemInput = {
  title?: string | null
  content?: string
  language?: string
  slug?: string
  isPublic?: boolean
}

// Truy cập theo id: chỉ chủ sở hữu. Theo slug (URL): chủ sở hữu, hoặc bất kỳ ai nếu item public
export type ItemRef = { id: number } | { slug: string }

const columns = {
  id: items.id,
  slug: items.slug,
  title: items.title,
  content: items.content,
  language: items.language,
  passwordHash: items.passwordHash,
  isPublic: items.isPublic,
  createdAt: items.createdAt,
  updatedAt: items.updatedAt,
}

type Row = { content: string; passwordHash: string | null; isPublic: boolean } & Record<string, unknown>
type Resolved = { row: Row & { id: number; slug: string | null }; owned: boolean }

// Không bao giờ trả password_hash; item khóa chưa mở → content = null
const present = ({ passwordHash, ...item }: Row, unlocked: boolean, owned = true) => ({
  ...item,
  owned,
  locked: passwordHash !== null,
  content: passwordHash !== null && !unlocked ? null : item.content,
})

const UNLOCK_TTL_MS = 24 * 60 * 60 * 1000

// Ownership: User theo user_id; Guest theo device và chưa thuộc user nào
const visible = (owner: Owner, id?: number) =>
  and(
    owner.kind === 'user'
      ? eq(items.userId, owner.userId)
      : and(eq(items.deviceId, owner.deviceId), isNull(items.userId)),
    isNull(items.deletedAt),
    id === undefined ? undefined : eq(items.id, id),
  )

const alive = (id: number) => and(eq(items.id, id), isNull(items.deletedAt))

const notFound = () => new AppError(404, 'NOT_FOUND', 'Item not found')
const ownerOnly = () => new AppError(403, 'FORBIDDEN', 'Only the owner can perform this action')

const SLUG_CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789'
const slugTaken = (slug: string) =>
  !!db.select({ id: items.id }).from(items).where(eq(items.slug, slug)).get()

const randomSlug = () => {
  for (;;) {
    const slug = Array.from({ length: 7 }, () => SLUG_CHARS[randomInt(SLUG_CHARS.length)]).join('')
    if (!slugTaken(slug)) return slug
  }
}

const slugConflict = () => new AppError(409, 'CONFLICT', 'URL is already in use')

// Slug unique toàn hệ thống (kể cả item đã xóa mềm)
const isUniqueError = (e: unknown) =>
  e instanceof Error && 'code' in e && e.code === 'SQLITE_CONSTRAINT_UNIQUE'

export const listItems = (owner: Owner) =>
  db
    .select(columns)
    .from(items)
    .where(visible(owner))
    .orderBy(desc(items.updatedAt))
    .all()
    .map((row) => present(row, false))

const resolve = (owner: Owner, ref: ItemRef): Resolved => {
  if ('id' in ref) {
    const row = db.select(columns).from(items).where(visible(owner, ref.id)).get()
    if (!row) throw notFound()
    return { row, owned: true }
  }
  const found = db
    .select({ ...columns, userId: items.userId, deviceId: items.deviceId })
    .from(items)
    .where(and(eq(items.slug, ref.slug), isNull(items.deletedAt)))
    .get()
  if (!found) throw notFound()
  const { userId, deviceId, ...row } = found
  const owned =
    owner.kind === 'user' ? userId === owner.userId : userId === null && deviceId === owner.deviceId
  // Item private: chỉ chủ sở hữu; item public: ai có URL cũng xem/sửa được.
  // Item có mật khẩu: ai có URL đều vào được, thao tác cần nhập đúng mật khẩu (resolveAccessible)
  if (!owned && !row.isPublic && row.passwordHash === null) {
    if (owner.kind !== 'user' && userId !== null) {
      throw new AppError(401, 'LOGIN_REQUIRED', 'This note belongs to an account, please log in')
    }
    throw new AppError(403, 'FORBIDDEN', 'You do not have access to this note')
  }
  return { row, owned }
}

const isUnlocked = (id: number, token?: string) =>
  !!token &&
  !!db
    .select({ id: itemUnlocks.id })
    .from(itemUnlocks)
    .where(
      and(
        eq(itemUnlocks.itemId, id),
        eq(itemUnlocks.tokenHash, hashToken(token)),
        gt(itemUnlocks.expiresAt, new Date()),
      ),
    )
    .get()

// Item có mật khẩu: mọi thao tác cần unlock token còn hạn
const resolveAccessible = (owner: Owner, ref: ItemRef, unlockToken?: string) => {
  const resolved = resolve(owner, ref)
  if (resolved.row.passwordHash !== null && !isUnlocked(resolved.row.id, unlockToken)) {
    throw new AppError(403, 'LOCKED', 'This note is locked, password required')
  }
  return resolved
}

const issueUnlock = (itemId: number) => {
  const token = generateToken()
  const expiresAt = new Date(Date.now() + UNLOCK_TTL_MS)
  db.insert(itemUnlocks).values({ itemId, tokenHash: hashToken(token), expiresAt }).run()
  return { unlockToken: token, expiresAt }
}

// Item khóa chưa mở vẫn trả metadata (content = null) để client hiện form nhập mật khẩu
export const getItem = (owner: Owner, ref: ItemRef, unlockToken?: string) => {
  const { row, owned } = resolve(owner, ref)
  return present(row, row.passwordHash === null || isUnlocked(row.id, unlockToken), owned)
}

export const createItem = (owner: Owner, { isPublic: _ignored, ...data }: ItemInput) => {
  if (!owner.deviceId) throw new AppError(400, 'INVALID_REQUEST', 'X-Device-Id is required')
  if (data.slug && slugTaken(data.slug)) throw slugConflict()
  try {
    const row = db
      .insert(items)
      .values({
        deviceId: owner.deviceId,
        userId: owner.kind === 'user' ? owner.userId : null,
        slug: data.slug ?? randomSlug(),
        title: data.title ?? null,
        content: data.content ?? '',
        language: data.language ?? 'plaintext',
        // Theo config tại thời điểm tạo
        isPublic: getConfig(owner).defaultPublic,
      })
      .returning(columns)
      .get()
    return present(row, true)
  } catch (e) {
    if (isUniqueError(e)) throw slugConflict()
    throw e
  }
}

export const updateItem = (owner: Owner, ref: ItemRef, data: ItemInput, unlockToken?: string) => {
  const { row: current, owned } = resolveAccessible(owner, ref, unlockToken)
  if (Object.keys(data).length === 0) return present(current, true, owned)
  if (data.isPublic !== undefined && data.isPublic !== current.isPublic && !owned) throw ownerOnly()
  if (data.slug !== undefined && data.slug !== current.slug) {
    if (!owned) throw ownerOnly()
    if (slugTaken(data.slug)) throw slugConflict()
  }
  let item
  try {
    item = db.update(items).set(data).where(alive(current.id)).returning(columns).get()
  } catch (e) {
    if (isUniqueError(e)) throw slugConflict()
    throw e
  }
  if (!item) throw notFound()
  return present(item, true, owned)
}

export const deleteItem = (owner: Owner, ref: ItemRef, unlockToken?: string) => {
  const { row, owned } = resolveAccessible(owner, ref, unlockToken)
  if (!owned) throw ownerOnly()
  const deleted = db
    .update(items)
    .set({ deletedAt: new Date() })
    .where(alive(row.id))
    .returning({ id: items.id })
    .get()
  if (!deleted) throw notFound()
}

export const unlockItem = async (owner: Owner, ref: ItemRef, password: string) => {
  const { row, owned } = resolve(owner, ref)
  if (row.passwordHash === null) {
    return { item: present(row, true, owned), unlockToken: null, expiresAt: null }
  }
  if (!(await verifyPassword(password, row.passwordHash))) {
    throw new AppError(403, 'WRONG_PASSWORD', 'Incorrect password')
  }
  return { item: present(row, true, owned), ...issueUnlock(row.id) }
}

// Đặt/đổi mật khẩu (chỉ chủ sở hữu): token cũ bị hủy, cấp token mới cho người vừa đặt
export const setLock = async (owner: Owner, ref: ItemRef, password: string, unlockToken?: string) => {
  const { row: current, owned } = resolveAccessible(owner, ref, unlockToken)
  if (!owned) throw ownerOnly()
  const passwordHash = await hashPassword(password)
  return db.transaction((tx) => {
    tx.delete(itemUnlocks).where(eq(itemUnlocks.itemId, current.id)).run()
    const row = tx.update(items).set({ passwordHash }).where(alive(current.id)).returning(columns).get()
    if (!row) throw notFound()
    return { item: present(row, true), ...issueUnlock(current.id) }
  })
}

export const removeLock = (owner: Owner, ref: ItemRef, unlockToken?: string) => {
  const { row: current, owned } = resolveAccessible(owner, ref, unlockToken)
  if (!owned) throw ownerOnly()
  return db.transaction((tx) => {
    tx.delete(itemUnlocks).where(eq(itemUnlocks.itemId, current.id)).run()
    const row = tx.update(items).set({ passwordHash: null }).where(alive(current.id)).returning(columns).get()
    if (!row) throw notFound()
    return present(row, true)
  })
}

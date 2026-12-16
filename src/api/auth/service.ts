import { and, eq, gt, isNull } from 'drizzle-orm'
import { db } from '../../db/index.js'
import { configs, devices, items, sessions, users } from '../../db/schema.js'
import { DUMMY_HASH, generateToken, hashPassword, hashToken, verifyPassword } from '../../lib/auth.js'
import { AppError } from '../../lib/response.js'

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]
type PublicUser = { id: number; username: string }

const SESSION_MAX_AGE_MS = Number(process.env.SESSION_MAX_AGE ?? 604800) * 1000

const usernameTaken = () => new AppError(409, 'CONFLICT', 'Username already exists')

const createSession = (tx: Tx, userId: number, deviceId: number | undefined) => {
  const token = generateToken()
  tx.insert(sessions)
    .values({
      userId,
      deviceId: deviceId ?? null,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + SESSION_MAX_AGE_MS),
    })
    .run()
  if (deviceId) tx.update(devices).set({ userId, type: 'user' }).where(eq(devices.id, deviceId)).run()
  return token
}

export const register = async (
  input: { username: string; password: string; syncCurrentData: boolean },
  deviceId: number | undefined,
) => {
  if (input.syncCurrentData && !deviceId) {
    throw new AppError(400, 'INVALID_REQUEST', 'X-Device-Id is required to sync data')
  }
  if (db.select({ id: users.id }).from(users).where(eq(users.username, input.username)).get()) {
    throw usernameTaken()
  }
  const passwordHash = await hashPassword(input.password)

  try {
    // User + sync + session trong 1 transaction: lỗi bất kỳ bước nào → rollback
    return db.transaction((tx) => {
      const user = tx
        .insert(users)
        .values({ username: input.username, passwordHash })
        .returning({ id: users.id, username: users.username })
        .get()

      if (input.syncCurrentData && deviceId) {
        tx.update(items)
          .set({ userId: user.id })
          .where(and(eq(items.deviceId, deviceId), isNull(items.userId)))
          .run()
        tx.update(configs)
          .set({ userId: user.id })
          .where(and(eq(configs.deviceId, deviceId), isNull(configs.userId)))
          .run()
      }

      return { user, token: createSession(tx, user.id, deviceId) }
    })
  } catch (err) {
    if (err instanceof Error && 'code' in err && err.code === 'SQLITE_CONSTRAINT_UNIQUE' && err.message.includes('users.username')) {
      throw usernameTaken()
    }
    throw err
  }
}

export const login = async (input: { username: string; password: string }, deviceId: number | undefined) => {
  const user = db.select().from(users).where(eq(users.username, input.username)).get()
  const valid = await verifyPassword(input.password, user?.passwordHash ?? DUMMY_HASH)
  if (!user || !valid) throw new AppError(401, 'UNAUTHORIZED', 'Invalid username or password')

  const token = db.transaction((tx) => createSession(tx, user.id, deviceId))
  return { user: { id: user.id, username: user.username } satisfies PublicUser, token }
}

export const authenticate = (token: string): PublicUser | null => {
  const row = db
    .select({ id: users.id, username: users.username, sessionId: sessions.id })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date())))
    .get()
  if (!row) return null
  db.update(sessions).set({ lastUsedAt: new Date() }).where(eq(sessions.id, row.sessionId)).run()
  return { id: row.id, username: row.username }
}

export const logout = (token: string) => {
  db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token))).run()
}

import { eq } from 'drizzle-orm'
import { db } from './index.js'
import { users } from './schema.js'
import { hashPassword } from '../lib/auth.js'

const username = process.env.SEED_ADMIN_USERNAME
const password = process.env.SEED_ADMIN_PASSWORD

if (!username || !password) {
  console.error('Missing SEED_ADMIN_USERNAME / SEED_ADMIN_PASSWORD')
  process.exit(1)
}
if (process.env.NODE_ENV === 'production' && password === 'change-me') {
  console.error('Refusing to seed default password in production')
  process.exit(1)
}

const existing = db.select({ id: users.id }).from(users).where(eq(users.username, username)).get()
if (existing) {
  console.log(`User "${username}" already exists`)
} else {
  db.insert(users).values({ username, passwordHash: await hashPassword(password) }).run()
  console.log(`Created user "${username}"`)
}

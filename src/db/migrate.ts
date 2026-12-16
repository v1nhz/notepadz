// Chạy migration khi deploy (không cần drizzle-kit, là devDependency)
import 'dotenv/config'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { db } from './index.js'

migrate(db, { migrationsFolder: 'src/db/migrations' })
console.log('Migrations applied')

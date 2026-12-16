# Notepad — Tech Stack

## 1. Tổng quan

| Lớp | Công nghệ | Ghi chú |
|---|---|---|
| Runtime | Node.js 20+ | |
| Ngôn ngữ | TypeScript (strict) | Không dùng `any` nếu không cần |
| Web framework | Hono + `@hono/node-server` | 1 server phục vụ cả API và WebView |
| Database | SQLite (`better-sqlite3`) | File `data/notepad.db` |
| ORM / Migration | Drizzle ORM + Drizzle Kit | Có thể chuyển PostgreSQL sau |
| Validation | Zod + `@hono/zod-validator` | |
| Password hash | `bcryptjs` | Hoặc Argon2 |
| Token | `crypto.randomBytes` + SHA-256 hash | Không dùng thư viện JWT |
| Frontend | HTML + CSS + Vanilla JS | Không React/Vue |
| Dev | `tsx` (watch) | |
| Build | `tsc` | |

Không dùng: Redis, PostgreSQL, Docker, JWT library, framework frontend.

## 2. Kiến trúc

```text
Browser (HTML/CSS/Vanilla JS)
   │  X-Device-Id / Authorization: Bearer
   ▼
Hono (src/index.ts)
   ├── /api/*     → middleware (device, auth) → route → service → Drizzle → SQLite
   ├── /static/*  → serveStatic
   └── /*         → WebView pages
```

Quy tắc: `route → service → db`. Không query DB trong route, không business logic trong `index.ts`.

## 3. Cấu trúc thư mục

```text
src/
├── index.ts
├── api/
│   ├── index.ts
│   ├── auth/    route.ts, service.ts
│   ├── items/   route.ts, service.ts
│   └── config/  route.ts, service.ts
├── db/
│   ├── index.ts
│   ├── schema.ts
│   ├── seed.ts
│   └── migrations/
├── middleware/
│   ├── device.ts      # đọc X-Device-Id, upsert devices
│   └── auth.ts        # đọc Bearer, validate session, set owner vào context
├── lib/
│   ├── auth.ts        # hash password, tạo/hash token
│   └── response.ts    # ok()/fail()
└── webview/
    ├── route.ts
    ├── pages/   index.html, login.html, register.html, config.html
    └── public/
        ├── css/app.css
        └── js/  api.js, app.js, login.js, register.js, config.js
data/.gitkeep
drizzle.config.ts
```

## 4. Ownership trong middleware

```ts
type Owner =
  | { kind: 'user'; userId: number; deviceId?: number }
  | { kind: 'guest'; deviceId: number }
```
Service nhận `Owner` và tự tạo điều kiện `WHERE`:
- user → `user_id = :userId`
- guest → `device_id = :deviceId AND user_id IS NULL`

Luôn kèm `deleted_at IS NULL` với items.

## 5. Token / Session

```text
token     = randomBytes(32).toString('base64url')   → trả cho client
token_hash = sha256(token)                          → lưu sessions.token_hash
expires_at = now + SESSION_MAX_AGE
```
Validate: hash token từ header → tìm session chưa hết hạn → lấy user, cập nhật `last_used_at`. Logout: xóa session.

## 6. Environment

`.env.example`:
```env
NODE_ENV=development
PORT=3000
DATABASE_URL=./data/notepad.db
SESSION_MAX_AGE=604800
SEED_ADMIN_USERNAME=admin
SEED_ADMIN_PASSWORD=change-me
```
`.env`, `data/*.db` nằm trong `.gitignore`.

## 7. Scripts

| Script | Lệnh |
|---|---|
| `dev` | `tsx watch src/index.ts` |
| `build` | `tsc` |
| `start` | `node dist/index.js` |
| `typecheck` | `tsc --noEmit` |
| `db:generate` | `drizzle-kit generate` |
| `db:migrate` | `drizzle-kit migrate` |
| `db:studio` | `drizzle-kit studio` |
| `db:seed` | `tsx src/db/seed.ts` |

Chạy từ đầu:
```bash
npm install
npm run db:migrate
npm run db:seed
npm run dev   # http://localhost:3000
```

## 8. Dependencies

```text
dependencies:    hono @hono/node-server @hono/zod-validator zod
                 drizzle-orm better-sqlite3 bcryptjs dotenv
devDependencies: typescript tsx drizzle-kit @types/node
                 @types/better-sqlite3 @types/bcryptjs
```

## 9. Định hướng mở rộng
- SQLite → PostgreSQL: đổi driver + `drizzle.config.ts` + migration; tránh SQL đặc thù SQLite.
- Search client-side → server-side khi số note lớn.

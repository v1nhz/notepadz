# Notepad

Ứng dụng ghi chú trên web: mỗi ghi chú có URL ngắn riêng, chia sẻ được qua link, khóa bằng mật khẩu, dùng được không cần tài khoản (Guest) hoặc đăng nhập để đồng bộ.

## Tính năng

- **Guest / User**: Guest nhận diện bằng `deviceId` (localStorage). Đăng ký có thể chuyển toàn bộ ghi chú & cài đặt của thiết bị sang tài khoản.
- **URL ngắn**: mở `/` → tạo ghi chú mới `/<slug>` (7 ký tự). Đổi URL qua popup.
- **Chia sẻ qua URL**: người có link xem & sửa ghi chú của Guest; ghi chú thuộc tài khoản yêu cầu đăng nhập.
- **Khóa mật khẩu** (bcrypt): phải nhập mật khẩu để xem/sửa; nhớ 1 ngày trên thiết bị.
- **Share Link** `/share/<slug>`: trang chỉ xem (Code có highlight + số dòng / Markdown, zoom).
- **Chạy HTML** `/h/<slug>`: chạy nội dung như trang HTML trong iframe sandbox (cô lập với app).
- Editor: highlight cú pháp 13 ngôn ngữ, số dòng, Markdown preview (DOMPurify), auto-save, `Ctrl/Cmd+S`, tải file, dark mode, cỡ chữ.

## Stack

Node.js 24 · [Hono](https://hono.dev) · TypeScript · SQLite (better-sqlite3) · Drizzle ORM · Zod · HTML/CSS/JS thuần.

## Chạy local

Yêu cầu: Node.js 24 (xem `.nvmrc`).

```bash
nvm use
npm install
cp .env.example .env
npm run db:migrate
npm run db:seed      # tùy chọn: tạo admin từ SEED_ADMIN_*
npm run dev          # http://localhost:3000
```

> Đổi phiên bản Node sau khi cài → chạy `npm rebuild better-sqlite3`.

### Scripts

| Script | Mô tả |
|---|---|
| `npm run dev` | Chạy dev (tsx watch) |
| `npm run build` | Compile TypeScript → `dist/` |
| `npm start` | Chạy bản build |
| `npm run start:prod` | Chạy migration rồi start (dùng khi deploy) |
| `npm run typecheck` | Kiểm tra kiểu |
| `npm run db:generate` | Tạo migration từ `src/db/schema.ts` |
| `npm run db:migrate` | Áp dụng migration |
| `npm run db:studio` | Drizzle Studio |
| `npm run db:seed` | Tạo admin (idempotent) |

### Biến môi trường

| Biến | Mặc định | Mô tả |
|---|---|---|
| `NODE_ENV` | `development` | `production`: tắt request log, chặn seed với mật khẩu `change-me` |
| `PORT` | `3000` | Cổng HTTP |
| `DATABASE_URL` | `./data/notepad.db` | Đường dẫn file SQLite |
| `SESSION_MAX_AGE` | `604800` | Thời hạn phiên đăng nhập (giây) |
| `SEED_ADMIN_USERNAME` / `SEED_ADMIN_PASSWORD` | — | Tài khoản admin cho `db:seed` |

## Docker

```bash
docker compose up -d --build     # http://localhost:3210
```

Hoặc không dùng compose:

```bash
docker build -t notepad .
docker run -d -p 3210:3210 -v notepad-data:/app/data notepad
```

- Container chạy ở port `3210` (đổi bằng biến `PORT` + mapping port).
- Container tự chạy migration khi khởi động; dữ liệu SQLite nằm trong volume `/app/data`.
- Chạy với user `node` (không phải root), có `HEALTHCHECK` gọi `/api/health`.
- Tạo admin trong container:

  ```bash
  docker compose exec -e SEED_ADMIN_USERNAME=admin -e SEED_ADMIN_PASSWORD='<mật-khẩu-mạnh>' notepad node dist/db/seed.js
  ```

## Cấu trúc

```
src/
  index.ts            # App Hono: security headers, static, error handler
  api/                # /api: auth, items, config (route + service)
  db/                 # schema, migrations, migrate.ts, seed.ts
  lib/                # auth (bcrypt, token), response, validate
  middleware/         # device (X-Device-Id), auth (Bearer)
  webview/            # pages/*.html + public/ (css, js)
docs/                 # business.md (nghiệp vụ), stack.md
```

## Routes

| Trang | Mô tả |
|---|---|
| `/` | Tạo ghi chú mới và chuyển tới `/<slug>` |
| `/<slug>` | Editor của ghi chú |
| `/share/<slug>` | Trang chỉ xem |
| `/h/<slug>` | Chạy nội dung như HTML (sandbox) |
| `/login`, `/register`, `/config` | Đăng nhập, đăng ký, cài đặt |

API dưới `/api` (`/auth`, `/items`, `/config`, `/health`). Item truy cập theo id (chỉ chủ sở hữu) hoặc theo slug `/api/items/s/<slug>`. Chi tiết nghiệp vụ & quy tắc quyền: [`docs/business.md`](docs/business.md).

## Bảo mật

- Mật khẩu & mật khẩu ghi chú hash bằng bcrypt; token phiên/mở khóa chỉ lưu sha256 trong DB, có hạn dùng.
- Nội dung ghi chú render bằng `textContent`; Markdown qua DOMPurify; HTML chạy trong iframe `sandbox` không có `allow-same-origin`.
- Chưa có: giới hạn số lần đăng nhập/nhập mật khẩu sai, dọn phiên hết hạn, đồng bộ realtime. Khi deploy nên đặt sau reverse proxy có HTTPS.

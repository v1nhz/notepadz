# Notepad — Checklist

> Nghiệp vụ: `docs/business.md` · Stack: `docs/stack.md`
> Quyết định khi tài liệu mâu thuẫn: `docs/business.md` mục 9.

## 1. Setup
- [x] `package.json`, `tsconfig.json` (strict)
- [x] Cài Hono, @hono/node-server, Drizzle, better-sqlite3, Zod, bcryptjs, tsx
- [x] `.env.example`, `.gitignore` (`.env`, `data/*.db`, `dist/`)
- [x] Scripts: dev, build, start, typecheck, db:generate, db:migrate, db:seed
- [x] `src/index.ts` mount `/api`, `/static`, WebView
- [x] `lib/response.ts` + global error handler
- [x] `GET /api/health`

## 2. Database
- [x] Schema `devices`
- [x] Schema `users`
- [x] Schema `sessions` (`token_hash`, `expires_at`)
- [x] Schema `items` (`device_id`, `user_id?`, `language`, `deleted_at?`)
- [x] Schema `configs` (`device_id?`, `user_id?`, `data` JSON)
- [x] Index items/sessions
- [x] Generate + run migration
- [x] Seed admin từ env

## 3. Guest / Device
- [x] Frontend tạo `deviceId` (`crypto.randomUUID`) nếu chưa có
- [x] `api.js` tự gắn `X-Device-Id` + `Authorization`
- [x] Middleware device: validate UUID, upsert `devices`, cập nhật `last_seen_at`
- [x] Thiếu cả token và deviceId → 400/401

## 4. Items
- [x] Service nhận `Owner`, filter theo owner + `deleted_at IS NULL`
- [x] List (`updated_at DESC`)
- [x] Get (không thuộc owner → 404)
- [x] Create
- [x] Update (cập nhật `updated_at`)
- [x] Delete (soft delete)
- [x] Validate body bằng Zod

## 5. Config
- [x] Get (chưa có → default)
- [x] Update (upsert, chỉ field cho phép)
- [x] Guest theo device, User theo user

## 6. Auth
- [x] Hash password bcrypt
- [x] Tạo token random + lưu hash
- [x] Register (username unique → 409)
- [x] Register + `syncCurrentData` trong 1 transaction (items + config)
- [x] Login (lỗi chung khi sai)
- [x] Middleware auth: Bearer → session hợp lệ → user
- [x] Token hết hạn/không hợp lệ → 401
- [x] `GET /api/auth/me`
- [x] Logout: xóa session

## 7. WebView
- [x] Giao diện theo `docs/demo/notepad.html`
- [x] `/` sidebar + editor (sidebar ẩn mặc định trên mobile)
- [x] New / Select / Rename / Delete (confirm)
- [x] Ngôn ngữ + highlight theo từng note
- [x] Khóa bằng mật khẩu (bcrypt, unlock 1 ngày), tải xuống, Markdown preview (DOMPurify)
- [x] Share / Editable Link (base64 trong URL → tạo note mới)
- [x] Nối UI với `/api/items` (bỏ `notepad_notes` trong localStorage)
- [x] Auto-save debounce, không request song song (Ctrl/Cmd+S khi tắt)
- [x] Search client-side
- [x] Hiển thị trạng thái lưu (Chưa lưu / Đang lưu / thời gian)
- [x] `/login`
- [x] `/register` + checkbox sync
- [x] `/config` (theme, font size, auto-save)
- [x] Menu User: tên + Logout / nút Login khi Guest
- [x] Startup: token không hợp lệ → xóa token → Guest
- [x] Logout giữ `deviceId`
- [x] Loading / empty / error state
- [x] Dark/light theme, responsive mobile
- [x] Render note bằng `textContent` (chống XSS)

## 8. Security
- [x] Không dùng `userId` từ request để xác định owner
- [x] Không log password / token / Authorization
- [x] Không trả stack trace ở production
- [x] Security headers (`hono/secure-headers`), body limit 2MB
- [x] Không commit secret / `.env` / DB

## 9. Verification
- [x] `npm run typecheck`, `npm run build`
- [x] Fresh DB: `db:migrate` + `db:seed` chạy được
- [x] Guest CRUD hoạt động
- [x] Guest A không đọc được item Guest B
- [x] Register có sync → item chuyển sang user
- [x] Register không sync → item Guest giữ nguyên
- [x] Register lỗi → rollback, không tạo user
- [x] Login / me / logout hoạt động
- [x] User A không đọc/sửa/xóa item User B
- [x] Logout → về Guest, cùng `deviceId`
- [x] Refresh vẫn giữ phiên + config
- [x] Auto-save, search, config hoạt động

## Trạng thái

| Phase | Status |
|---|---|
| Setup | ☑ |
| Database | ☑ |
| Guest / Device | ☑ |
| Items | ☑ |
| Config | ☑ |
| Auth | ☑ |
| WebView | ☑ |
| Security | ☑ |
| Verification | ☑ |

### Notes
<!-- Chỉ ghi quyết định quan trọng hoặc blocker. -->
- Máy dev đang dùng Node 18.20.8 (stack yêu cầu 20+) — chạy OK, nên nâng cấp.
- Chưa có: rate limit login, dọn session hết hạn, cấu hình production (Secure/HTTPS, thư mục data) — ngoài MVP.
- `npm start` đọc HTML/static từ `src/webview` → khi deploy cần giữ thư mục `src/webview`.

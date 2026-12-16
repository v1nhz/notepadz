# Notepad — Tài liệu nghiệp vụ

> Nguồn: `feature.md`, `authen-logic.md`, `sql.md`. Khi mâu thuẫn, ưu tiên `authen-logic.md` + `sql.md` (xem mục 9).

## 1. Tổng quan

Web Notepad đơn giản: tạo, sửa, xóa, tìm kiếm ghi chú. Không bắt buộc đăng nhập — mọi người dùng mặc định là **Guest**, có thể đăng ký/đăng nhập để dữ liệu gắn với tài khoản.

## 2. Đối tượng sử dụng

| Vai trò | Định danh | Phạm vi dữ liệu |
|---|---|---|
| Guest | `deviceId` (UUID, `localStorage.deviceId`) | `items.device_id = currentDevice AND user_id IS NULL` |
| User | `token` (`localStorage.token`, header `Authorization: Bearer`) | `items.user_id = authenticatedUser.id` |

## 3. Chức năng

### 3.1. Thiết bị (Device)
- Lần đầu mở app: tạo `deviceId = crypto.randomUUID()`, lưu localStorage, đăng ký vào bảng `devices`.
- Không tạo lại nếu localStorage vẫn còn.
- Cập nhật `last_seen_at` mỗi lần thiết bị gọi API.
- Logout **không** xóa `deviceId`.

### 3.2. Ghi chú (Items)
| Chức năng | Mô tả | Quy tắc |
|---|---|---|
| Danh sách | Sắp xếp `updated_at DESC` | Chỉ item của owner, bỏ item `deleted_at != NULL` |
| Xem | Load title/content | Theo id: không thuộc owner → `404`. Theo URL (`/api/items/s/:slug`): xem mục 3.3 |
| Tạo | Nút "+ New" → `POST /api/items` | Thêm vào sidebar, chọn & focus |
| Sửa | Nút Save hoặc auto-save | Cập nhật `updated_at`, hiển thị "Saved" |
| Auto-save | Khi `config.autoSave = true` | Debounce 500–1000ms, không gửi request song song |
| Xóa | Confirm "Are you sure?" | Soft delete: set `deleted_at` |
| Tìm kiếm | Lọc title/content | Client-side ở MVP |
| Đổi tên | Nút bút chì → popup | Title rỗng → hiển thị dòng đầu tiên hoặc "Untitled" |
| URL rút gọn | Mỗi note có `domain/<slug>` (7 ký tự `[a-z0-9]` ngẫu nhiên); mở `/` → luôn tạo note nháp mới với URL riêng; nút 🌐 → popup đổi URL + Copy | Slug unique toàn hệ thống (kể cả note đã xóa), `[a-zA-Z0-9_-]` 3–64 ký tự, cấm `api, static, login, register, config, health, share`; trùng → 409. Note nháp chỉ lưu khi bắt đầu gõ |
| Ngôn ngữ | Dropdown chọn ngôn ngữ, highlight cú pháp | Lưu theo từng note (`language`) |
| Khóa bằng mật khẩu | Nút khóa → popup đặt mật khẩu (4 ký tự–72 byte, bcrypt). Note khóa: popup đổi mật khẩu / Gỡ khóa / Khóa lại ngay | Server không trả `content` của note khóa (list luôn `null`); GET/PUT/DELETE/đổi mật khẩu cần header `X-Unlock-Token`. Nhập đúng mật khẩu → token 24h (lưu sha256 ở `item_unlocks`, client lưu `localStorage.unlocks`). Đổi/gỡ mật khẩu → hủy mọi token của note |
| Editable Link | Mã hóa nội dung (base64) vào URL `#...` | Mở link → tạo note mới từ nội dung; không qua server |
| Share Link | Copy `domain/share/<slug>` (note nháp được lưu trước) | Trang chỉ xem: không toolbar/sidebar/footer, chỉ nút +/−, MarkDown, Code. Quyền truy cập như mục 3.3 (khóa → nhập mật khẩu; note của User → yêu cầu đăng nhập) |
| Chạy HTML | `domain/h/<slug>` chạy nội dung note như trang HTML | Render trong `<iframe sandbox>` không có `allow-same-origin` (origin riêng): script của note không đọc được token/localStorage, DOM trang, hay API theo quyền người xem. Quyền truy cập như Share Link |
| Tải xuống | Tải file theo đuôi của ngôn ngữ | Client-side |
| Xem trước Markdown | Render Markdown | Markdown phải sanitize (DOMPurify) |

- `title` nullable, `content` bắt buộc (có thể rỗng).

### 3.3. Cấu hình (Config)
- Trường: `theme` (`light`|`dark`), `fontSize` (số nguyên 11–28), `autoSave` (bool).
- `autoSave = false`: chỉ lưu khi nhấn Ctrl/Cmd + S.
- Default: `{ "theme": "light", "fontSize": 16, "autoSave": true }` khi chưa có bản ghi.
- Guest: config theo device. User: config theo user.
- Chỉ chấp nhận các field cho phép.

### 3.4. Đăng ký (Register)
Form: Username, Password, Confirm Password, checkbox **Đồng bộ dữ liệu hiện tại** (`syncCurrentData`, mặc định `false`).

```text
Validate → Create user → [syncCurrentData?]
   YES: UPDATE items/config SET user_id = newUser.id
        WHERE device_id = currentDevice AND user_id IS NULL
→ Create session/token → Return { user, token }
```
- Toàn bộ trong **1 transaction**, lỗi bất kỳ bước nào → rollback.
- Chỉ sync dữ liệu của device hiện tại và chưa có owner.
- Không sync: dữ liệu Guest giữ nguyên dưới `deviceId`.
- Body: `{ username, password, syncCurrentData }`. Device lấy từ header `X-Device-Id`, không lấy từ body; sync mà thiếu header → 400.
- Username: 3–32 ký tự `a-z A-Z 0-9 _ . -`. Password: tối thiểu 8 ký tự, tối đa 72 byte (giới hạn bcrypt). Confirm password chỉ kiểm tra ở client.

### 3.5. Đăng nhập (Login)
- `POST /api/auth/login` → trả `{ user, token }`, frontend lưu `localStorage.token`.
- Sai username/password → lỗi chung, không tiết lộ field nào sai (thời gian phản hồi như nhau khi username không tồn tại).
- Login/Register gắn session với device hiện tại (`devices.user_id`, `type = user`).

### 3.6. Đăng xuất (Logout)
- `POST /api/auth/logout` → vô hiệu session phía server, xóa `localStorage.token`.
- Quay về Guest với cùng `deviceId`.

### 3.7. Khởi động ứng dụng
```text
Check deviceId → (thiếu → tạo)
Check token → thiếu → Guest
            → có → GET /api/auth/me → hợp lệ → User
                                    → 401 → xóa token → Guest
```

### 3.3. Truy cập note qua URL
| Note | Chủ sở hữu | Người khác (có URL) |
|---|---|---|
| Của Guest (`user_id` NULL) | Toàn quyền | Xem + sửa nội dung/tiêu đề/ngôn ngữ; **không** đổi URL, đặt/gỡ mật khẩu, xóa (403) |
| Của User | Toàn quyền (khi đăng nhập) | Chưa đăng nhập → 401 `LOGIN_REQUIRED` (popup "Yêu cầu đăng nhập", login xong quay lại URL qua `?next=`); user khác → 403 |
| Có mật khẩu | Nhập mật khẩu 1 lần/ngày | Như trên + phải nhập mật khẩu để xem/sửa |
- URL chưa có note → mở note nháp giữ URL đó.
- Note mở qua URL không nằm trong danh sách của người xem (chỉ hiện tạm trong sidebar khi đang mở).
- Không đồng bộ realtime: thiết bị khác thấy nội dung mới khi tải lại; sửa đồng thời → lần lưu sau ghi đè.

## 4. API

| Method | Path | Auth | Mô tả |
|---|---|---|---|
| POST | `/api/auth/register` | — | Đăng ký (+ sync) |
| POST | `/api/auth/login` | — | Đăng nhập |
| POST | `/api/auth/logout` | Bearer | Đăng xuất |
| GET | `/api/auth/me` | Bearer | User hiện tại |
| GET | `/api/items` | Guest/User | Danh sách |
| POST | `/api/items` | Guest/User | Tạo |
| GET | `/api/items/:id` | Guest/User | Chi tiết |
| PUT | `/api/items/:id` | Guest/User | Cập nhật |
| DELETE | `/api/items/:id` | Guest/User | Xóa mềm |
| GET | `/api/config` | Guest/User | Lấy config |
| PUT | `/api/config` | Guest/User | Cập nhật config |
| GET | `/api/health` | — | Health check |

Header:
- Guest: `X-Device-Id: <deviceId>`
- User: `Authorization: Bearer <token>` (có thể kèm `X-Device-Id`; `user_id` từ token là nguồn chính).

Response chuẩn:
```json
{ "success": true, "data": {} }
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "..." } }
```
Mã lỗi: `UNAUTHORIZED` (401), `FORBIDDEN` (403), `NOT_FOUND` (404), `INVALID_REQUEST` / `VALIDATION_ERROR` (400), `CONFLICT` (409, username trùng), `INTERNAL_ERROR` (500).

## 5. Dữ liệu

```text
devices   id, device_id (UNIQUE), user_id?, type (guest|user), user_agent_register,
          created_at, updated_at, last_seen_at
users     id, username (UNIQUE), password (bcrypt hash), created_at, updated_at
sessions  id, user_id → users, device_id → devices, token_hash, expires_at,
          created_at, last_used_at
items     id, device_id → devices, user_id? → users, title?, content, language (default plaintext),
          created_at, updated_at, deleted_at?
configs   id, device_id? → devices, user_id? → users, data (JSON), updated_at
```
Index: `items(user_id, updated_at)`, `items(device_id, updated_at)`, `sessions(token_hash)`.

## 6. Quy tắc bảo mật & ownership
- Không bao giờ dùng `userId` từ body/query để xác định owner.
- Mọi query item/config phải filter theo owner (không chỉ theo `id`).
- Guest không truy cập item có `user_id` khác NULL.
- Item của Guest truy cập công khai **chỉ qua slug** (`/api/items/s/:slug`); route theo id chỉ dành cho owner (tránh dò id tuần tự).
- Password hash bcrypt/Argon2, không lưu/log plaintext.
- Token: random cryptographically secure, DB chỉ lưu hash, có `expires_at`.
- Không log password, token đầy đủ, header Authorization.
- Validate toàn bộ input (Zod). Field lạ trong body bị bỏ qua; riêng config bị từ chối (400).
- Giới hạn body 2MB; content tối đa 1.000.000 ký tự, title tối đa 200.
- Token sai/hết hạn ở route dữ liệu → 401; login/register vẫn dùng được.
- Production không trả stack trace.

## 7. Giao diện

| Trang | Nội dung |
|---|---|
| `/` | Theo `docs/demo/notepad.html`: thanh công cụ + sidebar (Search, New, danh sách, Delete) + editor (số dòng, highlight, Markdown) + footer (Share link, thống kê); menu User/Login |
| `/login` | Username, Password, Login, link Register; lỗi hiển thị không reload |
| `/register` | Username, Password, Confirm, checkbox sync |
| `/config` | Theme, Font size, Auto-save |

Yêu cầu: loading/empty/error state, responsive mobile, dark/light theme. Giữ HTML/CSS/JS hiện có nếu đã tồn tại.

## 8. Ngoài phạm vi MVP
OAuth, email verification, reset password, MFA, sharing, realtime, team/workspace, Redis, PostgreSQL, Docker, React/Vue, AI.

## 9. Quyết định khi tài liệu mâu thuẫn

| Vấn đề | `feature.md` | `authen-logic.md` / `sql.md` | Chọn |
|---|---|---|---|
| Bắt buộc login | Có | Không (Guest) | **Guest + User** |
| Lưu phiên | HTTP-only cookie | Bearer token trong localStorage | **Bearer token** |
| Register | Không có (seed admin) | Có, kèm sync | **Có register**; seed giữ cho dev |
| Xóa item | Hard delete | `deleted_at` | **Soft delete** |
| Config | Bảng `configs` | `devices.config` / bảng `configs` | **Bảng `configs`** (để config theo user dùng được trên nhiều device) |
| Cột password | `password_hash` | `password` | **`password_hash`** (rõ nghĩa) |
| Title | required | nullable | **nullable** |

> Lưu ý: token trong localStorage dễ bị lộ qua XSS hơn cookie HttpOnly → phải escape mọi nội dung note khi render (dùng `textContent`, không `innerHTML`).

# Authentication & Guest Data Logic

## 1. Mục tiêu

Notepad hoạt động theo 2 trạng thái:

1. **Guest**
2. **Authenticated User**

Mặc định mọi người dùng truy cập Notepad đều là **Guest**, không bắt buộc đăng nhập.

Guest được định danh bằng `deviceId`.

Sau khi đăng ký hoặc đăng nhập, dữ liệu và config được truy cập theo `token`.

---

# 2. Guest Flow

## 2.1. Tạo deviceId

Khi mở Notepad:

```text
Browser
   ↓
Check localStorage.deviceId
   ↓
Có?
 ├── YES → sử dụng deviceId hiện tại
 └── NO  → tạo deviceId mới
              ↓
       lưu vào localStorage
```

Tạo bằng:

```js
crypto.randomUUID()
```

Ví dụ:

```text
deviceId:
550e8400-e29b-41d4-a716-446655440000
```

### Rules

- `deviceId` được tạo tự động.
- `deviceId` lưu trong `localStorage`.
- Không yêu cầu user đăng nhập.
- Không tạo lại `deviceId` nếu localStorage vẫn còn.
- Không lưu password/token trong `deviceId`.

Key:

```text
localStorage.deviceId
```

---

# 3. Guest API

Khi chưa đăng nhập, tất cả thao tác note sử dụng:

```http
X-Device-Id: <deviceId>
```

Ví dụ:

```http
GET /api/items
X-Device-Id: 550e8400-e29b-41d4-a716-446655440000
```

Backend lấy dữ liệu theo:

```text
items.device_id = deviceId
AND items.user_id IS NULL
```

Guest chỉ được phép truy cập dữ liệu thuộc `deviceId` hiện tại.

---

# 4. Guest Data

Guest có thể:

- Create note
- Read note
- Update note
- Delete note
- Search note
- Update config

Dữ liệu note được gắn với:

```text
deviceId
```

Ví dụ:

```text
items
--------------------------------
id
device_id = ABC
user_id = NULL
title
content
created_at
updated_at
```

---

# 5. Register

## 5.1. Register UI

Form đăng ký:

```text
Username
Password
Confirm Password

[ ] Đồng bộ dữ liệu hiện tại

[ Register ]
```

Checkbox:

```text
syncCurrentData
```

Mặc định:

```text
false
```

---

# 6. Register API

```http
POST /api/auth/register
```

Request:

```json
{
  "username": "demo",
  "password": "password",
  "deviceId": "550e8400-e29b-41d4-a716-446655440000",
  "syncCurrentData": true
}
```

---

# 7. Register Logic

Backend:

```text
Register
   ↓
Validate username/password
   ↓
Create user
   ↓
syncCurrentData?
   ├── NO
   │     └── Create user normally
   │
   └── YES
         ↓
      Find items
      WHERE device_id = currentDeviceId
      AND user_id IS NULL
         ↓
      Assign user_id = newUser.id
         ↓
      Create authentication token
         ↓
      Return token
```

---

# 8. Sync Guest Data During Register

Nếu:

```text
syncCurrentData = true
```

thì tất cả items của `deviceId` hiện tại chưa có `user_id` sẽ được chuyển cho user mới.

Query logic:

```sql
UPDATE items
SET user_id = :userId
WHERE device_id = :deviceId
  AND user_id IS NULL;
```

Không được lấy dữ liệu của device khác.

Chỉ sync:

```text
current deviceId
+
user_id IS NULL
```

---

# 9. Config khi Register

Nếu Guest đã có config:

```text
device_id = currentDeviceId
user_id = NULL
```

và user chọn:

```text
syncCurrentData = true
```

thì config Guest cũng được chuyển sang user.

Ví dụ:

```sql
UPDATE configs
SET user_id = :userId
WHERE device_id = :deviceId
  AND user_id IS NULL;
```

Nếu chưa có config user thì tạo config từ config Guest.

---

# 10. Transaction

Register + Sync phải thực hiện trong **một database transaction**.

```text
BEGIN TRANSACTION

Create User

Sync Items

Sync Config

Create Session / Token

COMMIT
```

Nếu bất kỳ bước nào lỗi:

```text
ROLLBACK
```

Không được xảy ra trường hợp:

```text
User created
+
Items sync thất bại
```

---

# 11. Token

Sau khi Register thành công:

```text
Backend
   ↓
Create token
   ↓
Return token
```

Response:

```json
{
  "success": true,
  "data": {
    "user": {
      "id": 1,
      "username": "demo"
    },
    "token": "..."
  }
}
```

Frontend lưu:

```text
localStorage.token
```

---

# 12. Login

API:

```http
POST /api/auth/login
```

Request:

```json
{
  "username": "demo",
  "password": "password"
}
```

Backend:

```text
Login
 ↓
Validate username/password
 ↓
Create token
 ↓
Return token + user
```

Response:

```json
{
  "success": true,
  "data": {
    "user": {
      "id": 1,
      "username": "demo"
    },
    "token": "..."
  }
}
```

Frontend:

```js
localStorage.setItem("token", response.data.token)
```

---

# 13. Authenticated Request

Sau khi login/register, API request phải gửi token:

```http
Authorization: Bearer <token>
```

Ví dụ:

```http
GET /api/items
Authorization: Bearer eyJ...
```

Backend:

```text
Authorization header
        ↓
Validate token
        ↓
Get user
        ↓
Get user.id
        ↓
Query data by user_id
```

---

# 14. Data Access After Login

Sau khi authenticated:

```text
items
```

được lấy theo:

```text
user_id = authenticatedUser.id
```

Không lấy data theo `deviceId` nữa.

Ví dụ:

```sql
SELECT *
FROM items
WHERE user_id = :userId
ORDER BY updated_at DESC;
```

Tất cả API:

```text
GET    /api/items
POST   /api/items
GET    /api/items/:id
PUT    /api/items/:id
DELETE /api/items/:id
```

phải sử dụng authenticated `user.id`.

Không tin `userId` do client gửi lên.

---

# 15. Config After Login

Config cũng lấy theo authenticated user:

```sql
SELECT *
FROM configs
WHERE user_id = :userId;
```

Frontend không cần gửi `userId`.

Backend lấy user từ token.

---

# 16. Guest → Register → User

Ví dụ:

```text
Browser
deviceId = ABC
```

Guest tạo:

```text
Note 1
Note 2
Note 3
```

Database:

```text
Note 1   device_id=ABC   user_id=NULL
Note 2   device_id=ABC   user_id=NULL
Note 3   device_id=ABC   user_id=NULL
```

User Register:

```text
username = vinh
syncCurrentData = true
```

Backend:

```text
User ID = 100
```

Sau sync:

```text
Note 1   device_id=ABC   user_id=100
Note 2   device_id=ABC   user_id=100
Note 3   device_id=ABC   user_id=100
```

Sau đó token được lưu:

```text
localStorage.token
```

Các request tiếp theo:

```text
Authorization: Bearer <token>
```

và data lấy theo:

```text
user_id = 100
```

---

# 17. Register không Sync

Nếu:

```text
syncCurrentData = false
```

thì:

```text
Guest items
device_id = ABC
user_id = NULL
```

được giữ nguyên.

User mới không sở hữu các item đó.

Sau Register:

```text
localStorage.token = new token
```

Data authenticated lấy theo:

```text
user_id = newUser.id
```

Guest data cũ vẫn tồn tại dưới `deviceId`.

---

# 18. Logout

API:

```http
POST /api/auth/logout
```

Backend invalidate token/session.

Frontend:

```js
localStorage.removeItem("token")
```

Giữ nguyên:

```js
localStorage.getItem("deviceId")
```

Không được xóa `deviceId` khi logout.

Sau logout:

```text
User
 ↓
Logout
 ↓
Guest
 ↓
Same deviceId
```

Guest data chưa thuộc user vẫn có thể được sử dụng.

---

# 19. Application Startup

Mỗi lần mở app:

```text
Start
 ↓
Check deviceId
 ↓
Missing?
 ├── YES → create deviceId
 └── NO  → use existing deviceId
 ↓
Check token
 ↓
Missing?
 ├── YES → Guest mode
 └── NO  → Validate token
              ↓
          Valid?
          ├── YES → User mode
          └── NO  → Remove token → Guest mode
```

---

# 20. Frontend State

Có thể quản lý state đơn giản:

```js
{
  deviceId: "...",
  token: "...",
  user: null,
  isAuthenticated: false
}
```

Không cần lưu toàn bộ note vào localStorage.

LocalStorage chỉ dùng cho:

```text
deviceId
token
```

Note và config luôn lấy từ API.

---

# 21. API Header Rules

### Guest

```http
X-Device-Id: <deviceId>
```

### Authenticated

```http
Authorization: Bearer <token>
```

Có thể gửi cả hai:

```http
Authorization: Bearer <token>
X-Device-Id: <deviceId>
```

Nhưng khi authenticated:

**`user_id` từ token là nguồn xác thực chính.**

Không sử dụng `user_id` do frontend gửi lên.

---

# 22. Security Rules

- Không tin `userId` từ request body.
- Không cho client tự chọn `user_id`.
- Backend lấy user từ token.
- Guest chỉ được truy cập `deviceId` của chính request.
- Không cho Guest truy cập item của device khác.
- Không sync item có `user_id` khác NULL.
- Register sync phải chạy trong transaction.
- Token phải có expiration.
- Password phải hash bằng Argon2 hoặc bcrypt.
- Không lưu password plaintext.
- Không log password.
- Không log token đầy đủ.
- Validate toàn bộ request input.

---

# 23. Data Ownership Rules

## Guest

```text
device_id = currentDeviceId
AND user_id IS NULL
```

## Authenticated

```text
user_id = authenticatedUser.id
```

## Never

Không sử dụng:

```text
user_id = request.body.userId
```

hoặc:

```text
user_id = request.query.userId
```

để xác định ownership.

---

# 24. Implementation Priority

Claude thực hiện theo thứ tự:

1. Create `deviceId` logic
2. Save `deviceId` to localStorage
3. Guest API
4. Guest item CRUD
5. Guest config
6. User registration
7. Sync checkbox
8. Guest data migration during registration
9. Login
10. Token storage
11. Authentication middleware
12. User item CRUD
13. User config
14. Logout
15. Invalid token handling
16. End-to-end verification

---

# 25. Important Implementation Rule

Không rewrite UI hiện tại.

Ưu tiên:

```text
Existing HTML
      ↓
Existing CSS
      ↓
Existing JavaScript
      ↓
Connect API
```

Không chuyển sang React/Vue nếu không có yêu cầu.

Giữ implementation đơn giản:

```text
Hono
+
TypeScript
+
SQLite
+
Drizzle
+
Existing HTML/CSS/Vanilla JS
```

Không thêm Redis, PostgreSQL, JWT library hoặc framework frontend mới nếu chưa cần thiết.
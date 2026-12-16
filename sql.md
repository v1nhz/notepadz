devices
├── id              UUID / INTEGER
├── device_id       VARCHAR(64) UNIQUE
├── user_id         FK → users.id, nullable
├── type            guest | user
├── created_at
├── updated_at
├── user_agent_register
├── config
└── last_seen_at

users
├── id
├── username        UNIQUE
├── password        bcrypt
├── created_at
└── updated_at

sessions
├── id
├── user_id         FK → users.id
├── device_id       FK → devices.id
├── token_hash        nullable
├── expires_at
├── created_at
└── last_used_at

items
├── id
├── device_id      FK → devices.id
├── user_id        FK → users.id, nullable
├── title        nullable
├── content
├── created_at
├── updated_at
└── deleted_at     nullable
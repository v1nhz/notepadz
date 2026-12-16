import bcrypt from 'bcryptjs'
import { createHash, randomBytes } from 'node:crypto'

export const hashPassword = (password: string) => bcrypt.hash(password, 10)
export const verifyPassword = (password: string, hash: string) => bcrypt.compare(password, hash)

// Dùng khi username không tồn tại để thời gian phản hồi tương đương (chống dò username)
export const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', 10)

export const generateToken = () => randomBytes(32).toString('base64url')
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

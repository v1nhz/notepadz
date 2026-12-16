import type { Context } from 'hono'
import type { ContentfulStatusCode } from 'hono/utils/http-status'

export type ErrorCode =
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'LOCKED'
  | 'WRONG_PASSWORD'
  | 'LOGIN_REQUIRED'
  | 'NOT_FOUND'
  | 'INVALID_REQUEST'
  | 'VALIDATION_ERROR'
  | 'CONFLICT'
  | 'INTERNAL_ERROR'

export class AppError extends Error {
  constructor(
    public status: ContentfulStatusCode,
    public code: ErrorCode,
    message: string,
  ) {
    super(message)
  }
}

export const ok = <T>(c: Context, data?: T, status: ContentfulStatusCode = 200) =>
  c.json(data === undefined ? { success: true } : { success: true, data }, status)

export const fail = (c: Context, status: ContentfulStatusCode, code: ErrorCode, message: string) =>
  c.json({ success: false, error: { code, message } }, status)

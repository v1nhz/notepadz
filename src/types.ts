export type AppEnv = {
  Variables: {
    device?: { id: number; deviceId: string }
    user?: { id: number; username: string }
    tokenInvalid?: boolean
  }
}

export type Owner =
  | { kind: 'user'; userId: number; deviceId?: number }
  | { kind: 'guest'; deviceId: number }

import { Hono } from 'hono'
import { z } from 'zod'
import { getOwner } from '../../middleware/device.js'
import { ok } from '../../lib/response.js'
import { validate } from '../../lib/validate.js'
import type { AppEnv } from '../../types.js'
import { configSchema, getConfig, updateConfig } from './service.js'

// strict: không cho ghi field ngoài theme/fontSize/autoSave
const configPatch = z.strictObject(configSchema.shape).partial()

const config = new Hono<AppEnv>()

config.get('/', (c) => ok(c, getConfig(getOwner(c))))

config.put('/', validate('json', configPatch), (c) => ok(c, updateConfig(getOwner(c), c.req.valid('json'))))

export default config

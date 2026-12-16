import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { fail, ok } from '../lib/response.js'
import { auth } from '../middleware/auth.js'
import { device, requireIdentity } from '../middleware/device.js'
import type { AppEnv } from '../types.js'
import authRoute from './auth/route.js'
import configRoute from './config/route.js'
import itemsRoute from './items/route.js'

const api = new Hono<AppEnv>()

api.get('/health', (c) => ok(c, { status: 'ok' }))

api.use('*', bodyLimit({ maxSize: 2 * 1024 * 1024, onError: (c) => fail(c, 413, 'INVALID_REQUEST', 'Payload too large') }))
api.use('*', auth)
api.use('*', device)
api.use('/items/*', requireIdentity)
api.use('/config/*', requireIdentity)

api.route('/auth', authRoute)
api.route('/items', itemsRoute)
api.route('/config', configRoute)

export default api

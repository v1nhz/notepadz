import 'dotenv/config'
import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { logger } from 'hono/logger'
import { secureHeaders } from 'hono/secure-headers'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import api from './api/index.js'
import webview from './webview/route.js'
import { AppError, fail } from './lib/response.js'

const isProd = process.env.NODE_ENV === 'production'
const app = new Hono()

app.use(secureHeaders())
if (!isProd) app.use(logger())

app.use('/static/*', serveStatic({ root: './src/webview/public', rewriteRequestPath: (p) => p.replace(/^\/static/, '') }))
app.get('/favicon.ico', serveStatic({ path: './src/webview/public/icons/favicon.ico' }))
app.route('/api', api)
app.route('/', webview)

app.notFound((c) =>
  c.req.path.startsWith('/api/') ? fail(c, 404, 'NOT_FOUND', 'Not found') : c.text('Not found', 404),
)

app.onError((err, c) => {
  if (err instanceof AppError) return fail(c, err.status, err.code, err.message)
  if (err instanceof HTTPException) return fail(c, err.status, 'INVALID_REQUEST', err.message)
  console.error(isProd ? err.message : err)
  return fail(c, 500, 'INTERNAL_ERROR', 'Internal server error')
})

const port = Number(process.env.PORT ?? 3000)
serve({ fetch: app.fetch, port }, () => console.log(`http://localhost:${port}`))

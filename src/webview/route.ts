import { Hono } from 'hono'
import { readFile } from 'node:fs/promises'

const PAGES_DIR = 'src/webview/pages'

// Cache-busting: mỗi lần deploy (khởi động server) asset JS/CSS có URL mới,
// tránh trình duyệt/proxy (Cloudflare...) giữ bản cũ
const ASSET_VERSION = Date.now().toString(36)
const ASSET_RE = /(\/static\/(?:js|css)\/[\w.-]+\.(?:js|css))"/g

const page = (name: string) => async () => {
  const html = await readFile(`${PAGES_DIR}/${name}.html`, 'utf8')
  return new Response(html.replace(ASSET_RE, `$1?v=${ASSET_VERSION}"`), {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' },
  })
}

const webview = new Hono()

webview.get('/', page('index'))
webview.get('/login', page('login'))
webview.get('/register', page('register'))
webview.get('/config', page('config'))
webview.get('/share/:slug{[a-zA-Z0-9_-]{3,64}}', page('share'))
webview.get('/h/:slug{[a-zA-Z0-9_-]{3,64}}', page('share'))
webview.get('/:slug{[a-zA-Z0-9_-]{3,64}}', page('index'))

export default webview

import { Hono } from 'hono'
import { readFile } from 'node:fs/promises'

const PAGES_DIR = 'src/webview/pages'

const page = (name: string) => async () =>
  new Response(await readFile(`${PAGES_DIR}/${name}.html`, 'utf8'), {
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  })

const webview = new Hono()

webview.get('/', page('index'))
webview.get('/login', page('login'))
webview.get('/register', page('register'))
webview.get('/config', page('config'))
webview.get('/share/:slug{[a-zA-Z0-9_-]{3,64}}', page('share'))
webview.get('/h/:slug{[a-zA-Z0-9_-]{3,64}}', page('share'))
webview.get('/:slug{[a-zA-Z0-9_-]{3,64}}', page('index'))

export default webview

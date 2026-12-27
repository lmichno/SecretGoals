// Renderuje rolki do client/public/media/guides/<slug>.mp4 i <slug>.webp (plakat).
// Użycie: node render.mjs [slug ...] [--preview folder] | opis w README.md
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '../..')
const { chromium } = createRequire(path.join(ROOT, 'package.json'))('playwright')
const OUT = path.join(ROOT, 'client/public/media/guides')
const args = process.argv.slice(2)
const previewAt = args.indexOf('--preview')
const previewDir = previewAt >= 0 ? path.resolve(args.splice(previewAt, 2)[1]) : null
const FOOTAGE = path.resolve(process.env.REELS_FOOTAGE ?? path.join(HERE, 'footage'))

const TYPES = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.woff2': 'font/woff2',
  '.mp4': 'video/mp4',
}
const server = http
  .createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname)
    const base = url.startsWith('/footage/') ? FOOTAGE : HERE
    const file = path.join(base, url.replace('/footage/', '/'))
    if (!file.startsWith(base) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404).end()
      return
    }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' })
    fs.createReadStream(file).pipe(res)
  })
  .listen(0, '127.0.0.1')
await new Promise((r) => server.once('listening', r))

const { REELS } = await import('./reels.js')
const slugs = args.length ? args : Object.keys(REELS)
// Edge/Chrome mają enkoder H.264, którego brakuje w Chromium z Playwrighta
const browser = await chromium.launch({ channel: process.env.REELS_BROWSER ?? 'msedge' })
const save = (file, b64) => fs.writeFileSync(file, Buffer.from(b64, 'base64'))
fs.mkdirSync(OUT, { recursive: true })
if (previewDir) fs.mkdirSync(previewDir, { recursive: true })

const queue = [...slugs]
async function worker() {
  for (let slug = queue.shift(); slug; slug = queue.shift()) {
    const page = await browser.newPage()
    page.on('pageerror', (e) => console.error(slug, e.message))
    await page.goto(`http://127.0.0.1:${server.address().port}/render.html`)
    const result = await page.evaluate(
      ([s, p]) => window.renderReel(s, p),
      [slug, Boolean(previewDir)]
    )
    if (previewDir) save(path.join(previewDir, `${slug}.png`), result.sheet)
    else {
      save(path.join(OUT, `${slug}.mp4`), result.video)
      save(path.join(OUT, `${slug}.webp`), result.poster)
    }
    console.info(
      slug,
      previewDir ? 'podgląd' : `${Math.round((result.video.length * 0.75) / 1024)} kB`
    )
    await page.close()
  }
}
await Promise.all([worker(), worker(), worker()])
await browser.close()
server.close()

// Renders threecomma/site/og.png (1200x630) with a local Chrome, from the site's own logo and font.
// Run from the repo root: node threecomma/scripts/make-og.mjs   (CHROME=/path overrides the browser)
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const site = (p) => fileURLToPath(new URL(`../site/${p}`, import.meta.url))
const url = (p) => pathToFileURL(site(p)).href
const three = readFileSync(site('index.html'), 'utf8').match(/<svg class="three"[\s\S]*?<\/svg>/)[0]

const html = `<!doctype html><meta charset="utf-8"><style>
@font-face { font-family: F; src: url(${url('fonts/figtree.woff2')}); font-weight: 400 800; }
body { margin: 0; width: 1200px; height: 630px; overflow: hidden; position: relative; background: #f6f7fc; color: #151930; font-family: F; }
.logo { position: absolute; left: 50px; top: 46px; width: 360px; }
h1 { position: absolute; left: 72px; bottom: 66px; margin: 0; width: 620px; font-size: 80px; line-height: 1.03; letter-spacing: -.032em; }
.three { position: absolute; left: 700px; top: -20px; width: 640px; fill: #2146e5; }
.phone { position: absolute; left: 790px; top: 214px; width: 290px; height: 420px; padding: 24px 12px 0; background: #0a0b0d; border-radius: 38px 38px 0 0; }
.phone img { width: 100%; display: block; }
</style>${three}<img class="logo" src="${url('logo.svg')}"><h1>The company behind Chalk</h1>
<div class="phone"><img src="${url('img/chalk-rest.webp')}"></div>`

const page = join(mkdtempSync(join(tmpdir(), 'og-')), 'og.html')
writeFileSync(page, html)
execFileSync(process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
  '--headless=new', '--hide-scrollbars', '--allow-file-access-from-files', '--window-size=1200,630',
  `--screenshot=${site('og.png')}`, pathToFileURL(page).href,
], { stdio: 'ignore' })

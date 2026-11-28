// Renders threecomma/site/og.png (1200x630) with the repo's Playwright. The mark is read from
// index.html's #tc-mark symbol so the card can never drift from the site's logo.
// Run from the repo root: node threecomma/scripts/make-og.mjs
// (CHROME=/path/to/chrome uses a local Chrome when Playwright's own browser is not installed.)
import { chromium } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const site = (p) => fileURLToPath(new URL(`../site/${p}`, import.meta.url))
const index = readFileSync(site('index.html'), 'utf8')
const mark = index.match(/<symbol id="tc-mark" viewBox="([^"]+)">([\s\S]*?)<\/symbol>/)
const b64 = (f) => readFileSync(site(`fonts/${f}`)).toString('base64')

const html = `<!doctype html><html><head><style>
@font-face { font-family: G; src: url(data:font/woff2;base64,${b64('geist.woff2')}); font-weight: 100 900; }
@font-face { font-family: S; src: url(data:font/ttf;base64,${b64('InstrumentSerif-Regular.ttf')}); }
@font-face { font-family: S; font-style: italic; src: url(data:font/ttf;base64,${b64('InstrumentSerif-Italic.ttf')}); }
body { margin: 0; width: 1200px; height: 630px; background: #f5f2eb; color: #16150f; font-family: G, sans-serif;
  padding: 72px 88px; box-sizing: border-box; display: flex; flex-direction: column; }
.row { display: flex; align-items: center; gap: 18px; }
.word { font-size: 40px; font-weight: 600; letter-spacing: -2px; }
h1 { font: 400 92px/.98 S, serif; letter-spacing: -2px; margin: auto 0 0; }
h1 em { color: #e8572a; }
.foot { margin-top: 40px; padding-top: 22px; border-top: 1px solid #ddd7c9; display: flex; justify-content: space-between;
  font-size: 22px; color: #5d5a51; }
</style></head><body>
<div class="row"><svg width="60" height="48" viewBox="${mark[1]}" style="color:#16150f">${mark[2]}</svg><div class="word">threecomma</div></div>
<h1>Making everyday life simpler,<br>one <em>company</em> at a time.</h1>
<div class="foot"><span>Chalk · Quri · Extrack</span><span>Guwahati, India</span></div>
</body></html>`
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {})
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
await page.setContent(html)
await page.screenshot({ path: site('og.png') })
await browser.close()
console.log('wrote', site('og.png'))

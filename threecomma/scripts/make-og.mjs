// Renders threecomma/site/og.png (1200x630) from inline HTML with the repo's Playwright.
// Run from the repo root: node threecomma/scripts/make-og.mjs
import { chromium } from '@playwright/test'
import { fileURLToPath } from 'node:url'

const out = fileURLToPath(new URL('../site/og.png', import.meta.url))
const html = `<!doctype html><html><body style="margin:0;width:1200px;height:630px;background:#fbfaf7;color:#1c1b19;
font-family:-apple-system,'Helvetica Neue',Arial,sans-serif;display:flex;flex-direction:column;justify-content:center;padding:0 96px;box-sizing:border-box">
<div style="font-size:120px;font-weight:700;letter-spacing:-4px">Three<span style="color:#0b6e5f">comma</span></div>
<div style="font-size:40px;color:#5d5a53;margin-top:24px">Independent software studio · Guwahati, India</div>
</body></html>`
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
await page.setContent(html)
await page.screenshot({ path: out })
await browser.close()
console.log('wrote', out)

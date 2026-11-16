// Content invariants for the threecomma.in static site. node:test only — no deps.
// Run: node --test threecomma/test/*.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const SITE = join(dirname(fileURLToPath(import.meta.url)), '..', 'site')
const ORIGIN = 'https://threecomma.in'
const read = (p) => readFileSync(join(SITE, p), 'utf8')
const PAGES = { '/': 'index.html', '/privacy': 'privacy/index.html' }

for (const [path, file] of Object.entries(PAGES)) {
  test(`${path}: head carries title, description, canonical and og tags`, () => {
    const html = read(file)
    assert.match(html, /<html lang="en">/)
    assert.match(html, /<title>[^<]*Threecomma[^<]*<\/title>/)
    assert.match(html, /<meta name="description" content="[^"]{30,}"/)
    assert.ok(html.includes(`<link rel="canonical" href="${ORIGIN}${path}"`), 'canonical')
    for (const p of ['og:title', 'og:description', 'og:url', 'og:type', 'og:image']) {
      assert.match(html, new RegExp(`<meta property="${p}" content="[^"]+"`), p)
    }
    assert.ok(html.includes(`<meta property="og:image" content="${ORIGIN}/og.png"`))
    assert.match(html, /<meta name="viewport"/)
  })

  test(`${path}: names the contact email and city, and nothing more identifying`, () => {
    const html = read(file)
    assert.ok(html.includes('hello@threecomma.in'))
    assert.ok(html.includes('Guwahati, Assam, India'))
    assert.doesNotMatch(html, /\+91|\b\d{10}\b|\bPAN\b|UDYAM-|(?<!#)\b\d{6}\b/, 'no phone, PAN, Udyam number or PIN code')
  })

  test(`${path}: no placeholders, scripts, cookies or analytics`, () => {
    const html = read(file)
    assert.doesNotMatch(html, /lorem|ipsum|TODO|example\.com|testimonial/i)
    assert.doesNotMatch(html, /<script(?![^>]*application\/ld\+json)/, 'only JSON-LD scripts')
    assert.doesNotMatch(html, /googletagmanager|gtag|analytics\.js|document\.cookie/)
  })
}

test('home: Organization JSON-LD names the business, url, email and city', () => {
  const m = read('index.html').match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)
  assert.ok(m, 'JSON-LD present')
  const ld = JSON.parse(m[1])
  assert.equal(ld['@type'], 'Organization')
  assert.equal(ld.name, 'Threecomma')
  assert.equal(ld.url, `${ORIGIN}/`)
  assert.equal(ld.email, 'hello@threecomma.in')
  assert.equal(ld.address.addressLocality, 'Guwahati')
  assert.equal(ld.address.addressCountry, 'IN')
  assert.equal(ld.address.streetAddress, undefined)
})

test('home: lists Chalk, Quri and Extrack; links only the apps whose URL answered 200', () => {
  const html = read('index.html')
  for (const app of ['Chalk', 'Quri', 'Extrack']) assert.ok(html.includes(app), app)
  assert.ok(html.includes('href="https://liftwithchalk.com"'))
  assert.ok(html.includes('href="https://www.myextrack.com"'))
  // myquri.com did not answer on 2026-11-16: listed without a link.
  assert.doesNotMatch(html, /href="https?:\/\/[^"]*quri/i)
})

test('privacy: says no cookies, no analytics, no personal data', () => {
  const html = read('privacy/index.html').toLowerCase()
  for (const s of ['no cookies', 'no analytics', 'no personal data']) assert.ok(html.includes(s), s)
})

test('robots.txt allows crawling and points at the sitemap', () => {
  const robots = read('robots.txt')
  assert.match(robots, /User-agent: \*\nAllow: \//)
  assert.ok(robots.includes(`Sitemap: ${ORIGIN}/sitemap.xml`))
})

test('sitemap.xml lists exactly the pages that exist', () => {
  const locs = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
  assert.deepEqual(locs.sort(), Object.keys(PAGES).map((p) => ORIGIN + p).sort())
})

test('static assets referenced by the pages exist', () => {
  for (const f of ['og.png', 'icon.svg', 'styles.css', '404.html']) {
    assert.ok(existsSync(join(SITE, f)), f)
  }
})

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
const PAGES = { '/': 'index.html', '/privacy': 'privacy/index.html', '/terms': 'terms/index.html' }

for (const [path, file] of Object.entries(PAGES)) {
  test(`${path}: head carries title, description, canonical and og tags`, () => {
    const html = read(file)
    assert.match(html, /<html lang="en">/)
    assert.match(html, /<title>[^<]*Beyond3Comma[^<]*<\/title>/)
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
  assert.equal(ld.name, 'Beyond3Comma')
  assert.equal(ld.legalName, 'Threecomma')
  // Store and D-U-N-S records still say Threecomma, so the old name stays findable.
  assert.ok(ld.alternateName.includes('Threecomma'))
  assert.equal(ld.url, `${ORIGIN}/`)
  assert.equal(ld.email, 'hello@threecomma.in')
  assert.equal(ld.address.addressLocality, 'Guwahati')
  assert.equal(ld.address.addressCountry, 'IN')
  assert.equal(ld.address.streetAddress, undefined)
})

test('home: shows Chalk and Extrack, linked; Quri is off the site', () => {
  const html = read('index.html')
  assert.ok(html.includes('href="https://liftwithchalk.com"'))
  assert.ok(html.includes('href="https://www.myextrack.com/landing"'))
  for (const file of Object.values(PAGES).concat('404.html')) assert.doesNotMatch(read(file), /quri/i, file)
})

test('every page names the company in the footer', () => {
  for (const file of Object.values(PAGES).concat('404.html')) {
    assert.match(read(file), /© 2026 Threecomma\./, file)
    // BeyondThreeComma Private Limited goes on only once the incorporation certificate is issued.
    assert.doesNotMatch(read(file), /Private Limited/, file)
  }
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
  for (const f of ['og.png', 'icon.svg', 'logo.svg', 'styles.css', '404.html']) {
    assert.ok(existsSync(join(SITE, f)), f)
  }
})

// 2026-11-28 redesign: Google Play's AI-track review checks the public site for the founder, the
// AI usage, and that the business is not a dev shop or agency.
test('home: positions the company as an AI-first product company that owns its products', () => {
  const html = read('index.html')
  assert.match(html, /AI-first product company/)
  assert.match(html, /are our intellectual property/)
  // Owner 2026-11-28: say what we do, never what we don't: no "client work" / "agency" disclaimers.
  assert.doesNotMatch(html, /software studio|client work|for clients|agency|outsourc/i)
})

test('home: names the founder on the page and in the JSON-LD', () => {
  const html = read('index.html')
  assert.ok(html.includes('Hitesh Modi'))
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])
  assert.equal(ld.founder?.name, 'Hitesh Modi')
})

test('home: every product section says where it uses AI', () => {
  const html = read('index.html')
  for (const id of ['chalk', 'extrack']) {
    const m = html.match(new RegExp(`<section[^>]*id="${id}"[\\s\\S]*?</section>`))
    assert.ok(m, `#${id} section`)
    assert.match(m[0], /\bAI\b/, `#${id} says where it uses AI`)
  }
})

test('every page carries the logo, described for screen readers', () => {
  for (const file of Object.values(PAGES).concat('404.html')) {
    assert.ok(read(file).includes('<img src="/logo.svg" alt="Beyond3Comma"'), file)
  }
})

test('styles: animations stand down under prefers-reduced-motion', () => {
  assert.match(read('styles.css'), /@media \(prefers-reduced-motion: reduce\)/)
})

test('fonts referenced by the stylesheet ship with the site', () => {
  for (const [, url] of read('styles.css').matchAll(/url\("?\/([^")]+\.(?:woff2|ttf))"?\)/g)) {
    assert.ok(existsSync(join(SITE, url)), url)
  }
})

test("home: links the founder's LinkedIn, on the page and in the JSON-LD", () => {
  const html = read('index.html')
  const url = 'https://www.linkedin.com/in/hiteshmodi0624'
  assert.ok(html.includes(`href="${url}"`))
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])
  assert.deepEqual(ld.founder.sameAs, [url])
  // hiteshmodi.in lapsed on 2026-12-19 and is parked: link it again once it is renewed.
  assert.doesNotMatch(html, /hiteshmodi\.in/)
})

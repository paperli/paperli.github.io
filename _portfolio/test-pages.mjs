import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {chromium} from 'playwright'

// Run against the compiled Pages output. All requests, including the
// simulated production domain and Google tag, stay inside Playwright.
const site = new URL('../_site/',import.meta.url)
const read = path => readFile(new URL('.'+path+(path.endsWith('/')?'index.html':''),site),'utf8')
const home = await read('/')
const classic = await read('/classic/')
assert.match(home,/id="xr-enter"/)
assert.doesNotMatch(home,/\/classic\//)
assert.match(classic,/class="bricklayer /)
assert.match(classic,/class="navbar-brand" href="\/classic\/"/)
const links = (html,regex) => Array.from(html.matchAll(regex),match=>match[1])
const tags = links(classic,/href="(\/tags\/[^"]+)"/g)
assert(tags.includes('/tags/interaction/'))
for (const path of tags) {
  const tag = await read(path)
  assert.match(tag,/href="\/classic\/" class="btn btn-light pill btn-tag active"/)
  assert.match(tag,/class="card" onclick=/)
}
const cases = links(classic,/window\.location = '([^']+)'/g)
const featured = links(home,/class="case" href="([^"]+)"/g)
assert(featured.length > 0 && featured.every(path=>cases.includes(path)))
for (const path of cases) assert.match(await read(path),/<article\b/)
const ar = await readFile(new URL('assets/models/vr/vr_playground_ar.usdz',site))
assert.equal(ar.readUInt32LE(0),0x04034b50,'AR Quick Look needs the ZIP file itself')
console.log('Verified both homepages, %d filters and %d shared case studies',tags.length,cases.length)

const production = 'https://paperworkstud.io'
const tracker = 'https://www.googletagmanager.com/gtag/js?id=G-37L1535ZD0'
const loader = '/assets/portfolio/analytics.js'
const browser = await chromium.launch({channel:'chrome'})
try {
  const page = await browser.newPage({serviceWorkers:'block'})
  const requests = []
  await page.route('**/*',async route=>{
    const request = route.request()
    const {pathname} = new URL(request.url())
    if (request.isNavigationRequest() && request.frame()===page.mainFrame()) {
      return route.fulfill({contentType:'text/html',body:await read(pathname)})
    }
    if (pathname===loader) {
      return route.fulfill({contentType:'text/javascript',body:await read(loader)})
    }
    if (/googletagmanager|google-analytics|googleoptimize/.test(request.url())) requests.push(request.url())
    // Isolate the real analytics bootstrap from unrelated scripts and media.
    await route.fulfill({status:204})
  })
  async function check(url,tracked) {
    requests.length = 0
    await page.goto(url)
    assert.equal(await page.locator('script[src="'+loader+'"]').count(),1)
    assert.deepEqual(requests,tracked?[tracker]:[])
    const commands = await page.evaluate(()=>(window.dataLayer||[]).map(args=>[...args]))
    assert.deepEqual(commands.map(command=>command[0]),tracked?['js','config']:[])
    if (tracked) assert.deepEqual(commands[1],['config','G-37L1535ZD0'])
  }
  for (const path of ['/','/classic/',tags[0],featured[0]]) await check(production+path,true)
  await check('http://127.0.0.1:4173/',false)
  await check('https://preview.trycloudflare.com/classic/',false)
  await page.addInitScript(()=>{
    if (location.search==='?dnt') Object.defineProperty(navigator,'doNotTrack',{value:'1'})
    if (location.search==='?gpc') Object.defineProperty(navigator,'globalPrivacyControl',{value:true})
  })
  await check(production+'/?dnt',false)
  await check(production+'/classic/?gpc',false)
  console.log('One GA4 configuration per production page, no tracking on previews or with DNT/GPC')
} finally {
  await browser.close()
}

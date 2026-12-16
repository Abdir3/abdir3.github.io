import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {initial} from '../supabase/functions/coco/catalog.mjs'

// Use the running storefront, with the seed catalog intercepted in memory.
// Changes during customization must not modify the operator's local menu.
const base = new URL(process.env.BASE_URL || 'http://127.0.0.1:47820/')
assert.ok(['localhost','127.0.0.1','[::1]'].includes(base.hostname))
const browser = await chromium.launch({channel:'chrome',headless:true})

async function exercise(viewport) {
  const mobile = viewport.width < 600
  const page = await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile,serviceWorkers:'block'})
  page.setDefaultTimeout(6500)
  const errors = [], config = structuredClone(initial)
  let rev = 1
  // Put Pollo below the fold to exercise scroll restoration on both Back actions.
  for (let i=0;i<5;i++) config.menu.unshift({id:'other'+i,truck:'taco',title:'Taco '+i,price:99})
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',route=>{
    const r = route.request(), url = new URL(r.url())
    if (url.origin!==base.origin || /\.mp4$/i.test(url.pathname)) {
      errors.push('Unexpected request '+url.pathname)
      return route.abort()
    }
    if (r.method()==='GET') return route.continue()
    if (url.pathname==='/api' && r.postDataJSON().action==='catalog')
      return route.fulfill({json:{config,rev,selling:[],online:false,demo:true}})
    errors.push('Unexpected '+r.method()+' '+url.pathname)
    return route.abort()
  })
  const menuItem = page.locator('[data-do="dish:pollo"]')
  const form = page.locator('main #buildmeal')
  const add = form.locator('.paybtn')
  const onion = form.locator('[name="omit"]').first()
  const extra = form.locator('[name="extras"]')
  const note = form.locator('[name="note"]')
  const onDish = async ()=>{
    await page.waitForURL(url=>url.hash==='#dish-pollo')
    await form.waitFor()
    assert.equal(await page.locator('dialog[open]').count(),0,'Dish opened in a dialog')
    assert.match(await page.locator('main').innerText(),/Pollo Asado/i)
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Horizontal overflow')
  }
  const onMenu = async top=>{
    await page.waitForURL(url=>url.hash==='#menu-taco')
    await menuItem.waitFor()
    await page.waitForFunction(y=>Math.abs(scrollY-y)<3,top)
  }
  const publishChange = async id=>{
    config.menu.find(item=>item.id===id).sold=true
    rev++
    // Trigger the same catalog refresh as a reconnection after a polling interval.
    const sent = page.waitForResponse(r=>new URL(r.url()).pathname==='/api')
    const now = await page.evaluate(()=>Date.now())
    await page.clock.setFixedTime(new Date(now+15000))
    await page.evaluate(()=>window.dispatchEvent(new Event('online')))
    await (await sent).finished()
  }
  try {
    await page.goto(new URL('#menu-taco',base).href)
    await menuItem.waitFor()
    await page.evaluate(()=>document.fonts.ready)
    const top = await menuItem.evaluate(el=>{
      el.scrollIntoView({block:'center',behavior:'instant'})
      return scrollY
    })
    if (mobile) assert.ok(top>100)
    await menuItem.click()
    await onDish()
    await page.goBack()
    await onMenu(top)
    await page.goForward()
    await onDish()
    await page.reload()
    await onDish()
    await page.locator('.dishback').click()
    await onMenu(top)
    await menuItem.click()
    await onDish()
    if (mobile) await page.waitForFunction(()=>{
      const r = document.querySelector('#buildmeal .paybtn').getBoundingClientRect()
      return r.top>=0 && r.bottom<=innerHeight+1 && r.height>=44
    })
    assert.match(await add.innerText(),/129\s*kr/i)
    await onion.check()
    await extra.check()
    assert.match(await add.innerText(),/144\s*kr/i)
    await form.locator('[data-do="quantity:1"]').click()
    await note.fill('Ingen chili')
    assert.match(await add.innerText(),/288\s*kr/i)
    await add.click()
    const bag = page.locator('.bagbar')
    await bag.waitFor()
    await page.reload()
    assert.match(await bag.innerText(),/288\s*kr/i)
    await bag.click()
    const line = page.locator('.basketpanel .cartline')
    assert.match(await line.innerText(),/Uten løk.*Guacamole.*Ingen chili/i)
    await line.locator('[data-do="editline:0"]').click()
    await onDish()
    assert.ok(await onion.isChecked() && await extra.isChecked())
    assert.equal(await note.inputValue(),'Ingen chili')
    await extra.uncheck()
    assert.match(await add.innerText(),/258\s*kr/i)
    await add.click()
    await line.waitFor()
    assert.equal(await line.count(),1)
    assert.match(await line.innerText(),/258\s*kr/i)
    assert.doesNotMatch(await line.innerText(),/Guacamole/)
    if (mobile) {
      await line.locator('[data-do="editline:0"]').click()
      await onDish()
      await note.fill('Uten chili og koriander')
      await publishChange('birria')
      assert.equal(await note.inputValue(),'Uten chili og koriander')
      assert.ok(await add.isEnabled())
      await publishChange('pollo')
      await form.locator('.paybtn:disabled').waitFor()
      assert.equal(await note.inputValue(),'Uten chili og koriander')
    }
    assert.deepEqual(errors,[])
    console.log('PASS',viewport.width,'dish page, history, reload, customization and basket edit')
  } finally { await page.close() }
}

try {
  for (const viewport of [{width:360,height:700},{width:1440,height:900}]) await exercise(viewport)
} finally { await browser.close() }

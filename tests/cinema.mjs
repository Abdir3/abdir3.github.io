import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {mkdir} from 'node:fs/promises'

// Exercise the running local app. Cold contexts keep the QR checks independent
// of video already downloaded by a previous visit to the homepage.
const base = new URL(process.env.BASE_URL || 'http://127.0.0.1:47820/')
assert.ok(['localhost','127.0.0.1','[::1]'].includes(base.hostname), 'Local server required')
base.hash = ''
await mkdir('.coco/office',{recursive:true})
const launch = policy=>chromium.launch({channel:'chrome',headless:true,args:['--autoplay-policy='+policy]})
const chrome = await launch('no-user-gesture-required')
const sizes = [
  {viewport:{width:1440,height:900}, cut:'wide', rotated:'tall'},
  {viewport:{width:390,height:844}, cut:'tall', rotated:'wide'},
  {viewport:{width:1024,height:768}, cut:'wide', rotated:'tall'}
]
const asset = (cut, ext)=>new URL('assets/rhythm-'+cut+'.'+ext, base).href

async function visit(viewport, hash, reducedMotion, check, failVideo=false, browser=chrome) {
  const page = await browser.newPage({viewport, reducedMotion, hasTouch:true, serviceWorkers:'block'})
  const media = new Set(), errors = []
  try {
    page.setDefaultTimeout(10000)
    page.on('pageerror', e=>errors.push(e.message))
    page.on('request', r=>{
      if (/\.(mp4|webm|webp|jpe?g|png|avif|gif)$/i.test(new URL(r.url()).pathname)) media.add(r.url())
    })
    await page.route('**/*', route=>{
      const url = new URL(route.request().url())
      if (url.origin!==base.origin || (failVideo && url.pathname.endsWith('.mp4'))) return route.abort()
      if(route.request().method()==='POST'&&route.request().postDataJSON()?.action==='track'){
        return route.fulfill({json:{num:4,pickup:42,status:1}})
      }
      return route.continue()
    })
    if (reducedMotion==='reduce') {
      await page.addInitScript(()=>{
        window.startedFilm = false
        document.addEventListener('play', e=>{
          if(e.target instanceof HTMLVideoElement) window.startedFilm = true
        }, true)
      })
    }
    const response = await page.goto(new URL(hash,base).href)
    assert.ok(response.ok(), 'Local page failed to load')
    await check(page, media)
    assert.deepEqual(errors, [], 'Unexpected page errors')
    console.log('PASS', viewport.width, hash || 'home', failVideo?'failed video':reducedMotion)
  } finally {
    await page.close()
  }
}

async function orderLink(page,resuming=false) {
  const link = page.getByRole('link',{name:/^bestill mat$/i})
  await link.waitFor({state:'visible'})
  assert.equal(await link.count(), 1)
  assert.equal(await page.locator('#app :is(a,button,select,[role="button"]):not(.filmstage,#sound)').count(),resuming?2:1,
    'Only ordering and a current order link belong beside the film controls')
  assert.equal(await page.locator('#sound').count(),1)
  assert.ok(await page.locator('button#sound').isVisible(), 'Missing sound toggle')
  assert.ok(await page.locator('.signature .mark').isVisible(), 'Missing COCO logo')
  assert.ok(await page.locator('#sound').evaluate(btn=>{
    const r=btn.getBoundingClientRect(),icon=btn.querySelector('svg').getBoundingClientRect()
    return r.width>=44&&r.height>=44&&icon.width<=19&&r.top>innerHeight*.60&&
      r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&
      btn.contains(document.elementFromPoint(r.left+2,r.top+r.height/2))&&
      [...document.querySelectorAll('.signature a')].every(a=>{
        const p=a.getBoundingClientRect()
        return p.left>=r.right||p.right<=r.left||p.bottom<=r.top||p.top>=r.bottom
      })
  }),'Discreet control must be reachable without overlapping either order link')
  const inView = await link.evaluate(el=>{
    const r = el.getBoundingClientRect()
    const hit = document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)
    return el.matches('a.maincta[href="#market"]') &&
      r.left>=0 && r.right<=innerWidth && r.top>=0 && r.bottom<=innerHeight &&
      el.contains(hit) && el.checkVisibility({opacityProperty:true})
  })
  assert.ok(inView,'Order link must be visible and reachable without scrolling')
  assert.ok(await page.evaluate(()=>{
    const root = document.documentElement
    return root.scrollWidth<=root.clientWidth+1 && root.scrollHeight<=root.clientHeight+1
  }), 'Homepage overflows the viewport')
  return link
}

async function verifyCut(page, cut, playing, sound=false) {
  await page.waitForFunction(({poster, movie, playing, sound})=>{
    const img = document.querySelector('.filmstage img')
    const v = document.querySelector('.filmstage video')
    if (!img?.complete || !img.naturalWidth || img.currentSrc!==poster || !v) return false
    const visible = el=>el.checkVisibility({opacityProperty:true,visibilityProperty:true})
    const button = document.querySelector('#sound')
    if (button?.getAttribute('aria-pressed')!==String(sound)) return false
    if (!playing) return visible(img) && !visible(v) && v.paused
    const r = v.getBoundingClientRect()
    return v.currentSrc===movie && v.muted!==sound && v.playsInline && v.loop &&
      Math.abs(v.duration-13.71)<.05 &&
      !v.paused && v.readyState>=2 && v.videoWidth>0 && v.currentTime>=0.2 &&
      r.left<innerWidth && r.right>0 && r.top<innerHeight && r.bottom>0 && visible(v)
  }, {poster:asset(cut,'webp'), movie:asset(cut,'mp4'), playing, sound})
}

async function verifySound(page, video) {
  const button = page.locator('#sound')
  await video.evaluate(v=>{v.currentTime=3})
  await page.waitForFunction(()=>!document.querySelector('video').seeking)
  // A toggle should only change the gain, even while the video is moving.
  const watch = await video.evaluateHandle(v=>{
    const changes = []
    const controller = new AbortController()
    for (const name of ['pause','seeking','emptied','loadstart'])
      v.addEventListener(name,()=>changes.push(name),{signal:controller.signal})
    return {v,changes,controller,start:v.currentTime}
  })
  for (const [control,on] of [['click',false],['click',true],['m',false],['m',true]]) {
    if (control==='click') await button.click()
    else await page.keyboard.press(control)
    await page.waitForFunction(on=>{
      const v = document.querySelector('.filmstage video')
      return document.querySelector('#sound')?.getAttribute('aria-pressed')===String(on) &&
        v.muted!==on && !v.paused && (!on || v.volume>.99)
    },on)
  }
  await page.waitForFunction(({v,start})=>{
    return v.currentTime>start && (!('webkitAudioDecodedByteCount' in v) || v.webkitAudioDecodedByteCount>0)
  },watch)
  assert.deepEqual(await watch.evaluate(({controller,changes,v})=>{
    controller.abort()
    if (!v.isConnected) changes.push('replaced')
    return changes
  }), [], 'Sound changes interrupted playback')
  await watch.dispose()
}

// Ignore repeated range requests. Even a briefly displayed old poster should fail.
function expectedMedia(...cuts) {
  return new Set(cuts.flatMap(cut=>[asset(cut,'webp'), asset(cut,'mp4')]))
}

try {
  for (const {viewport, cut, rotated} of sizes) {
    await visit(viewport, cut==='wide'?'#home':'', 'no-preference', async (page, media)=>{
      await verifyCut(page, cut, true, true)
      await orderLink(page)
      await page.screenshot({path:'.coco/office/sound-'+viewport.width+'.png'})
      assert.deepEqual(media, expectedMedia(cut))
      const screen = page.locator('.filmstage')
      const video = screen.locator('video')
      await screen.click({position:{x:20,y:20}})
      await page.waitForFunction(()=>document.querySelector('video').paused)
      await screen.press('Space')
      await page.waitForFunction(()=>!document.querySelector('video').paused)
      await verifySound(page, video)
      // Seek near the seam, then rotate midway through playback.
      await video.evaluate(v=>{v.currentTime=v.duration-.23})
      await page.waitForFunction(()=>{const v=document.querySelector('video');return !v.paused&&!v.muted&&v.currentTime<.7})
      const halfway = await video.evaluate(v=>v.currentTime=v.duration/2)
      await page.setViewportSize({width:viewport.height,height:viewport.width})
      await verifyCut(page, rotated, true, true)
      assert.ok(await video.evaluate(v=>v.currentTime)>=halfway-.1, 'Rotation restarted playback')
      assert.deepEqual(media, expectedMedia(cut, rotated))
      const cta = await orderLink(page)
      const film = await video.elementHandle()
      await cta.click()
      await page.waitForURL(url=>url.hash==='#market')
      await page.locator('.markettruck').first().waitFor()
      assert.equal(await page.locator('.filmstage').count(),0)
      assert.ok(await film.evaluate(v=>v.paused), 'Film audio continued in the market')
    })
    await visit(viewport, '', 'reduce', async (page, media)=>{
      await verifyCut(page, cut, false)
      await orderLink(page)
      assert.equal(await page.evaluate(()=>window.startedFilm),false,'Reduced motion started video')
      assert.deepEqual(media, new Set([asset(cut,'webp')]),'Reduced motion should only download the poster')
    })
    for (const hash of ['#menu-taco','#market']) {
      await visit(viewport, hash, 'no-preference', async (page, media)=>{
        await page.locator(hash==='#market'?'.markettruck':'.buyline').first().waitFor()
        assert.equal(new URL(page.url()).hash,hash)
        assert.equal(await page.locator('.filmstage, video').count(),0)
        assert.deepEqual([...media].filter(url=>/\.(mp4|webm|mp3|m4a)$|\/(rhythm-|drive-|serve-|coco-|portrait\.|real\/)/i.test(new URL(url).pathname)),
          [],'QR entry must bypass the film and its posters')
      })
    }
  }
  const {viewport, cut} = sizes[1]
  const restricted=await launch('document-user-activation-required')
  try{
    await visit(viewport,'','no-preference',async(page, media)=>{
      await verifyCut(page,cut,true,false)
      await orderLink(page)
      assert.equal(await page.evaluate(()=>localStorage.getItem('coco.filmSound')),null)
      const stage=page.locator('.filmstage')
      const film=stage.locator('video')
      const watch=await film.evaluateHandle(v=>{
        const events=[]
        for(const e of ['pause','seeking','loadstart','emptied'])v.addEventListener(e,()=>events.push(e))
        return {v,events,start:v.currentTime}
      })
      await stage.tap({position:{x:25,y:100}})
      await verifyCut(page,cut,true,true)
      await page.waitForFunction(({v,start})=>!v.paused&&v.currentTime>start+.14,watch)
      assert.deepEqual(await watch.evaluate(w=>w.events),[])
      await watch.dispose()
      await page.locator('#sound').tap()
      await verifyCut(page,cut,true,false)
      await page.reload()
      await verifyCut(page,cut,true,false)
      await stage.tap()
      await page.waitForFunction(()=>document.querySelector('video').paused)
      await stage.tap()
      await verifyCut(page,cut,true,false)
      assert.deepEqual(media, expectedMedia(cut))
    },false,restricted)
  }finally{await restricted.close()}
  await visit(viewport,'','no-preference',async page=>{
    await verifyCut(page,cut,true,true)
    await page.locator('#sound').tap()
    await verifyCut(page,cut,true,false)
    // An explicit mute wins on repeat visits, even when sound autoplay is allowed.
    await page.evaluate(()=>localStorage.setItem('coco.receipt',JSON.stringify({token:'fixture',pickup:42,num:4})))
    await page.reload()
    await verifyCut(page,cut,true,false)
    for(const size of [{width:320,height:568},{width:568,height:320},{width:360,height:720},{width:844,height:390}]){
      await page.setViewportSize(size)
      await page.locator('.signature .progresslink').waitFor()
      await orderLink(page,true)
    }
  })
  await visit(viewport, '', 'no-preference', async (page, media)=>{
    await page.waitForFunction(()=>!!document.querySelector('.filmstage video')?.error)
    await verifyCut(page, cut, false)
    assert.deepEqual(media, expectedMedia(cut))
    const cta = await orderLink(page)
    await cta.click()
    await page.locator('.markettruck').first().waitFor()
  }, true)
} finally {
  await chrome.close()
}

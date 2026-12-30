// Mobile React regression test. Substitute only the Android boundary with a test
// transport and run the actual community service against an isolated SQLite DB.
import assert from 'node:assert/strict'
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {build} from 'esbuild'
import puppeteer from 'puppeteer-core'
import {createCommunity} from '../community/server.mjs'

const {outputFiles}=await build({
    stdin:{contents:`
        import React from 'react'
        import {createRoot} from 'react-dom/client'
        import {HashRouter} from 'react-router-dom'
        import {AuthProvider} from './src/context/AuthContext'
        import {Welcome} from './src/components/shared/Welcome'
        import {SocialPanel} from './src/components/shared/SocialPanel'
        import Settings, {LogoutButton} from './src/components/shared/KageSettings'
        import {installTextPolicy} from './src/utils/displayText'
        installTextPolicy(document.body)
        createRoot(document.getElementById('root')).render(
            <HashRouter><AuthProvider><Welcome><div className="kg-menu"><Settings/><LogoutButton/></div><SocialPanel/></Welcome></AuthProvider></HashRouter>
        )
    `,resolveDir:process.cwd(),loader:'tsx'},
    define:{'import.meta.env':'{}','process.env.NODE_ENV':'"production"'},
    bundle:true,jsx:'automatic',platform:'browser',write:false,format:'esm'
})
const logo=readFileSync('public/kagenime.webp')
const css=readFileSync('src/kagenime.css','utf8')
const ui=createServer((req,res)=>{
    if(req.url==='/app.js'){res.setHeader('Content-Type','text/javascript');return res.end(outputFiles[0].contents)}
    if(req.url==='/kagenime.webp'||req.url==='/cid.webp'){res.setHeader('Content-Type','image/webp');return res.end(logo)}
    res.setHeader('Content-Type','text/html;charset=utf-8')
    res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box;margin:0;padding:0}body{background:#09090a;color:white;font:14px/1.5 system-ui}button,select{border:0;font:inherit;color:inherit;background:none}'+css+'</style><div id="root"></div><script type="module" src="/app.js"></script>')
})
const {server,login}=createCommunity({dbFile:':memory:',clientId:'test.apps.googleusercontent.com'})
for(const s of [server,ui]){
    s.listen(0,'127.0.0.1')
    await once(s,'listening')
    s.unref()
}
const url='http://127.0.0.1:'+server.address().port+'/v1/'
const browser=await puppeteer.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',args:['--no-sandbox']})
const page=await browser.newPage()
page.on('pageerror',err=>console.log(err.message))
page.setDefaultTimeout(15000)
mkdirSync('snapshots',{recursive:true})
let token,attempt=0
async function request(path,body){
    const r=await fetch(url+path,{method:body?'POST':'GET',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:body?JSON.stringify(body):undefined})
    assert.equal(r.status,200)
    return r.json()
}
try{
    await page.setUserAgent('Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/140 Mobile')
    await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true})
    await page.exposeFunction('nativeTest',async({method,args})=>{
        if(method==='adInfo')return {enabled:false,privacy:false}
        if(method==='accountState')return token?request('me'):{}
        if(method==='accountLogin'){
            assert.equal(args.server,'')
            if(!attempt++)throw Error('Login dibatalkan')
            const verified=login({sub:'test',name:'Kage',email_verified:true,email:'kagenimeofficial@gmail.com'})
            token=verified.token
            return {account:verified.account}
        }
        if(method==='pickProfileImage')return {image:'data:image/webp;base64,'+logo.toString('base64')}
        if(method==='accountProfile')return request('profile',args.profile)
        if(method==='social')return request('social',args.data)
        if(method==='accountLogout'){await request('logout',{});token=null;return {revoked:true}}
        throw Error('Unexpected method '+method)
    })
    await page.evaluateOnNewDocument(()=>{
        window.__TAURI_INTERNALS__={}
        window.KagenimeAndroid={async postMessage(raw){
            const obj=JSON.parse(raw)
            const reply={id:obj.id}
            try{reply.data=await window.nativeTest(obj)}catch(e){reply.error=e.message}
            this.onmessage({data:JSON.stringify(reply)})
        }}
        if(!localStorage.getItem('kagenime.lang'))localStorage.setItem('kagenime.lang','id')
    })
    await page.goto('http://127.0.0.1:'+ui.address().port+'/#/menu/settings')
    await page.waitForSelector('.kg-launch-splash')
    await new Promise(r=>setTimeout(r,900))
    await page.screenshot({path:'snapshots/launch.png'})
    await page.waitForSelector('.kg-launch-splash',{hidden:true})
    await page.waitForSelector('.kg-google')
    assert.equal(await page.$$eval('.kg-slide',els=>els.length),3)
    assert.equal(await page.$('.kg-settings'),null)
    await page.waitForSelector('.kg-google:enabled')
    assert.equal(await page.$('input[type=url],.kg-connect'),null)
    assert(await page.$eval('.kg-google',el=>el.getBoundingClientRect().top>=innerHeight*2))
    // Capture the actual scroll only, before triggering any identity action.
    const capture=process.env.KAGENIME_PREVIEW==='1'?await page.createCDPSession():null
    async function settle(){
        if(capture)await new Promise(resolve=>setTimeout(resolve,1700))
    }
    if(capture){
        mkdirSync('snapshots/swipes',{recursive:true})
        let index=0
        capture.on('Page.screencastFrame',({data,sessionId,metadata})=>{
            void capture.send('Page.screencastFrameAck',{sessionId}).catch(()=>{})
            writeFileSync('snapshots/swipes/'+index+++'-'+Math.round(metadata.timestamp*1000)+'.jpg',Buffer.from(data,'base64'))
        })
        await capture.send('Page.startScreencast',{format:'jpeg',quality:96})
    }
    await settle()
    await page.screenshot({path:'snapshots/welcome.png'})
    async function at(index){
        await page.waitForFunction(i=>Math.abs(document.querySelectorAll('.kg-slide')[i].getBoundingClientRect().top)<2,{},index)
        assert(await page.evaluate(()=>document.querySelector('.kg-welcome').scrollWidth<=innerWidth))
    }
    async function swipe(){
        const finger=await page.touchscreen.touchStart(180,670)
        for(const y of [600,520,410,335,251,150]){
            await finger.move(180,y)
            await new Promise(r=>setTimeout(r,42))
        }
        await finger.end()
    }
    await swipe()
    await at(1)
    await settle()
    await page.screenshot({path:'snapshots/information.png'})
    await swipe()
    await at(2)
    await settle()
    if(capture)await capture.send('Page.stopScreencast')
    await page.screenshot({path:'snapshots/login.png'})
    await page.evaluate(()=>window.dispatchEvent(new Event('kagenime-native-back')))
    await at(1)
    await page.click('.kg-second .kg-scroll')
    await at(2)
    await page.click('.kg-google')
    await page.waitForSelector('[role=alert]')
    assert.equal(await page.$('.kg-settings'),null)
    await at(2)
    await page.click('.kg-google')
    await page.waitForSelector('.kg-settings .kg-admin')
    assert.equal(await page.$('.kg-google'),null)
    assert.equal(await page.$('.kg-launch-splash'),null)
    assert.equal(await page.$eval('.kp-account small',el=>el.textContent),'@kagenimeofficial')
    assert.equal(await page.$('.kg-settings select'),null)
    assert.doesNotMatch(await page.$eval('.kg-settings',el=>el.textContent),/Global Chat|Sosial|TMDB|Clan|Komentar/)
    await page.screenshot({path:'snapshots/id.png'})
    const row=async label=>page.click('.kp-row[aria-label="'+label+'"]')
    const closed=async()=>page.waitForSelector('.kp-sheet',{hidden:true})
    await page.click('.kp-xp button')
    await page.waitForSelector('.kl-empty')
    assert.equal(await page.$$eval('.kl-guide svg[role=img]',items=>items.length),9)
    await page.screenshot({path:'snapshots/ranks.png'})
    await page.click('.kl-periods button:nth-child(2)')
    await page.waitForSelector('.kl-periods button:nth-child(2)[aria-pressed=true]')
    await page.click('.kl-periods button:nth-child(3)')
    await page.waitForSelector('.kl-periods button:nth-child(3)[aria-pressed=true]')
    await page.keyboard.press('Escape')
    await page.waitForSelector('.kl-board',{hidden:true})
    await page.evaluate(async()=>{
        const cache=await caches.open('yorumi_images_cache_v1')
        await cache.put('/cache-check',new Response(new Uint8Array(4096)))
        window.dispatchEvent(new Event('focus'))
    })
    await page.waitForFunction(()=>document.querySelector('[aria-label="Cache gambar & efek"] .kp-value').textContent==='4.0 KB')
    await row('Cache gambar & efek')
    await page.click('.kp-sheet .kg-save')
    await closed()
    await page.waitForFunction(()=>document.querySelector('[aria-label="Cache gambar & efek"] .kp-value').textContent==='0 B')
    assert.equal(await page.evaluate(()=>caches.has('yorumi_images_cache_v1')),false)
    await row('Nama profil')
    await page.waitForSelector('.kp-inputs textarea')
    const editorVisible=()=>document.querySelector('.kp-inputs').scrollHeight<=document.querySelector('.kp-inputs').clientHeight+1
        &&document.querySelector('.kp-inputs').clientHeight>320
        &&getComputedStyle(document.querySelector('.kp-pick input')).display==='none'
        &&document.querySelector('.kp-sheet').scrollWidth<=innerWidth
    assert(await page.evaluate(editorVisible))
    await page.setViewport({width:320,height:568,isMobile:true,hasTouch:true})
    assert(await page.evaluate(editorVisible))
    await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true})
    await page.type('.kp-inputs textarea','Anime & manga')
    await page.click('.kp-blue')
    await page.type('.kp-contact input','@anime')
    await page.evaluate(()=>{document.activeElement.blur();document.querySelector('.kp-sheet').scrollTop=0})
    await page.waitForFunction(()=>document.querySelector('.kp-sheet').scrollTop===0)
    await page.screenshot({path:'snapshots/edit.png'})
    await page.click('.kp-sheet .kg-save')
    await closed()
    assert.equal((await request('me')).account.profile.bio,'Anime & manga')
    assert.equal((await request('me')).account.profile.links.Instagram,'@anime')
    await page.waitForSelector('.kp-account .ka-vip')
    await row('Kualitas default')
    assert.deepEqual(await page.$$eval('.kp-choices button',buttons=>buttons.map(b=>b.textContent)),['Auto','360p','480p','720p','1080p'])
    await page.screenshot({path:'snapshots/quality.png'})
    await page.click('.kp-choices button:last-child')
    await closed()
    assert.equal((await request('me')).account.profile.quality,'1080p')
    await row('Banner')
    await page.click('.kp-pick')
    await closed()
    const photo=(await request('me')).account.profile.banner
    assert(photo.startsWith('data:image/jpeg;base64,'))
    assert.deepEqual(await page.evaluate(async src=>{const image=new Image();image.src=src;await image.decode();return [image.width,image.height]},photo),[640,360])
    await row('Bahasa')
    await page.click('.kp-choices button:last-child')
    await closed()
    await page.waitForSelector('button[aria-label="Autoplay next episode"]')
    await page.click('button[aria-label="Autoplay next episode"]')
    await page.waitForFunction(()=>document.querySelector('button[aria-label="Autoplay next episode"]').getAttribute('aria-checked')==='false')
    for(let i=0;i<25&&(await request('me')).account.profile.autoNext;i++)await new Promise(r=>setTimeout(r,100))
    assert.equal((await request('me')).account.profile.autoNext,false)
    await page.reload()
    await page.waitForSelector('.kg-settings .kg-admin')
    assert.equal(await page.$('.kg-google'),null)
    assert.equal(await page.$eval('button[aria-label="Autoplay next episode"]',b=>b.getAttribute('aria-checked')),'false')
    await page.waitForSelector('.kg-launch-splash',{hidden:true})
    await page.screenshot({path:'snapshots/settings.png'})
    await page.click('.kp-account')
    await page.waitForSelector('.kg-panel .kg-stats')
    await page.screenshot({path:'snapshots/profile.png'})
    await page.keyboard.press('Escape')
    await page.waitForSelector('.kg-panel',{hidden:true})
    await page.$eval('.kg-logout',b=>b.scrollIntoView({block:'end'}))
    assert(await page.$eval('.kg-logout',b=>!b.nextElementSibling && getComputedStyle(b).backgroundColor==='rgb(203, 38, 63)'))
    await page.screenshot({path:'snapshots/logout.png'})
    await page.click('.kg-logout')
    await page.waitForSelector('.kg-welcome')
    assert.equal(await page.$('.kg-settings'),null)
    await at(0)
    assert.equal(await page.$eval('.kg-steps [aria-current]',el=>el.getAttribute('aria-label')),'Welcome')
    await page.reload()
    await page.waitForSelector('.kg-google:enabled')
    await at(0)
    assert.equal(await page.$('.kg-settings'),null)
    await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}])
    for(const [width,height] of [[360,640],[320,568],[740,360]]){
        await page.setViewport({width,height,isMobile:true,hasTouch:true})
        for(const index of [0,1,2]){
            await page.click('.kg-steps button:nth-child('+(index+1)+')')
            await at(index)
        }
        await page.$eval('.kg-google',b=>b.scrollIntoView({block:'center'}))
        assert(await page.$eval('.kg-google',b=>{
            const box=b.getBoundingClientRect()
            return box.left>=0&&box.right<=innerWidth&&box.top>=0&&box.bottom<=innerHeight
        }))
        await page.click('.kg-steps button:first-child')
        await at(0)
    }
    console.log('PASS: compact portrait, landscape, reduced motion, logout survives restart')
    console.log('PASS: mobile onboarding, cancellation, profile banner, language, playback persistence, admin role, stats, logout')
}finally{
    await page.screenshot({path:'snapshots/end.png'})
    await browser.close()
    ui.close()
    server.close()
}

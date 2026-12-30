// Exercises the shipped React reader and episode gate, stubbing only Android messages.
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {readFileSync} from 'node:fs'
import {build} from 'esbuild'
import puppeteer from 'puppeteer-core'

const {outputFiles}=await build({
    stdin:{contents:`
        import {createRoot} from 'react-dom/client'
        import {AuthProvider} from './src/context/AuthContext'
        import ReaderTranslate from './src/components/shared/ReaderTranslate'
        import EpisodeGate from './src/features/player/components/EpisodeGate'
        const root=createRoot(document.getElementById('root'))
        window.episode=n=>root.render(<AuthProvider><EpisodeGate key={n}>
            <div id={'playing-'+n}>Episode {n}</div>
        </EpisodeGate></AuthProvider>)
        root.render(<>
            <section data-novel-chapter><p>One</p><p>Two</p></section>
            <ReaderTranslate/>
            <img data-manga-page width="128" src="/page.webp"/>
            <ReaderTranslate manga/>
        </>)
    `,resolveDir:process.cwd(),loader:'tsx'},
    loader:{'.gif':'dataurl'},define:{'import.meta.env':'{}','process.env.NODE_ENV':'"production"'},
    bundle:true,jsx:'automatic',platform:'browser',write:false,format:'esm'
})
const logo=readFileSync('public/kagenime.webp')
const server=createServer((req,res)=>{
    if(req.url==='/app.js'){res.setHeader('Content-Type','text/javascript');return res.end(outputFiles[0].contents)}
    if(req.url==='/page.webp'){res.setHeader('Content-Type','image/webp');return res.end(logo)}
    res.setHeader('Content-Type','text/html;charset=utf-8')
    res.end('<!doctype html><div id="root"></div><script type="module" src="/app.js"></script>')
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
server.unref()
const browser=await puppeteer.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',args:['--no-sandbox']})
try{
    const page=await browser.newPage()
    page.setDefaultTimeout(10000)
    await page.setUserAgent('Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/140 Mobile')
    await page.evaluateOnNewDocument(()=>{
        window.__TAURI_INTERNALS__={}
        window.requests=[]
        window.KagenimeAndroid={postMessage(raw){
            const {id,args,method}=JSON.parse(raw)
            window.requests.push({method,args})
            const data=method==='readerTranslate'?{lines:['Hasil']}:
                method==='adInfo'?{enabled:window.enabled!==false}:
                method==='adShow'?{rewarded:window.reward===true}:{}
            this.onmessage({data:JSON.stringify({id,data})})
        }}
    })
    await page.goto('http://127.0.0.1:'+server.address().port)
    await page.waitForSelector('.kt-trigger')
    await page.evaluate(()=>document.querySelector('[data-manga-page]').decode())
    for(const index of [0,1]){
        await page.evaluate(i=>document.querySelectorAll('.kt-trigger')[i].click(),index)
        await page.waitForSelector('.kt-sheet')
        if(index===1)await page.click('.kt-langs button:nth-child(2)')
        await page.click('.kt-sheet .kg-save')
        await page.waitForSelector('.kt-results p')
        const request=await page.evaluate(()=>window.requests.filter(r=>r.method==='readerTranslate').at(-1).args)
        if(!index){
            assert.equal(request.source,'auto')
            assert.deepEqual(JSON.parse(request.lines),['One','Two'])
        }else{
            assert.equal(request.source,'ja')
            assert.equal(Buffer.from(request.image,'base64').readUInt16BE(0),0xffd8)
        }
        await page.keyboard.press('Escape')
        await page.waitForSelector('.kt-sheet',{hidden:true})
    }
    assert.equal(await page.$eval('[data-novel-chapter]',e=>e.textContent),'OneTwo')
    console.log('PASS: chapter paragraphs, visible page JPEG, OCR language choice, dismissal and original content')
    for(const n of [1,2,3,4,5]){
        await page.evaluate(i=>{window.reward=i===2;window.enabled=i!==5;window.episode(i)},n)
        if(n===1||n===2||n===4){
            await page.waitForSelector('.kt-before button')
            assert.equal(await page.$('#playing-'+n),null)
            await page.click('.kt-before button:'+(n===1?'first':'last')+'-child')
        }
        await page.waitForSelector('#playing-'+n)
    }
    assert.equal(await page.evaluate(()=>window.requests.filter(r=>r.method==='adShow').length),2)
    console.log('PASS: skip, opt in, reward once, dismiss without reward, unavailable ad')
}finally{
    await browser.close()
    server.close()
}

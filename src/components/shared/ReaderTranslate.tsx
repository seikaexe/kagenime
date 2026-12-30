import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Languages, X } from 'lucide-react'
import { androidCall,tauriAndroid } from '../../platform/tauri/android'
import { createLocalMediaProxyUrl } from '../../platform/localMediaProxy'
import { language } from '../../utils/language'

type Reply={lines:string[],source?:string}
const sources={auto:'Auto',en:'English',ja:'日本語',ko:'한국어',zh:'中文'}
type Source=keyof typeof sources

// In long-strip mode several chapters may be mounted at once.
function visible<T extends HTMLElement>(selector:string):T|undefined {
    let best:T|undefined,score=0
    document.querySelectorAll<T>(selector).forEach(el=>{
        const r=el.getBoundingClientRect()
        const h=Math.max(0,Math.min(r.bottom,innerHeight)-Math.max(0,r.top))
        const w=Math.max(0,Math.min(r.right,innerWidth)-Math.max(0,r.left))
        if(w*h>score){score=w*h;best=el}
    })
    return best
}

async function raster(page:HTMLImageElement,signal:AbortSignal){
    if(!page.complete||!page.naturalWidth)throw Error('Tunggu sampai halaman selesai dimuat')
    const canvas=document.createElement('canvas')
    const ctx=canvas.getContext('2d')
    if(!ctx)throw Error('Gambar tidak dapat dibuka')
    const ratio=Math.min(1,1550/page.naturalWidth)
    const height=Math.round(page.naturalHeight*ratio)
    const width=Math.max(1,Math.round(page.naturalWidth*ratio))
    canvas.width=width
    async function* tiles(){
        let source:HTMLImageElement|ImageBitmap=page
        try{
            for(let y=0;y<height;y+=2350){
                if(signal.aborted)return
                canvas.height=Math.min(2400,height-y)
                const draw=()=>{
                    ctx!.fillStyle='white'
                    ctx!.fillRect(0,0,canvas.width,canvas.height)
                    ctx!.drawImage(source,0,-y,canvas.width,height)
                    return canvas.toDataURL('image/jpeg',.9).split(',')[1]
                }
                let data:string
                try{data=draw()}catch{
                    // WebView disallows canvas reads from cross-origin images.
                    const url=page.currentSrc||page.src
                    const local=/^https?:/.test(url)&&!new URL(url).hostname.endsWith('.localhost')
                        ?await createLocalMediaProxyUrl(url):url
                    const response=await fetch(local,{signal})
                    if(!response.ok)throw Error('Gambar tidak dapat dibuka')
                    source=await createImageBitmap(await response.blob())
                    canvas.width=width
                    data=draw()
                }
                yield data
            }
        }finally{
            if(typeof ImageBitmap!=='undefined' && source instanceof ImageBitmap)source.close()
            canvas.width=canvas.height=0
        }
    }
    return tiles()
}

function chapterParts(element:HTMLElement):string[][] {
    const text=element.innerText.split(/\n+/).map(line=>line.trim()).filter(Boolean)
    const result:string[][]=[]
    let count=0
    for(const line of text){
        for(let n=0;n<line.length;n+=12000){
            const chunk=line.slice(n,n+12000)
            if(!result.length||result[result.length-1].length>=80||count+chunk.length>16000){result.push([]);count=0}
            result[result.length-1].push(chunk)
            count+=chunk.length
        }
    }
    return result
}

export default function ReaderTranslate({manga=false}:{manga?:boolean}){
    const [open,setOpen]=useState(false)
    const [source,setSource]=useState<Source>(manga?'en':'auto')
    const [result,write]=useState<string[]>([])
    const [busy,setBusy]=useState(false)
    const [message,note]=useState('')
    const request=useRef<AbortController|null>(null)
    const en=language()==='en'
    useEffect(()=>{
        if(!open)return
        function back(event:Event){
            if(event instanceof KeyboardEvent && event.key!=='Escape')return
            event.stopImmediatePropagation()
            setOpen(false)
        }
        window.addEventListener('kagenime-native-back',back,true)
        window.addEventListener('keydown',back,true)
        return ()=>{
            window.removeEventListener('kagenime-native-back',back,true)
            window.removeEventListener('keydown',back,true)
            if(request.current){
                request.current.abort()
                request.current=null
                void androidCall('cancelTranslation').catch(()=>{})
            }
        }
    },[open])
    if(!tauriAndroid())return null
    async function run(){
        if(request.current)return
        const control=new AbortController()
        const {signal}=control
        request.current=control
        setBusy(true);note('');write([])
        let total=0
        async function translate(args:{image:string}|{lines:string}){
            if(signal.aborted)return
            const reply=await androidCall<Reply>('readerTranslate',{source,...args})
            if(signal.aborted)return
            const translated=reply.lines.filter(t=>t.trim())
            total+=translated.length
            write(rows=>[...rows,...translated])
        }
        try{
            if(manga){
                const img=visible<HTMLImageElement>('img[data-manga-page]')
                if(!img)throw Error('Buka halaman manga terlebih dulu')
                for await(const image of await raster(img,signal))await translate({image})
            }else{
                const chapter=visible<HTMLElement>('[data-novel-chapter]')
                if(!chapter)throw Error('Buka bab terlebih dulu')
                for(const lines of chapterParts(chapter)){
                    if(signal.aborted)return
                    await translate({lines:JSON.stringify(lines)})
                }
            }
            if(!signal.aborted&&!total)note('Teks tidak terbaca')
        }catch(e){
            if(!signal.aborted)note(e instanceof Error && !/https?:|fetch|canvas/i.test(e.message)?e.message:'Gambar tidak dapat dibuka')
        }finally{
            if(!signal.aborted){setBusy(false);request.current=null}
        }
    }
    function start(){
        setOpen(true);write([]);setBusy(false);note('')
    }
    return <>
        <button type="button" className="kt-trigger" aria-label={en?'Translate to Indonesian':'Terjemahkan ke bahasa Indonesia'} onClick={start}>
            <Languages size={18}/><span>Terjemahkan</span>
        </button>
        {open&&createPortal(<div className="kp-overlay" onClick={e=>{e.stopPropagation();if(e.target===e.currentTarget)setOpen(false)}}>
            <section role="dialog" aria-modal="true" aria-label="Terjemahkan" className="kp-sheet kt-sheet">
                <header><button aria-label="Tutup" onClick={()=>setOpen(false)}><X size={22}/></button>
                    <h2>Terjemahkan ke bahasa Indonesia</h2></header>
                <div className="kt-langs" aria-label="Pilih bahasa sumber">
                    {(Object.keys(sources) as Source[]).filter(k=>!manga||k!=='auto').map(k=>
                        <button key={k} aria-pressed={source===k} disabled={busy} onClick={()=>{setSource(k);write([]);note('')}}>{sources[k]}</button>)}
                </div>
                <small>{en?'Choose the original language · First use downloads a language model':'Pilih bahasa asli · Pemakaian pertama mengunduh model bahasa'}</small>
                <button className="kg-save" disabled={busy} onClick={()=>void run()}>{busy?'Menerjemahkan…':manga?'Terjemahkan halaman':(en?'Translate chapter':'Terjemahkan bab')}</button>
                {message&&<p role="alert">{message}</p>}
                {result.length>0&&<div className="kt-results" lang="id" data-verbatim>
                    <small>Translated by Google</small>
                    {result.map((line,i)=><p key={i}>{line}</p>)}
                </div>}
            </section>
        </div>,document.body)}
    </>
}

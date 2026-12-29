import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Send, X, Play, Smile } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { GoogleButton } from './KageSettings'

type Row = {id:number,uid:string,body:string,created:number,nickname:string,username:string,avatar:string,color:string,border:string,watch?:NowWatchingRef}
interface GlobalChatDrawerProps { isOpen:boolean; onClose:()=>void; asPage?:boolean }
type NowWatchingRef={label:string,route?:string}
const formatPlaybackTime = (seconds: number): string => {
    const total = Math.max(0, Math.floor(seconds));
    const hrs = Math.floor(total / 3600);
    const mins = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    const secStr = String(secs).padStart(2, '0');
    if (hrs > 0) return `${hrs}:${String(mins).padStart(2, '0')}:${secStr}`;
    return `${mins}:${secStr}`;
};

const getLiveNowWatching = (): NowWatchingRef | undefined => {
    const win = window as Window & {
        __yorumiNowWatching?: {
            title: string;
            seasonNumber?: number;
            episodeNumber: string;
            routeBase: string;
        } | null;
    };
    const active = win.__yorumiNowWatching;
    if (!active?.title || !active.episodeNumber) return undefined;
    const video = document.querySelector('video');
    const currentSeconds = video && Number.isFinite(video.currentTime) && video.currentTime >= 0
        ? Math.floor(video.currentTime)
        : 0;
    const hasSeasonInTitle = /\bseason\s+\d+\b|\bS\d+\b/i.test(active.title);
    const seasonPart = !hasSeasonInTitle && active.seasonNumber && active.seasonNumber > 0
        ? ` S${active.seasonNumber}`
        : '';
    const timePart = video ? ` ${formatPlaybackTime(currentSeconds)}` : '';
    const label = `${active.title}${seasonPart} E${active.episodeNumber}${timePart}`.trim();
    const route = currentSeconds > 0
        ? `${active.routeBase}&t=${currentSeconds}`
        : active.routeBase;
    return { label, route };
};

export default function GlobalChatDrawer({isOpen,onClose,asPage=false}:GlobalChatDrawerProps) {
    const {loggedIn,user,prefs,request,error:authError}=useAuth()
    const [rows,setRows]=useState<Row[]>([])
    const [text,setText]=useState('')
    const [emoji,showEmoji]=useState(false)
    const [error,setError]=useState('')
    const [online,setOnline]=useState(false)
    const [busy,setBusy]=useState(false)
    const [share,setShare]=useState(false)
    const scroll=useRef<HTMLDivElement>(null)
    const navigate=useNavigate()
    useEffect(()=>{
        if(!isOpen||!loggedIn)return
        let stopped=false,wait=false,after=0,timer=0,retry=1000
        async function listen(){
            if(stopped)return
            try{
                const {messages,profile}=await request<{messages:Row[],profile?:Pick<Row,'uid'|'nickname'|'username'|'avatar'|'border'|'color'>}>('chatRead',{after,wait})
                wait=true
                if(stopped)return
                setOnline(true);retry=1000
                if(profile)setRows(old=>old.map(m=>m.uid===profile.uid?{...m,...profile}:m))
                if(messages.length){
                    const box=scroll.current
                    const pinned=!after||!box||box.scrollHeight-box.scrollTop-box.clientHeight<92
                    after=messages[messages.length-1].id
                    setRows(old=>[...old,...messages].slice(-120))
                    if(pinned)requestAnimationFrame(()=>scroll.current?.scrollTo(0,scroll.current.scrollHeight))
                }
                timer=window.setTimeout(listen,100)
            } catch {
                if(stopped)return
                setOnline(false);timer=window.setTimeout(listen,retry);retry=Math.min(retry*2,15000)
            }
        }
        void listen()
        return ()=>{stopped=true;window.clearTimeout(timer);setOnline(false);setRows([]);setText('');setError('')}
    },[isOpen,loggedIn,request,user.uid])
    useEffect(()=>{
        if(!isOpen)return
        const esc=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose()}
        window.addEventListener('keydown',esc)
        return ()=>window.removeEventListener('keydown',esc)
    },[isOpen,onClose])
    if(!isOpen)return null
    async function send(){
        if(!text.trim()||busy)return
        setBusy(true);setError('')
        try{
            await request('chatSend',{body:text.trim(),watch:share?getLiveNowWatching():undefined})
            setText('');setShare(false);showEmoji(false)
            scroll.current?.scrollTo(0,scroll.current.scrollHeight)
        }catch(e){setError(e instanceof Error?e.message:'Pesan belum terkirim')}
        finally{setBusy(false)}
    }
    return <aside className={'kg-chat'+(asPage?' kg-page':'')} aria-label="Global Chat">
        <header><button aria-label="Tutup" onClick={onClose}>{asPage?<ArrowLeft/>:<X/>}</button>
            <strong>Global Chat</strong>
            {loggedIn&&<small style={{color:online?'#8aebc7':'#ffc58a'}}>{online?'Terhubung':'Menghubungkan…'}</small>}
        </header>
        {!loggedIn?<div className="kg-intro">
            <img src="/kagenime.webp" width="70" height="70" alt="Kagenime"/>
            <h2>Gabung percakapan</h2>
            <p>Bagikan anime favoritmu dan temukan rekomendasi baru</p>
            <GoogleButton/>
            {authError&&<p role="alert">{authError}</p>}
            <button onClick={()=>{if(!asPage)onClose();navigate('/menu/settings')}}>Pengaturan Kagenime</button>
        </div>:<>
            <div className="kg-feed" ref={scroll} role="log" aria-live="polite">
                {!rows.length&&online&&<p>Belum ada pesan, mulai percakapan pertama</p>}
                {rows.map(m=>{
                    const author=m.uid===user.uid?prefs:m
                    const route=m.watch?.route
                    return <article key={m.id}>
                        <img alt="" style={{borderColor:author.border}} src={author.avatar||'/cid.webp'} referrerPolicy="no-referrer"/>
                        <div data-verbatim>
                            <b style={{color:author.color}}>{author.nickname}</b> <small>@{author.username} · {new Date(m.created).toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'})}</small>
                            <p>{m.body}</p>
                            {route&&/^\/anime\//.test(route)&&<button onClick={()=>{if(!asPage)onClose();navigate(route)}}><Play size={12}/>{m.watch?.label}</button>}
                        </div>
                    </article>
                })}
            </div>
            {error&&<p role="alert" className="kg-note">{error}</p>}
            {emoji&&<div className="kg-emoji">{Array.from('😂🔥😍✨😎👏💜🍿😅🥲').map(e=><button key={e} onClick={()=>{if(text.length<499)setText(text+e)}}>{e}</button>)}</div>}
            {getLiveNowWatching()&&<label className="kg-share"><input type="checkbox" checked={share} onChange={e=>setShare(e.target.checked)}/> Bagikan episode yang sedang diputar</label>}
            <form onSubmit={e=>{e.preventDefault();void send()}}>
                <button type="button" aria-label="Emoji" onClick={()=>showEmoji(!emoji)}><Smile size={21}/></button>
                <input value={text} disabled={busy} maxLength={500} onChange={e=>setText(e.target.value)} aria-label="Pesan" placeholder="Tulis pesan…"/>
                <button aria-label="Kirim" disabled={busy||!text.trim()}><Send size={18}/></button>
            </form>
        </>}
    </aside>
}

import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Send, X, Play, Smile } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { Admin,showProfile } from './SocialPanel'
import { archive,connectChat,type ChatRow as Row } from '../../services/deviceChat'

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
    const {loggedIn,user,prefs,social,server,admin}=useAuth()
    const [rows,setRows]=useState<Row[]>([])
    const [text,setText]=useState('')
    const [emoji,showEmoji]=useState(false)
    const [error,setError]=useState('')
    const [online,setOnline]=useState(false)
    const [count,setCount]=useState(0)
    const key=server+'/'+user.uid
    const [consent,accept]=useState(false)
    const room=useRef<ReturnType<typeof connectChat>|null>(null)
    const last=useRef(0)
    const [busy,setBusy]=useState(false)
    const [share,setShare]=useState(false)
    const scroll=useRef<HTMLDivElement>(null)
    const navigate=useNavigate()
    function pin(){
        requestAnimationFrame(()=>scroll.current?.scrollTo(0,scroll.current.scrollHeight))
    }
    function append(row:Row){
        setRows(old=>[...old,row].slice(-300))
        void archive(key,row).catch(()=>setError('Riwayat lokal tidak dapat disimpan'))
        pin()
    }
    useEffect(()=>{
        if(!isOpen||!loggedIn)return
        let alive=true
        archive(key).then(data=>{if(alive){setRows(data);pin()}}).catch(()=>{if(alive)setError('Riwayat lokal tidak dapat dibuka')})
        return ()=>{alive=false;setRows([]);setText('');setError('');accept(false)}
    },[key,isOpen,loggedIn])
    useEffect(()=>{
        if(!isOpen||!loggedIn||!consent)return
        if(typeof RTCPeerConnection==='undefined'){setError('Perbarui Android System WebView');return}
        const chat=connectChat(data=>social(data),append,(n,ready)=>{setCount(n);setOnline(ready)})
        room.current=chat
        return ()=>{chat.close();room.current=null;setCount(0);setOnline(false)}
    },[isOpen,loggedIn,social,key,consent])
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
            if(Date.now()-last.current<650)throw Error('Tunggu sebentar sebelum mencoba lagi')
            const watch=share?getLiveNowWatching():undefined
            const data={body:text.trim(),watch:watch?.route?{route:watch.route,label:watch.label}:undefined}
            if(!room.current?.send(data))throw Error('Belum ada perangkat terhubung')
            last.current=Date.now()
            const {nickname,username,avatar,border,color}=prefs
            append({nickname,username,avatar,border,color,uid:user.uid,admin,...data,id:'me-'+last.current,created:last.current})
            setText('');setShare(false);showEmoji(false)
            scroll.current?.scrollTo(0,scroll.current.scrollHeight)
        }catch(e){setError(e instanceof Error?e.message:'Pesan belum terkirim')}
        finally{setBusy(false)}
    }
    return <aside className={'kg-chat'+(asPage?' kg-page':'')} aria-label="Global Chat">
        <header><button aria-label="Tutup" onClick={onClose}>{asPage?<ArrowLeft/>:<X/>}</button>
            <strong>Global Chat</strong>
            {consent&&<small style={{color:count?'#8aebc7':'#ffc58a'}}>{online?count+' online':'Menghubungkan…'}</small>}
        </header>
        {!consent?<div className="kg-intro">
            <img src="/kagenime.webp" width="70" height="70" alt="Kagenime"/>
            <h2>Global Chat</h2>
            <p>Pesan dikirim langsung ke perangkat yang tersambung dan disimpan di HP masing-masing</p>
            <p>Koneksi langsung dapat memperlihatkan alamat IP kamu kepada peserta lain</p>
            {server?<button className="kg-save" disabled={!loggedIn} onClick={()=>accept(true)}>Gabung percakapan</button>:<p>Layanan komunitas belum terhubung</p>}
        </div>:<>
            <details className="kg-share"><summary>Riwayat di perangkat ini</summary>
                <button onClick={()=>{if(confirm('Hapus riwayat chat di perangkat ini?'))void archive(key,undefined,true).then(()=>setRows([])).catch(()=>setError('Gagal menghapus riwayat'))}}>Hapus riwayat</button>
            </details>
            <div className="kg-feed" ref={scroll} role="log" aria-live="polite">
                {online&&!count&&<p>Menunggu perangkat lain terhubung</p>}
                {rows.map(m=>{
                    const author=m.uid===user.uid?prefs:m
                    const route=m.watch?.route
                    return <article key={m.id}>
                        <img onClick={()=>showProfile(m.uid)} alt="" style={{borderColor:author.border}} src={author.avatar||'/cid.webp'} referrerPolicy="no-referrer"/>
                        <div data-verbatim>
                            <b role="button" onClick={()=>showProfile(m.uid)} style={{color:author.color}}>{author.nickname}<Admin active={m.uid===user.uid?admin:m.admin}/></b> <small>@{author.username} · {new Date(m.created).toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'})}</small>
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
                <button aria-label="Kirim" disabled={busy||!count||!text.trim()}><Send size={18}/></button>
            </form>
        </>}
    </aside>
}

import {useEffect,useState,useRef,type ReactNode} from 'react'
import {createPortal} from 'react-dom'
import {useNavigate} from 'react-router-dom'
import {ArrowLeft,MessageCircle,Send,Trash2} from 'lucide-react'
import {backgrounds,useAuth} from '../../context/AuthContext'
import type {Person} from '../../services/deviceChat'
import {storage} from '../../utils/storage'

type View={action:'profile',target:string}|{action:'comments',series:string,title:string,episode:string}|{action:'friends'|'ranking'|'clans'}
type Relation='none'|'friends'|'sent'|'received'
type Member=Person&{relation?:Relation,xp?:number,level?:number}
type Comment={id:number,title:string,episode:string,body:string,author:Person,created:number}
type Profile=Member&{hidden:boolean,background:string,banner?:string,created:string,clan?:string,
    minutes:number,total:number,history?:string[],favorites?:string[],comments:Comment[]}
type List={people:Member[],mine?:number,clans?:{id:number,name:string,size:number}[]}
export const openSocial=(view:View)=>window.dispatchEvent(new CustomEvent('kagenime-social',{detail:view}))
export const showProfile=(target:string)=>openSocial({action:'profile',target})
export const Admin=({active}:{active?:boolean})=>active?<span className="kg-admin" data-verbatim>ADMIN</span>:null
export function CommentsButton({series,title,episode=''}:{series:string,title:string,episode?:string}){
    const {loggedIn}=useAuth()
    if(!loggedIn||!series)return null
    return <button className="kg-action" onClick={()=>openSocial({action:'comments',series,title,episode})}>
        <MessageCircle size={17}/><span>Komentar</span>{episode&&<small>{episode}</small>}</button>
}
function Identity({person:p,children}:{person:Member,children?:ReactNode}){
    return <button className="kg-person" onClick={()=>showProfile(p.uid)}>
        <img alt="" style={{borderColor:p.border}} src={p.avatar} referrerPolicy="no-referrer"/>
        <div><b data-verbatim style={{color:p.color}}>{p.nickname}<Admin active={p.admin}/></b>
            <small data-verbatim>@{p.username}</small></div>{children}
    </button>
}
function Post({comment:c,remove}:{comment:Comment,remove?:()=>void}){
    return <article className="kg-post">
        <Identity person={c.author}/>
        <small>{c.title} · {c.episode||'Anime'} · {new Date(c.created).toLocaleDateString()}</small>
        <p data-verbatim>{c.body}</p>
        {remove&&<button aria-label="Hapus komentar" onClick={remove}><Trash2 size={16}/></button>}
    </article>
}
function Thread({view}:{view:Extract<View,{action:'comments'}>}){
    const {social,user}=useAuth()
    const [episode,filter]=useState(view.episode)
    const [rows,setRows]=useState<Comment[]>([])
    const [body,input]=useState('')
    const [busy,setBusy]=useState(false)
    const [notice,say]=useState('')
    const generation=useRef(0)
    async function refresh(extra:{remove?:number,body?:string,before?:number}={}){
        const n=++generation.current
        const writing=!!Object.keys(extra).length
        if(writing)setBusy(true)
        try{
            const data=await social<{comments:Comment[]}>({...view,episode,...extra,title:view.title.slice(0,250)})
            if(n!==generation.current)return
            setRows(old=>extra.before?[...old,...data.comments]:data.comments)
            if(extra.body)input('')
            say('')
        }catch(e){if(n===generation.current)say(String((e as Error).message))}
        finally{if(writing)setBusy(false)}
    }
    useEffect(()=>{
        setRows([]);void refresh()
        return ()=>{generation.current++}
    },[episode])
    useEffect(()=>{
        if(busy||rows.length>30)return
        const timer=setInterval(()=>{if(!document.hidden)void refresh()},12000)
        return ()=>clearInterval(timer)
    },[busy,episode,rows.length])
    return <>
        <h3>{view.title}</h3>
        <div className="kg-tabs">
            {view.episode&&<button disabled={busy} aria-pressed={!!episode} onClick={()=>filter(view.episode)}>{view.episode}</button>}
            <button disabled={busy} aria-pressed={!episode} onClick={()=>filter('')}>Semua episode</button>
        </div>
        <form className="kg-compose" onSubmit={e=>{e.preventDefault();if(!busy&&body.trim())void refresh({body})}}>
            <input placeholder={episode?'Komentar episode ini':'Komentar untuk anime ini'} value={body} maxLength={500} onChange={e=>input(e.target.value)}/>
            <button aria-label="Kirim" disabled={busy||!body.trim()}><Send size={18}/></button>
        </form>
        {notice&&<p role="alert">{notice}</p>}
        {!rows.length&&!notice&&<p>Belum ada komentar</p>}
        {rows.map(c=><Post key={c.id} comment={c} remove={c.author.uid===user.uid&&!busy?()=>void refresh({remove:c.id}):undefined}/>)}
        {!!rows.length&&rows.length%30===0&&<button className="kg-action" disabled={busy}
            onClick={()=>void refresh({before:rows[rows.length-1].id})}>Muat lainnya</button>}
    </>
}
function readTitles(keys:string[]){
    return keys.flatMap(key=>{
        try{
            const rows=JSON.parse(localStorage.getItem('yorumi_'+key)||'[]')
            if(!Array.isArray(rows))return []
            return rows.map(x=>x?.animeTitle||x?.title||x?.mangaTitle||x?.novelTitle).filter((s):s is string=>typeof s==='string')
        }catch{return []}
    })
}
function MemberProfile({target,close}:{target:string,close:()=>void}){
    const {user,social,prefs,server,admin}=useAuth()
    const navigate=useNavigate()
    const self=target===user.uid
    const [profile,setProfile]=useState<Profile>()
    const [notice,say]=useState('')
    const [tab,select]=useState<'comments'|'favorites'|'history'>('comments')
    const [busy,setBusy]=useState(false)
    async function load(op?:string){
        if(!server&&self){
            const minutes=Math.floor(storage.getAnimeWatchTimeTotalSeconds()/60)
            setProfile({...prefs,uid:user.uid,admin,hidden:false,created:user.metadata.creationTime||new Date().toISOString(),
                comments:[],total:0,minutes,xp:minutes*10,level:1+Math.floor(minutes/10)})
            return
        }
        setBusy(true);say('')
        try{setProfile(await social<Profile>({action:op?'friend':'profile',target,op}))}
        catch(e){say((e as Error).message)}
        finally{setBusy(false)}
    }
    useEffect(()=>{void load()},[target])
    if(!profile)return <p>{notice||'Memuat profil…'}</p>
    const p=profile
    const d=new Date(p.created),t=new Date()
    const months=Math.max(0,(t.getFullYear()-d.getFullYear())*12+t.getMonth()-d.getMonth()-Number(t.getDate()<d.getDate()))
    const favorites=self?readTitles(['favorite_anime','favorite_manga','favorite_ln']):p.favorites
    const history=self?readTitles(['continue_watching','continue_reading','ln_continue_reading_v1']):p.history
    const list=tab==='favorites'?favorites:history
    const minutes=self?Math.max(p.minutes,Math.floor(storage.getAnimeWatchTimeTotalSeconds()/60)):p.minutes
    return <>
        <div className="kg-cover" style={{background:profileCover(p.banner,p.background)}}>
            <img src={p.avatar} referrerPolicy="no-referrer" style={{borderColor:p.border}} alt=""/>
            <div data-verbatim><b style={{color:p.color}}>{p.nickname}<Admin active={p.admin}/></b><small>@{p.username}</small></div>
        </div>
        <div className="kg-spread"><b>Lv {p.level} · {p.xp} EXP</b>{p.clan&&<span data-verbatim>{p.clan}</span>}</div>
        <progress value={(p.xp||0)%100} max={100}/>
        {self?<button className="kg-action" onClick={()=>{close();navigate('/menu/settings')}}>Edit profil</button>:
            <div className="kg-tabs">
                {p.relation==='none'&&<button disabled={busy} onClick={()=>void load('request')}>Tambah teman</button>}
                {p.relation==='received'&&<button disabled={busy} onClick={()=>void load('accept')}>Terima permintaan</button>}
                {p.relation!=='none'&&<button disabled={busy} onClick={()=>void load('remove')}>{p.relation==='sent'?'Batalkan permintaan':p.relation==='received'?'Tolak':'Hapus teman'}</button>}
            </div>}
        {notice&&<p role="alert">{notice}</p>}
        {p.hidden?<p>Profil privat</p>:<>
            <div className="kg-stats">{[[months,'Bulan'],[p.total,'Komentar'],[history?.length??'–','Riwayat'],[minutes,'Menit']].map(([v,k])=>
                <div key={k}><strong>{v}</strong><small>{k}</small></div>)}</div>
            <div className="kg-tabs">{(['comments','favorites','history'] as const).map(k=>
                <button key={k} aria-pressed={tab===k} onClick={()=>select(k)}>{{comments:'Komentar',favorites:'Favorit',history:'Riwayat'}[k]}</button>)}</div>
            {tab==='comments'?(p.comments.length?p.comments.map(c=><Post key={c.id} comment={c}/>):<p>Belum ada komentar</p>):
                !list?<p>Koleksi tidak dibagikan</p>:list.length?list.map((title,i)=><article className="kg-post" key={i}>{title}</article>):<p>Belum ada judul</p>}
        </>}
    </>
}
export function profileCover(banner:string|undefined,background:string){
    return (banner?'linear-gradient(0deg,#090713ef,transparent 80%),url("'+banner+'") center / cover,':'')+(backgrounds[background]||backgrounds.aurora)
}
function Directory({action}:{action:'friends'|'ranking'|'clans'}){
    const {social,request}=useAuth()
    const [result,setResult]=useState<List>()
    const [name,type]=useState('')
    const [notice,say]=useState('')
    const [busy,setBusy]=useState(false)
    const [matches,match]=useState<Member[]>([])
    async function fetchList(extra:Record<string,unknown>={}){
        setBusy(true);say('')
        try{
            if(action==='friends'&&name.trim()){
                const {users}=await request<{users:(Member&{displayName:string})[]}>('findUsers',{query:name.trim(),limit:24})
                match(users.map(p=>({...p,nickname:p.displayName})))
                if(!users.length)say('Tidak ada hasil')
            }else{
                setResult(await social<List>({action,...extra}))
                if(extra.op)type('')
            }
        }catch(e){say((e as Error).message)}
        finally{setBusy(false)}
    }
    useEffect(()=>{void fetchList()},[action])
    return <>
        {action!=='ranking'&&<form className="kg-compose" onSubmit={e=>{e.preventDefault();void fetchList({query:name})}}>
            <input value={name} maxLength={30} onChange={e=>{type(e.target.value);match([]);say('')}} placeholder={action==='friends'?'Nama atau username':'Nama clan'}/>
            <button disabled={busy}>Cari</button>
        </form>}
        {notice&&<p role="alert">{notice}</p>}
        {matches.map(p=><Identity key={p.uid} person={p}/>)}
        {action==='clans'&&result&&<>
            {!result.mine&&<button className="kg-action" disabled={busy||name.trim().length<3} onClick={()=>void fetchList({op:'create',name})}>Buat clan</button>}
            {result.clans?.map(c=><div className="kg-spread" key={c.id}>
                <b data-verbatim>{c.name} · {c.size}</b>
                {result.mine===c.id?<button disabled={busy} onClick={()=>void fetchList({op:'leave'})}>Keluar clan</button>:
                    !result.mine&&<button disabled={busy} onClick={()=>void fetchList({op:'join',id:c.id})}>Gabung</button>}
            </div>)}
            {!!result.mine&&<h3>Anggota clan</h3>}
        </>}
        {action==='ranking'&&<p>10 EXP per menit menonton · 100 EXP per level</p>}
        {action==='friends'&&<h3>Teman dan permintaan</h3>}
        {result?.people.map((p,i)=><Identity key={p.uid} person={p}>
            {action==='ranking'?<strong>#{i+1} · {p.xp} EXP</strong>:action==='friends'&&<small>{p.relation==='sent'?'Terkirim':p.relation==='received'?'Menunggu':'Teman'}</small>}
        </Identity>)}
        {result&&!result.people.length&&action!=='clans'&&<p>Belum ada data</p>}
    </>
}
const labels={profile:'Profil',ranking:'Leaderboard EXP',friends:'Teman',clans:'Clan',comments:'Komentar'}
export function SocialPanel(){
    const {loggedIn,server,user}=useAuth()
    const [stack,push]=useState<View[]>([])
    const view=stack[stack.length-1]
    const back=()=>push(s=>s.slice(0,-1))
    useEffect(()=>{
        function open(event:Event){
            const next=(event as CustomEvent<View>).detail
            push(s=>JSON.stringify(s[s.length-1])===JSON.stringify(next)?s:[...s.slice(-9),next])
        }
        window.addEventListener('kagenime-social',open)
        return ()=>window.removeEventListener('kagenime-social',open)
    },[])
    useEffect(()=>{
        if(!view)return
        function close(e:Event){
            if(e instanceof KeyboardEvent&&e.key!=='Escape')return
            e.stopImmediatePropagation();back()
        }
        window.addEventListener('yorumi-native-back',close,true)
        window.addEventListener('keydown',close,true)
        return ()=>{window.removeEventListener('yorumi-native-back',close,true);window.removeEventListener('keydown',close,true)}
    },[view])
    if(!loggedIn||!view)return null
    return createPortal(<section className="kg-panel" role="dialog" aria-modal="true" aria-label={labels[view.action]} key={JSON.stringify(view)}>
        <header><button aria-label="Kembali" onClick={back}><ArrowLeft size={22}/></button>{labels[view.action]}</header>
        <div className="kg-body">
            {!server&&!(view.action==='profile'&&view.target===user.uid)?<p>Layanan komunitas belum terhubung</p>:view.action==='profile'?<MemberProfile target={view.target} close={()=>push([])}/>:view.action==='comments'?<Thread view={view}/>:<Directory action={view.action}/>}
        </div>
    </section>,document.body)
}

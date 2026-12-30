import {useEffect,useState} from 'react'
import {createPortal} from 'react-dom'
import {useNavigate} from 'react-router-dom'
import {ArrowLeft} from 'lucide-react'
import {backgrounds,useAuth} from '../../context/AuthContext'
import {storage} from '../../utils/storage'

type View={action:'profile',target:string}
type Profile={uid:string,nickname:string,username:string,avatar:string,banner?:string,bio?:string,background:string,
    color:string,border:string,admin?:boolean,hidden:boolean,created:string,xp:number,level:number,minutes:number,history?:string[],favorites?:string[]}
const labels={profile:'Profil'}
export const openSocial=(view:View)=>window.dispatchEvent(new CustomEvent('kagenime-social',{detail:view}))
export const showProfile=(target:string)=>openSocial({action:'profile',target})
export const Admin=({active}:{active?:boolean})=>active?<span className="kg-admin" data-verbatim>ADMIN</span>:null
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
    const {user,social,prefs,admin}=useAuth()
    const navigate=useNavigate()
    const self=target===user.uid
    const [profile,setProfile]=useState<Profile>()
    const [notice,say]=useState('')
    const [tab,select]=useState<'favorites'|'history'>('favorites')
    async function load(){
        if(self){
            const minutes=Math.floor(storage.getAnimeWatchTimeTotalSeconds()/60)
            setProfile({...prefs,uid:user.uid,admin,hidden:false,created:user.metadata.creationTime||new Date().toISOString(),
                minutes,xp:minutes*10,level:1+Math.floor(minutes/10)})
            return
        }
        say('')
        try{setProfile(await social<Profile>({action:'profile',target}))}
        catch(e){say((e as Error).message)}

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
        <div className="kg-spread"><b>Lv {p.level} · {p.xp} EXP</b></div>
        <progress value={(p.xp||0)%100} max={100}/>
        {p.bio&&<p data-verbatim>{p.bio}</p>}
        {self&&<button className="kg-action" onClick={()=>{close();navigate('/menu/settings',{state:{editProfile:true}})}}>Edit profil</button>}
        {notice&&<p role="alert">{notice}</p>}
        {p.hidden?<p>Profil privat</p>:<>
            <div className="kg-stats">{[[months,'Bulan'],[history?.length??'–','Riwayat'],[minutes,'Menit']].map(([v,k])=>
                <div key={k}><strong>{v}</strong><small>{k}</small></div>)}</div>
            <div className="kg-tabs">{(['favorites','history'] as const).map(k=>
                <button key={k} aria-pressed={tab===k} onClick={()=>select(k)}>{{favorites:'Favorit',history:'Riwayat'}[k]}</button>)}</div>
            {!list?<p>Koleksi tidak dibagikan</p>:list.length?list.map((title,i)=><article className="kg-post" key={i}>{title}</article>):<p>Belum ada judul</p>}
        </>}
    </>
}
export function profileCover(banner:string|undefined,background:string){
    return (banner?'linear-gradient(0deg,#090713ef,transparent 80%),url("'+banner+'") center / cover,':'')+(backgrounds[background]||backgrounds.aurora)
}
export function SocialPanel(){
    const {loggedIn}=useAuth()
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
        window.addEventListener('kagenime-native-back',close,true)
        window.addEventListener('keydown',close,true)
        return ()=>{window.removeEventListener('kagenime-native-back',close,true);window.removeEventListener('keydown',close,true)}
    },[view])
    if(!loggedIn||!view)return null
    return createPortal(<section className="kg-panel" role="dialog" aria-modal="true" aria-label={labels[view.action]} key={JSON.stringify(view)}>
        <header><button aria-label="Kembali" onClick={back}><ArrowLeft size={22}/></button>{labels[view.action]}</header>
        <div className="kg-body">
            <MemberProfile target={view.target} close={()=>push([])}/>
        </div>
    </section>,document.body)
}

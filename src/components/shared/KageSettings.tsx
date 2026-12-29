import { useNavigate } from 'react-router-dom'
import { androidCall,tauriAndroid } from '../../platform/tauri/android'
import { Admin,openSocial,profileCover,showProfile } from './SocialPanel'
import { useEffect, useState } from 'react'
import { useAuth, backgrounds } from '../../context/AuthContext'
import { Camera, Check, LogOut, Play } from 'lucide-react'

const colors=['#c3b5ff','#80e8d2','#ffcf74','#ff92ba','#94c8ff','#ffffff']
const explain=(e:unknown)=>e instanceof Error?e.message:'Gagal menyimpan perubahan'

async function photo(file:Blob,banner=false){
    if(!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>8*1024*1024) throw Error('Pilih JPG, PNG atau WebP maksimal 8 MB')
    const img=await createImageBitmap(file)
    const size=Math.min(img.width/(banner?16:1),img.height/(banner?9:1))
    const width=size*(banner?16:1),height=size*(banner?9:1)
    const c=document.createElement('canvas')
    c.width=banner?640:128
    c.height=banner?360:128
    c.getContext('2d')!.drawImage(img,(img.width-width)/2,(img.height-height)/2,width,height,0,0,c.width,c.height)
    img.close()
    for(const quality of [0.78,0.63,0.45,0.3]){
        const url=c.toDataURL('image/jpeg',quality)
        if(url.length<(banner?220000:24576))return url
    }
    throw Error('Pilih gambar yang lebih kecil')
}
export function ContactAdmin(){
    const [failed,fail]=useState(false)
    return <button className="kg-action" onClick={()=>{
        if(tauriAndroid())void androidCall('contactAdmin').catch(()=>fail(true))
        else location.href='mailto:kagenimeofficial@gmail.com'
    }}><span>Hubungi admin</span>{failed&&<small data-verbatim>kagenimeofficial@gmail.com</small>}</button>
}
function Slider({label,min,max,unit,value,save}:{label:string,min:number,max:number,unit:string,value:number,save:(n:number)=>void}){
    const [n,set]=useState(value)
    useEffect(()=>set(value),[value])
    return <label className="kg-slider"><span>{label}</span><b>{n}{unit}</b>
        <input type="range" min={min} max={max} value={n} onChange={e=>set(Number(e.target.value))}
            onPointerUp={e=>save(Number(e.currentTarget.value))} onKeyUp={e=>save(Number(e.currentTarget.value))}/>
    </label>
}
export function LogoutButton(){
    const {loggedIn,logout,isLoading}=useAuth()
    const navigate=useNavigate()
    if(!loggedIn)return null
    return <button className="kg-logout" data-verbatim type="button" disabled={isLoading} onClick={async()=>{
        await logout()
        navigate('/',{replace:true})
    }}><LogOut size={19}/>Logout</button>
}
export default function KageSettings(){
    const {prefs:p,update,admin,syncEnabled,loggedIn,error,user,server}=useAuth()
    const [nickname,name]=useState(p.nickname)
    const [username,handle]=useState(p.username)
    const navigate=useNavigate()
    const [notice,say]=useState('')
    useEffect(()=>{name(p.nickname);handle(p.username)},[p.nickname,p.username,user.uid])
    async function change(next:Parameters<typeof update>[0]){
        say('')
        try{await update(next);say(loggedIn&&server?'Perubahan tersimpan':'Tersimpan di perangkat ini')}
        catch(e){say(explain(e))}
    }
    function choose(e:React.MouseEvent,banner:boolean){
        if(!tauriAndroid())return
        e.preventDefault()
        void androidCall<{image?:string}>('pickProfileImage').then(async({image})=>{
            if(!image)return
            const compressed=await photo(await (await fetch(image)).blob(),banner)
            await change(banner?{banner:compressed}:{avatar:compressed})
        }).catch(err=>say(explain(err)))
    }
    function save(){
        if(!nickname.trim()||nickname.trim().length>30)return say('Nama panggilan harus berisi 1–30 karakter')
        if(!/^[a-z0-9_]{3,24}$/.test(username))return say('Gunakan 3–24 huruf kecil, angka atau garis bawah')
        void change({nickname:nickname.trim(),username})
    }
    function toggle(field:'privateProfile'|'shareLibrary'|'autoNext'|'animeUpdates'|'skip',label:string){
        return <div className="kg-row"><span>{label}</span><button role="switch" aria-checked={p[field]} aria-label={label}
            onClick={()=>void change({[field]:!p[field]})}><i/></button></div>
    }
    return <section className="kg-settings">
        <div className="kg-id kg-cover" style={{background:profileCover(p.banner,p.background)}}>
            <label onClick={e=>choose(e,false)} className="kg-avatar" style={{borderColor:p.border}} aria-label="Ubah foto profil">
                <img src={p.avatar} alt="Foto profil"/><span><Camera size={15}/></span>
                <input type="file" hidden accept="image/jpeg,image/webp,image/png" onChange={async e=>{
                    const file=e.target.files?.[0];e.target.value=''
                    if(file)try{await change({avatar:await photo(file)})}catch(err){say(explain(err))}
                }}/>
            </label>
            <div style={{minWidth:0,cursor:"pointer"}} onClick={()=>showProfile(user.uid)} data-verbatim>
                <strong style={{color:p.color}}>{nickname||p.nickname}<Admin active={admin}/></strong>
                <div>{username?'@'+username:'Profil lokal'}</div>
            </div>
        </div>
        <div className="kg-tabs">
            <button onClick={()=>showProfile(user.uid)}>Lihat profil</button>
            <label onClick={e=>choose(e,true)}>Banner 16:9<input type="file" hidden accept="image/jpeg,image/webp,image/png" onChange={async e=>{
                const file=e.target.files?.[0];e.target.value=''
                if(file)try{await change({banner:await photo(file,true)})}catch(err){say(explain(err))}
            }}/></label>
            {p.banner&&<button onClick={()=>void change({banner:''})}>Hapus banner</button>}
        </div>
        {(error||notice)&&<p role="status" className="kg-note">{error||notice}</p>}
        <div className="kg-fields">
            <label>Nickname<input value={nickname} maxLength={30} onChange={e=>name(e.target.value)}/></label>
            <label>Username<input autoCapitalize="none" autoCorrect="off" placeholder="nama_kamu" value={username} maxLength={24} onChange={e=>handle(e.target.value.toLowerCase())}/></label>
        </div>
        <button className="kg-save" onClick={save}><Check size={16}/>Simpan profil</button>
        {(['color','border','background'] as const).map(field=><div className="kg-options" key={field}>
            <span>{{color:'Warna nama',border:'Bingkai foto',background:'Latar profil'}[field]}</span>
            <div>{(field==='background'?Object.keys(backgrounds):colors).map(v=><button key={v} type="button" aria-label={field+' '+v}
                aria-pressed={p[field]===v} style={{background:backgrounds[v]||v}} onClick={()=>void change({[field]:v})}>
                {p[field]===v&&<Check size={14} color={field==='background'?'white':'black'}/>}</button>)}</div></div>)}
        <h3>Privasi</h3>
        {toggle('privateProfile','Profil privat')}
        {server&&!p.privateProfile&&<>{(syncEnabled||p.shareLibrary)&&toggle('shareLibrary','Bagikan favorit dan riwayat tersinkron')}
            <p className="kg-note">Atur sinkronisasi di Data dan penyimpanan</p></>}
        <h3>Pemutar</h3>
        {toggle('autoNext','Putar episode berikutnya otomatis')}
        <Slider label="Kecerahan video" min={15} max={100} unit="%" value={p.brightness} save={brightness=>void change({brightness})}/>
        <Slider label="Volume video" min={0} max={100} unit="%" value={p.volume} save={volume=>void change({volume})}/>
        {toggle('skip','Lewati intro otomatis')}
        <Slider label="Durasi intro default" min={0} max={300} unit=" s" value={p.intro} save={intro=>void change({intro})}/>
        <p className="kg-note">Jika waktu intro tidak tersedia, lewati dari awal video · 0 untuk menonaktifkan</p>
        <div className="kg-row"><Play size={16}/>Kualitas default
            <select aria-label="Resolusi default" value={p.quality} onChange={e=>void change({quality:e.target.value})}>
                {['Auto','360p','480p','720p','1080p','1440p','2160p'].map(q=><option key={q}>{q}</option>)}
            </select>
        </div>
        <h3>Notifikasi</h3>
        {toggle('animeUpdates','Update anime')}
        <h3>Sosial</h3>
        <div className="kg-tabs">
            <button onClick={()=>openSocial({action:'friends'})}>Teman</button>
            <button onClick={()=>navigate('/menu/chat')}>Global Chat</button>
            <button onClick={()=>openSocial({action:'ranking'})}>Leaderboard EXP</button>
            <button onClick={()=>openSocial({action:'clans'})}>Clan</button>
        </div>
        <h3>Tentang</h3>
        <div className="kg-row"><span>Bahasa</span><select aria-label="Bahasa" value={p.language||localStorage.getItem('kagenime.lang')||(navigator.language.startsWith('id')?'id':'en')} onChange={e=>void change({language:e.target.value==='id'?'id':'en'})}>
            <option value="id">Bahasa Indonesia</option><option value="en">English</option>
        </select></div>
        <button className="kg-action" onClick={()=>void androidCall('joinTelegram').catch(()=>window.open('https://t.me/kagenime','_blank','noopener'))}>Join Telegram</button>
        <ContactAdmin/>
        <div className="kg-spread"><span>Versi aplikasi</span><b>1.0.0</b></div>
    </section>
}

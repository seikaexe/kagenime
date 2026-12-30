import { useNavigate,useLocation } from 'react-router-dom'
import { createPortal } from 'react-dom'
import { androidCall,tauriAndroid } from '../../platform/tauri/android'
import { Admin,profileCover,showProfile } from './SocialPanel'
import { useEffect, useState, type ReactNode } from 'react'
import { useAuth, backgrounds, type Preferences } from '../../context/AuthContext'
import { storage } from '../../utils/storage'
import { clearOfflineImageCache } from '../../services/offlineImageCache'
import { Camera,Check,LogOut,ChevronRight,ArrowLeft,Image,Contact,EyeOff,Play,SlidersHorizontal,FastForward,Timer,MonitorPlay,Bell,Trash2,Mail,Languages,Info,Send,Shield,Settings2,X, type LucideIcon } from 'lucide-react'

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
        else window.location.href='mailto:kagenimeofficial@gmail.com'
    }}><span>Hubungi admin</span>{failed&&<small data-verbatim>kagenimeofficial@gmail.com</small>}</button>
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

type Extras={language:string,setLanguage:(l:'eng'|'jpy')=>void,downloadedOnly:boolean,setDownloadedOnly:(v:boolean)=>void,
    incognitoMode:boolean,setIncognitoMode:(v:boolean)=>void,refreshUpdates:()=>void}
type Sheet='edit'|'banner'|'quality'|'intro'|'language'|'clear'|'more'|'mix'
type RowProps={icon:LucideIcon,tint:string,title:string,detail?:string,value?:string,checked?:boolean,click?:()=>void}
function Row({icon:Icon,tint,title,detail,value,checked,click}:RowProps){
    const toggle=checked!==undefined
    return <button type="button" className="kp-row" disabled={!click} role={toggle?'switch':undefined}
        aria-label={title} aria-checked={checked} onClick={click}>
        <span className="kp-symbol" style={{color:tint,backgroundColor:tint+'18'}}><Icon size={17} strokeWidth={2}/></span>
        <span className="kp-caption"><span>{title}</span>{detail&&<small>{detail}</small>}</span>
        {toggle?<i aria-hidden/>:<>{value&&<span className="kp-value">{value}</span>}{click&&<ChevronRight size={15}/>}</>}
    </button>
}
function Group({title,children}:{title:string,children:ReactNode}){
    return <section><h3>{title}</h3><div className="kp-list">{children}</div></section>
}
const headers={edit:'Edit profil',banner:'Banner',quality:'Kualitas default',intro:'Durasi intro default',language:'Bahasa',
    clear:'Hapus cache gambar?',more:'Pengaturan lainnya',mix:'Kecerahan dan volume'}
const blue='#75afff',red='#ff7b88',green='#58d7a0',gold='#f3bb63',violet='#b799ff'
export default function KageSettings({extra}:{extra?:Extras}){
    const {prefs:p,update,admin,loggedIn,error,user,server,syncEnabled}=useAuth()
    const location=useLocation()
    const navigate=useNavigate()
    const [sheet,open]=useState<Sheet|null>(()=>location.state?.editProfile?'edit':null)
    const [draft,setDraft]=useState(p)
    const [notice,say]=useState('')
    const [busy,setBusy]=useState(false)
    const [privacy,setPrivacy]=useState(false)
    const xp=Math.floor(storage.getAnimeWatchTimeTotalSeconds()/60)*10
    const lang=p.language||localStorage.getItem('kagenime.lang')||(navigator.language.startsWith('id')?'id':'en')
    function present(next:Sheet){setDraft(p);say('');open(next)}
    useEffect(()=>{
        if(location.state?.editProfile){
            setDraft(p)
            open('edit')
            navigate(location.pathname,{replace:true,state:null})
        }
    },[location,navigate,p])
    useEffect(()=>{
        if(!tauriAndroid())return
        const check=()=>void androidCall<{privacy?:boolean}>('adInfo').then(r=>setPrivacy(!!r.privacy)).catch(()=>{})
        check()
        window.addEventListener('focus',check)
        return ()=>window.removeEventListener('focus',check)
    },[])
    useEffect(()=>{
        if(!sheet)return
        function back(e:Event){
            if(e instanceof KeyboardEvent&&e.key!=='Escape')return
            e.stopImmediatePropagation()
            open(null)
        }
        window.addEventListener('kagenime-native-back',back,true)
        window.addEventListener('keydown',back,true)
        return ()=>{window.removeEventListener('kagenime-native-back',back,true);window.removeEventListener('keydown',back,true)}
    },[sheet])
    async function change(next:Partial<Preferences>,close=false){
        say('');setBusy(true)
        try{
            await update(next)
            if(close)open(null)
        }catch(e){say(explain(e))}
        finally{setBusy(false)}
    }
    async function choose(file:Blob,banner:boolean){
        try{
            const data=await photo(file,banner)
            if(banner)await change({banner:data},true)
            else setDraft(prev=>({...prev,avatar:data}))
        }catch(e){say(explain(e))}
    }
    function picker(banner:boolean){
        return <label className="kp-pick" onClick={async e=>{
            if(!tauriAndroid())return
            e.preventDefault()
            try{
                const {image}=await androidCall<{image?:string}>('pickProfileImage')
                if(image)await choose(await (await fetch(image)).blob(),banner)
            }catch(err){say(explain(err))}
        }}><Camera size={16}/><span>{banner?'Pilih dari galeri':'Ganti foto profil'}</span>
            <input type="file" hidden accept="image/jpeg,image/webp,image/png" onChange={e=>{
                const file=e.target.files?.[0];e.target.value=''
                if(file)void choose(file,banner)
            }}/>
        </label>
    }
    function save(){
        const nickname=draft.nickname.trim()
        if(!nickname)return say('Nama panggilan harus berisi 1–30 karakter')
        if(!/^[a-z0-9_]{3,24}$/.test(draft.username))return say('Gunakan 3–24 huruf kecil, angka atau garis bawah')
        void change({...draft,nickname,bio:draft.bio.trim()},true)
    }
    function options(choices:string[],value:string,pick:(v:string)=>void){
        return <div role="group" className="kp-choices">{choices.map(v=><button key={v} disabled={busy} data-verbatim
            aria-pressed={v===value} onClick={()=>pick(v)}>{v}{v===value&&<Check size={18}/>}</button>)}</div>
    }
    const status=(error||notice)&&<p role="status" className="kg-note">{error||notice}</p>
    return <section className="kg-settings kp">
        <button className="kp-account" onClick={()=>loggedIn?showProfile(user.uid):present('edit')}>
            <img src={p.avatar} alt="" style={{borderColor:p.border}} referrerPolicy="no-referrer"/>
            <span data-verbatim><strong style={{color:p.color}}>{p.nickname}<Admin active={admin}/></strong>
                <small>{p.username?'@'+p.username:'Kagenime'}</small></span><ChevronRight size={19}/>
        </button>
        <div className="kp-xp"><div><b>{xp} XP</b><b>Lv {1+Math.floor(xp/100)}</b><small>{xp%100}%</small></div>
            <progress max="100" value={xp%100}/><small>{100-xp%100} XP <span>ke level berikutnya</span></small>
        </div>
        {!sheet&&status}
        <Group title="Profil">
            <Row icon={Contact} tint={blue} title="Nama profil" value={p.nickname} click={()=>present('edit')}/>
            <Row icon={Image} tint={violet} title="Banner" value={p.banner?'16:9':'Belum diatur'} click={()=>present('banner')}/>
            <Row icon={EyeOff} tint={green} title="Profil privat" detail="Sembunyikan statistik dan koleksi" checked={p.privateProfile}
                click={()=>void change({privateProfile:!p.privateProfile,...(!p.privateProfile?{shareLibrary:false}:{})})}/>
            {server&&!p.privateProfile&&(syncEnabled||p.shareLibrary)&&<Row icon={Shield} tint={green} title="Bagikan favorit dan riwayat tersinkron"
                checked={p.shareLibrary} click={()=>void change({shareLibrary:!p.shareLibrary})}/>}
        </Group>
        <Group title="Pemutaran">
            <Row icon={Play} tint={green} title="Putar episode berikutnya otomatis" checked={p.autoNext} click={()=>void change({autoNext:!p.autoNext})}/>
            <Row icon={SlidersHorizontal} tint={gold} title="Kontrol kecerahan dan volume" detail="Tampilkan penggeser di pemutar" checked={p.controls} click={()=>void change({controls:!p.controls})}/>
            {p.controls&&<Row icon={Settings2} tint={gold} title="Kecerahan dan volume" value={p.brightness+'% · '+p.volume+'%'} click={()=>present('mix')}/>}
            <Row icon={FastForward} tint={red} title="Lewati intro otomatis" checked={p.skip} click={()=>void change({skip:!p.skip})}/>
            <Row icon={Timer} tint={red} title="Durasi intro default" value={p.intro+' s'} click={()=>present('intro')}/>
            <Row icon={MonitorPlay} tint={blue} title="Kualitas default" value={p.quality} click={()=>present('quality')}/>
        </Group>
        <Group title="Notifikasi">
            <Row icon={Bell} tint="#ff76be" title="Update anime" checked={p.animeUpdates} click={()=>void change({animeUpdates:!p.animeUpdates})}/>
        </Group>
        <Group title="Penyimpanan">
            <Row icon={Trash2} tint="#c0cad8" title="Cache gambar" detail="Kosongkan ruang penyimpanan" click={()=>present('clear')}/>
            {extra&&<Row icon={Settings2} tint={violet} title="Pengaturan lainnya" click={()=>present('more')}/>}
        </Group>
        <Group title="Tentang">
            <Row icon={Languages} tint={blue} title="Bahasa" value={lang==='id'?'Bahasa Indonesia':'English'} click={()=>present('language')}/>
            <Row icon={Send} tint={blue} title="Join Telegram" click={()=>void androidCall('joinTelegram').catch(()=>window.open('https://t.me/kagenime','_blank','noopener'))}/>
            <Row icon={Mail} tint={green} title="Hubungi admin" detail="kagenimeofficial@gmail.com" click={()=>void androidCall('contactAdmin').catch(()=>window.location.href='mailto:kagenimeofficial@gmail.com')}/>
            {privacy&&<Row icon={Shield} tint={green} title="Privasi iklan" click={()=>void androidCall('adPrivacy').catch(e=>say(explain(e)))}/>}
            <Row icon={Info} tint="#bac5db" title="Versi aplikasi" value="1.0.0"/>
        </Group>
        {sheet&&createPortal(<div className={'kp-overlay '+(sheet==='edit'?'kp-editor':'')} onClick={e=>{if(e.target===e.currentTarget)open(null)}}>
            <section role="dialog" aria-modal="true" aria-label={headers[sheet]} className="kp-sheet" key={sheet}>
                <header><button aria-label="Kembali" onClick={()=>open(null)}>{sheet==='edit'?<ArrowLeft size={22}/>:<X size={21}/>}</button>
                    <h2>{headers[sheet]}</h2></header>
                {sheet==='quality'&&options(['Auto','360p','480p','720p','1080p'],p.quality,quality=>void change({quality},true))}
                {sheet==='language'&&options(['Bahasa Indonesia','English'],lang==='id'?'Bahasa Indonesia':'English',v=>void change({language:v==='English'?'en':'id'},true))}
                {sheet==='edit'&&<>
                    <div className="kp-portrait"><img alt="" style={{borderColor:draft.border}} src={draft.avatar}/>{picker(false)}</div>
                    <div className="kp-inputs">
                        <label>Nama<input value={draft.nickname} maxLength={30} onChange={e=>setDraft({...draft,nickname:e.target.value})}/></label>
                        <label>Username<input value={draft.username} maxLength={24} autoCapitalize="none" autoCorrect="off"
                            onChange={e=>setDraft({...draft,username:e.target.value.toLowerCase()})}/></label>
                        <label>Bio<textarea placeholder="Ceritakan tentang dirimu" value={draft.bio} maxLength={180} rows={3} onChange={e=>setDraft({...draft,bio:e.target.value})}/></label>
                    </div>
                    {(['color','border','background'] as const).map(field=><div className="kg-options" key={field}>
                        <span>{{color:'Warna nama',border:'Bingkai foto',background:'Latar profil'}[field]}</span>
                        <div>{(field==='background'?Object.keys(backgrounds):colors).map(v=><button key={v} aria-label={field+' '+v}
                            aria-pressed={draft[field]===v} style={{background:backgrounds[v]||v}} onClick={()=>setDraft({...draft,[field]:v})}>
                            {draft[field]===v&&<Check size={14} color={field==='background'?'white':'black'}/>}</button>)}</div></div>)}
                    <button className="kg-save" disabled={busy} onClick={save}>Simpan perubahan</button>
                </>}
                {sheet==='banner'&&<>
                    <div className="kg-cover" style={{background:profileCover(p.banner,p.background)}}><img src={p.avatar} alt="" style={{borderColor:p.border}}/><b data-verbatim>{p.nickname}</b></div>
                    <small>16:9 · JPG, PNG, WebP · 8 MB</small>{picker(true)}
                    {p.banner&&<button onClick={()=>void change({banner:''},true)}>Hapus banner</button>}
                </>}
                {(sheet==='intro'||sheet==='mix')&&<>
                    {(sheet==='intro'?['intro'] as const:['brightness','volume'] as const).map(k=><label className="kg-slider" key={k}>
                        <span>{{intro:'Durasi intro default',brightness:'Kecerahan video',volume:'Volume video'}[k]}</span><b>{draft[k]}{k==='intro'?' s':'%'}</b>
                        <input type="range" min={k==='brightness'?15:0} max={k==='intro'?300:100} value={draft[k]} onChange={e=>setDraft({...draft,[k]:Number(e.target.value)})}/>
                    </label>)}
                    {sheet==='intro'&&<small>Jika waktu intro tidak tersedia, lewati dari awal video · 0 untuk menonaktifkan</small>}
                    <button className="kg-save" disabled={busy} onClick={()=>void change({intro:draft.intro,brightness:draft.brightness,volume:draft.volume},true)}>Simpan</button>
                </>}
                {sheet==='clear'&&<>
                    <p>Unduhan, favorit, dan riwayat tetap tersimpan</p>
                    <button className="kg-save" onClick={async()=>{await clearOfflineImageCache();open(null);say('Cache gambar dibersihkan')}}>Hapus cache</button>
                </>}
                {sheet==='more'&&extra&&<>
                    <span>Bahasa judul</span>{options(['English','Romaji'],extra.language==='eng'?'English':'Romaji',v=>extra.setLanguage(v==='English'?'eng':'jpy'))}
                    <Row icon={EyeOff} tint={gold} title="Mode samaran" checked={extra.incognitoMode} click={()=>extra.setIncognitoMode(!extra.incognitoMode)}/>
                    <Row icon={Play} tint={blue} title="Hanya unduhan" checked={extra.downloadedOnly} click={()=>extra.setDownloadedOnly(!extra.downloadedOnly)}/>
                    <Row icon={Bell} tint={red} title="Periksa episode baru" click={()=>{extra.refreshUpdates();open(null)}}/>
                </>}
                {status}
            </section>
        </div>,document.body)}
    </section>
}

import { useEffect, useState } from 'react'
import { useAuth, backgrounds } from '../../context/AuthContext'
import { Camera, Check, ChevronRight, LogOut, Play } from 'lucide-react'

const colors=['#c3b5ff','#80e8d2','#ffcf74','#ff92ba','#94c8ff','#ffffff']
const explain=(e:unknown)=>e instanceof Error?e.message:'Gagal menyimpan perubahan'

async function photo(file:File){
    if(!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>8*1024*1024) throw Error('Pilih JPG, PNG atau WebP maksimal 8 MB')
    const img=await createImageBitmap(file)
    const size=Math.min(img.width,img.height)
    const c=document.createElement('canvas')
    c.width=c.height=128
    c.getContext('2d')!.drawImage(img,(img.width-size)/2,(img.height-size)/2,size,size,0,0,128,128)
    img.close()
    return c.toDataURL('image/jpeg',0.74)
}
export function GoogleButton(){
    const {isLoading,login}=useAuth()
    return <button type="button" className="kg-google" disabled={isLoading} onClick={()=>void login()}>
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden><path fill="#4285f4" d="M22.6 12.3c0-.8-.1-1.6-.2-2.3H12v4.3h6c-.3 1.3-1 2.4-2.2 3.2l3.6 2.8c2-1.9 3.2-4.6 3.2-8"/><path fill="#34a853" d="M12 23c3 0 5.5-1 7.4-2.7l-3.6-2.8c-1 .7-2.3 1.1-3.8 1.1-2.9 0-5.4-2-6.3-4.6L2 16.8C3.8 20.5 7.6 23 12 23"/><path fill="#fbbc05" d="M5.7 14a6.6 6.6 0 0 1 0-4L2 7.2a11 11 0 0 0 0 9.6Z"/><path fill="#ea4335" d="M12 5.4c1.7 0 3.2.6 4.3 1.7l3.2-3.2A10.7 10.7 0 0 0 12 1C7.6 1 3.8 3.5 2 7.2L5.7 10c.9-2.6 3.4-4.6 6.3-4.6"/></svg>
        {isLoading?'Menghubungkan…':'Masuk atau daftar dengan Google'}</button>
}
export default function KageSettings(){
    const {prefs:p,update,server,configure,loggedIn,logout,error,user,isLoading}=useAuth()
    const [nickname,name]=useState(p.nickname)
    const [username,handle]=useState(p.username)
    const [endpoint,setEndpoint]=useState(server)
    const [notice,say]=useState('')
    useEffect(()=>{name(p.nickname);handle(p.username)},[p.nickname,p.username,user.uid])
    async function change(next:Parameters<typeof update>[0]){
        say('')
        try{await update(next);say(loggedIn?'Perubahan tersimpan':'Tersimpan di perangkat ini')}
        catch(e){say(explain(e))}
    }
    function save(){
        if(!nickname.trim()||nickname.trim().length>30)return say('Nama panggilan harus berisi 1–30 karakter')
        if(!/^[a-z0-9_]{3,24}$/.test(username))return say('Gunakan 3–24 huruf kecil, angka atau garis bawah')
        void change({nickname:nickname.trim(),username})
    }
    return <section className="kg-settings">
        <div className="kg-id" style={{background:backgrounds[p.background]}}>
            <label className="kg-avatar" style={{borderColor:p.border}} aria-label="Ubah foto profil">
                <img src={p.avatar} alt="Foto profil"/><span><Camera size={15}/></span>
                <input type="file" hidden accept="image/jpeg,image/webp,image/png" onChange={async e=>{
                    const file=e.target.files?.[0];e.target.value=''
                    if(file)try{await change({avatar:await photo(file)})}catch(err){say(explain(err))}
                }}/>
            </label>
            <div style={{minWidth:0}} data-verbatim>
                <strong style={{color:p.color}}>{nickname||p.nickname}</strong>
                <div>{username?'@'+username:'Profil lokal'}</div>
            </div>
            {loggedIn && <button aria-label="Keluar" disabled={isLoading} onClick={()=>void logout()}><LogOut size={20}/></button>}
        </div>
        {!loggedIn && <GoogleButton/>}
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
        <div className="kg-row"><Play size={16}/>Resolusi default
            <select aria-label="Resolusi default" value={p.quality} onChange={e=>void change({quality:e.target.value})}>
                {['Auto','360p','480p','720p','1080p','1440p','2160p'].map(q=><option key={q}>{q}</option>)}
            </select>
        </div>
        <div className="kg-row">Lewati intro otomatis<button role="switch" aria-checked={p.skip} aria-label="Lewati intro otomatis" onClick={()=>void change({skip:!p.skip})}><i/></button></div>
        {!loggedIn&&<details className="kg-connect" open={!server}><summary>Server Kagenime</summary>
            <p>Gunakan alamat layanan akun dan chat yang kamu percaya</p>
            <div><input type="url" placeholder="https://" aria-label="Alamat server" value={endpoint} onChange={e=>setEndpoint(e.target.value)}/>
            <button aria-label="Simpan server" onClick={()=>{try{configure(endpoint);say('Alamat server tersimpan')}catch{say('Gunakan alamat server HTTPS yang valid')}}}><ChevronRight/></button></div>
        </details>}
    </section>
}

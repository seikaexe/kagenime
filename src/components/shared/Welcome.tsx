import { useEffect, useState, type ReactNode } from 'react'
import { ArrowDown, ChevronRight, Play, UsersRound, BookOpen } from 'lucide-react'
import {translate} from '../../utils/language'
import { useAuth } from '../../context/AuthContext'
import { androidCall, tauriAndroid } from '../../platform/tauri/android'

function GoogleButton({en}:{en:boolean}){
    const {isLoading,login,server}=useAuth()
    return <button type="button" className="kg-google" disabled={isLoading||!server} onClick={()=>void login()}>
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden><path fill="#4285f4" d="M22.6 12.3c0-.8-.1-1.6-.2-2.3H12v4.3h6c-.3 1.3-1 2.4-2.2 3.2l3.6 2.8c2-1.9 3.2-4.6 3.2-8"/><path fill="#34a853" d="M12 23c3 0 5.5-1 7.4-2.7l-3.6-2.8c-1 .7-2.3 1.1-3.8 1.1-2.9 0-5.4-2-6.3-4.6L2 16.8C3.8 20.5 7.6 23 12 23"/><path fill="#fbbc05" d="M5.7 14a6.6 6.6 0 0 1 0-4L2 7.2a11 11 0 0 0 0 9.6Z"/><path fill="#ea4335" d="M12 5.4c1.7 0 3.2.6 4.3 1.7l3.2-3.2A10.7 10.7 0 0 0 12 1C7.6 1 3.8 3.5 2 7.2L5.7 10c.9-2.6 3.4-4.6 6.3-4.6"/></svg>
        {isLoading?(en?'Connecting…':'Menghubungkan…'):(en?'Continue with Google':'Lanjutkan dengan Google')}</button>
}

export function Welcome({children}:{children:ReactNode}){
    const {server,configure,loggedIn,isLoading,error,user}=useAuth()
    const [origin,setOrigin]=useState(server)
    const [invalid,setInvalid]=useState('')
    const [lang,setLang]=useState(()=>localStorage.getItem('kagenime.lang')||(navigator.language.startsWith('id')?'id':'en'))
    useEffect(()=>{
        if(loggedIn||!tauriAndroid())return
        function minimize(){void androidCall('minimize').catch(()=>{})}
        window.addEventListener('yorumi-native-back',minimize)
        return ()=>window.removeEventListener('yorumi-native-back',minimize)
    },[loggedIn])
    if(!tauriAndroid()||loggedIn)return <section key={user.uid} style={{display:'contents'}}>{children}</section>
    const en=lang==='en'
    return <main className="kg-welcome" data-verbatim>
        <div className="kg-welcome-inner">
            <header><img src="/kagenime.webp" alt="" width="38" height="38"/> Kagenime
                <select aria-label="Language" value={lang} onChange={e=>{
                    setLang(e.target.value)
                    localStorage.setItem('kagenime.lang',e.target.value)
                    window.dispatchEvent(new Event('kagenime-language'))
                }}><option value="id">ID</option><option value="en">EN</option></select>
            </header>
            <section className="kg-slide kg-first">
                <div><Play fill="currentColor" size={24}/><small>01 / 03</small></div>
                <h1>{en?'Find your next favorite anime':'Temukan anime favoritmu'}</h1>
                <p>{en?'Choose a show, set your quality and pick up where you stopped':'Pilih tontonan, atur kualitas dan lanjutkan dari menit terakhir'}</p>
            </section>
            <section className="kg-slide kg-second">
                <div><BookOpen size={25}/><small>02 / 03</small></div>
                <h2>{en?'One library for every story':'Satu koleksi untuk semua cerita'}</h2>
                <p>{en?'Save manga, novels and episodes for offline reading and watching':'Simpan manga, novel dan episode untuk dinikmati tanpa internet'}</p>
            </section>
            <button className="kg-scroll" onClick={()=>document.getElementById('kg-sign-in')?.scrollIntoView({behavior:'smooth',block:'end'})}>
                <ArrowDown size={17}/>{en?'Swipe up to continue':'Geser ke atas untuk melanjutkan'}
            </button>
            <section className="kg-slide kg-third">
                <div><UsersRound size={26}/><small>03 / 03</small></div>
                <h2>{en?'Meet other fans':'Temukan teman baru'}</h2>
                <p>{en?'Comment on episodes, join a clan and level up as you watch':'Bahas episode, gabung clan dan naik level sambil menonton'}</p>
            </section>
            <footer id="kg-sign-in">
                <h2>{en?'Welcome to Kagenime':'Selamat datang di Kagenime'}</h2>
                <p>{en?'Sign in with Google to continue':'Masuk dengan Google untuk melanjutkan'}</p>
                {(!import.meta.env.VITE_KAGENIME_API||error)&&<details className="kg-connect" open={!server}>
                    <summary>{en?'Account service':'Layanan akun'}</summary>
                    <p>{en?'Use the trusted Kagenime HTTPS address':'Gunakan alamat HTTPS Kagenime tepercaya'}</p>
                    <div><input aria-label="HTTPS" type="url" placeholder="https://" value={origin} onChange={e=>setOrigin(e.target.value)}/>
                        <button aria-label={en?'Save':'Simpan'} disabled={isLoading} onClick={()=>{
                            try{configure(origin);setInvalid('')}
                            catch{setInvalid(en?'Enter a valid HTTPS address':'Masukkan alamat HTTPS yang valid')}
                        }}><ChevronRight/></button></div>
                </details>}
                {(invalid||error)&&<p role="alert">{invalid||translate(error,lang)}</p>}
                <GoogleButton en={en}/>
            </footer>
        </div>
    </main>
}

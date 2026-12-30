import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronUp, Play, BookOpen, Download, CloudOff, ShieldCheck, Mail, ChevronDown, Globe2, AlertCircle } from 'lucide-react'
import {translate} from '../../utils/language'
import { useAuth } from '../../context/AuthContext'
import { androidCall, tauriAndroid } from '../../platform/tauri/android'

function GoogleButton({en}:{en:boolean}){
    const {isLoading,login}=useAuth()
    return <button type="button" className="kg-google" disabled={isLoading} onClick={()=>void login()}>
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden><path fill="#4285f4" d="M22.6 12.3c0-.8-.1-1.6-.2-2.3H12v4.3h6c-.3 1.3-1 2.4-2.2 3.2l3.6 2.8c2-1.9 3.2-4.6 3.2-8"/><path fill="#34a853" d="M12 23c3 0 5.5-1 7.4-2.7l-3.6-2.8c-1 .7-2.3 1.1-3.8 1.1-2.9 0-5.4-2-6.3-4.6L2 16.8C3.8 20.5 7.6 23 12 23"/><path fill="#fbbc05" d="M5.7 14a6.6 6.6 0 0 1 0-4L2 7.2a11 11 0 0 0 0 9.6Z"/><path fill="#ea4335" d="M12 5.4c1.7 0 3.2.6 4.3 1.7l3.2-3.2A10.7 10.7 0 0 0 12 1C7.6 1 3.8 3.5 2 7.2L5.7 10c.9-2.6 3.4-4.6 6.3-4.6"/></svg>
        {isLoading?(en?'Connecting…':'Menghubungkan…'):(en?'Continue with Google':'Lanjutkan dengan Google')}</button>
}

function Mark(){
    return <div className="kg-mark" aria-hidden="true">
        <i/><img src="/kagenime.webp" alt="" width="106" height="106"/>
    </div>
}

export function Welcome({children}:{children:ReactNode}){
    const {loggedIn,user}=useAuth()
    const android=tauriAndroid()
    return <>
        {android&&<LaunchSplash/>}
        {!android||loggedIn?<section key={user.uid} style={{display:'contents'}}>{children}</section>:<Introduction/>}
    </>
}

function LaunchSplash(){
    const [done,finish]=useState(false)
    useEffect(()=>{
        const timeout=window.setTimeout(()=>finish(true),1850)
        return ()=>clearTimeout(timeout)
    },[])
    return done?null:<div className="kg-launch-splash" aria-hidden onAnimationEnd={e=>{if(e.target===e.currentTarget)finish(true)}}>
        <div><svg viewBox="0 0 1080 1080" aria-label="Kagenime" role="img">
            <path pathLength="1" d="M283 190H454L457 488 657 190H850L635 500 864 881H670L519 625 454 728 450 881H283Z"/>
        </svg></div>
    </div>
}

// Logging out remounts the introduction at the first slide in the current language.
function Introduction(){
    const {error}=useAuth()
    const container=useRef<HTMLElement>(null)
    const [step,setStep]=useState(0)
    const [lang,setLang]=useState(()=>localStorage.getItem('kagenime.lang')||(navigator.language.startsWith('id')?'id':'en'))
    const en=lang==='en'
    const go=(index:number)=>{
        const el=container.current?.querySelectorAll<HTMLElement>('.kg-slide')[index]
        if(el)el.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
    }
    useEffect(()=>{
        const track=container.current
        if(!track)return
        const slides=Array.from(track.querySelectorAll<HTMLElement>('.kg-slide'))
        function current(){
            if(!track)return 0
            const middle=track.scrollTop+track.clientHeight/2
            return Math.max(0,slides.findIndex(el=>el.offsetTop+el.offsetHeight>middle))
        }
        function move(){setStep(current())}
        function back(){
            const at=current()
            if(at)go(at-1)
            else void androidCall('minimize').catch(()=>{})
        }
        track.addEventListener('scroll',move,{passive:true})
        window.addEventListener('kagenime-native-back',back)
        return ()=>{
            track.removeEventListener('scroll',move)
            window.removeEventListener('kagenime-native-back',back)
        }
    },[])
    const labels=en?['Welcome','About the app','Sign in']:['Sambutan','Tentang aplikasi','Masuk']
    const next=(to:number)=><button className="kg-scroll" onClick={()=>go(to)}>
        <ChevronUp size={20}/>{en?'Swipe up':'Geser ke atas'}
    </button>
    const info=[
        {Icon:ShieldCheck,title:en?'Independent app':'Aplikasi independen',body:en?'Kagenime is a community project and is not affiliated with studios or publishers':'Kagenime dikembangkan oleh komunitas tanpa afiliasi dengan studio atau penerbit'},
        {Icon:CloudOff,title:en?'Where titles come from':'Sumber tayangan',body:en?'Titles come from third-party sources and may change at any time':'Tayangan dan bacaan berasal dari pihak ketiga dan bisa berubah sewaktu-waktu'},
        {Icon:Mail,title:en?'Report a problem':'Laporkan masalah',body:en?'For content or copyright concerns, contact':'Untuk kendala konten atau hak cipta, hubungi'}
    ]
    return <main className="kg-welcome" ref={container} data-verbatim lang={lang}>
        <button className="kg-lang" aria-label={en?'Switch to Indonesian':'Ganti ke bahasa Inggris'} onClick={()=>{
            const value=en?'id':'en'
            setLang(value)
            localStorage.setItem('kagenime.lang',value)
            window.dispatchEvent(new Event('kagenime-language'))
        }}><Globe2 size={15}/>{en?'EN':'ID'}</button>
        {step>0&&<button className="kg-welcome-back" aria-label={en?'Previous slide':'Slide sebelumnya'} onClick={()=>go(step-1)}><ChevronDown size={19}/></button>}
        <nav className="kg-steps" aria-label={en?'Introduction':'Pengenalan'}>
            {labels.map((title,i)=><button key={i} aria-label={title} aria-current={step===i?'step':undefined} onClick={()=>go(i)}><i/></button>)}
        </nav>
        <section className="kg-slide kg-first" aria-label={labels[0]}>
            <div className="kg-hero">
                <Mark/>
                <p>{en?'Welcome to':'Selamat datang di'}</p>
                <h1>Kage<span>nime</span></h1>
                <p>{en?'Watch anime, read manga and discover new novels':'Nonton anime, baca manga, dan temukan novel favoritmu'}</p>
                <div className="kg-genres">
                    <span><Play size={13} fill="currentColor"/>Anime</span>
                    <span><BookOpen size={14}/>Manga</span>
                    <span><Download size={15}/>{en?'Downloads':'Unduhan'}</span>
                </div>
            </div>
            {next(1)}
        </section>
        <section className="kg-slide kg-second" aria-label={labels[1]}>
            <div className="kg-explainer">
                <div className="kg-kicker">{en?'About Kagenime':'Tentang Kagenime'}</div>
                <h2>{en?'Before you start':'Sebelum mulai'}</h2>
                <div className="kg-notices">
                    {info.map(({Icon,title,body},index)=><article key={index}>
                        <div><Icon size={19}/></div>
                        <div><h3>{title}</h3><p>{body}{index===2&&<> <button className="kg-contact" onClick={()=>void androidCall('contactAdmin').catch(()=>location.href='mailto:kagenimeofficial@gmail.com')}>kagenimeofficial@gmail.com</button></>}</p></div>
                    </article>)}
                </div>
            </div>
            {next(2)}
        </section>
        <section className="kg-slide kg-third" id="kg-sign-in" aria-label={labels[2]}>
            <div className="kg-hero">
                <Mark/>
                <h2>{en?'Ready to watch?':'Siap mulai nonton?'}</h2>
                <p>{en?'Choose a Google account to save your profile and preferences':'Pilih akun Google untuk menyimpan profil dan pengaturanmu'}</p>
            </div>
            <footer>
                {error&&<div role="alert"><AlertCircle size={17}/><span>{translate(error,lang)}</span></div>}
                <GoogleButton en={en}/>
                <small>{en?'New to Kagenime? Your profile is created automatically when you sign in':'Baru di Kagenime? Profil otomatis dibuat saat kamu masuk pertama kali'}</small>
            </footer>
        </section>
    </main>
}

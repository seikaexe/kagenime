import { useEffect, useRef, useState, type ReactNode } from 'react'
import { androidCall } from '../../../platform/tauri/android'
import { useAuth } from '../../../context/AuthContext'
import { language } from '../../../utils/language'
import KageLoader from '../../../components/shared/KageLoader'

// Mount playback only after consent, dismissal or an unavailable placement.
// Episode identity excludes mirrors, audio tracks and video quality changes.
export default function EpisodeGate({children}:{children:ReactNode}){
    const {user}=useAuth()
    const next='kagenime.adpass.'+user.uid
    const [phase,set]=useState<'check'|'offer'|'waiting'|'play'>('check')
    const active=useRef(false)
    const en=language()==='en'
    useEffect(()=>{
        let alive=true
        const timer=window.setTimeout(()=>{if(alive)set('play');alive=false},1800)
        void androidCall<{enabled:boolean}>('adInfo').then(({enabled})=>{
            if(!alive)return
            window.clearTimeout(timer)
            if(enabled&&localStorage.getItem(next)==='skip'){
                localStorage.removeItem(next)
                set('play')
            }else set(enabled?'offer':'play')
        }).catch(()=>{window.clearTimeout(timer);if(alive)set('play')})
        return ()=>{
            alive=false
            window.clearTimeout(timer)
            if(active.current){active.current=false;void androidCall('adCancel').catch(()=>{})}
        }
    },[next])
    async function show(){
        if(active.current)return
        active.current=true
        set('waiting')
        try{
            const result=await androidCall<{rewarded?:boolean}>('adShow')
            if(result.rewarded)localStorage.setItem(next,'skip')
        }catch{ /* Playback is always available when an ad fails */ }
        finally{if(active.current){active.current=false;set('play')}}
    }
    if(phase==='play')return <>{children}</>
    return <div className="kt-before" data-verbatim>
        {phase==='offer'?<>
            <strong>{en?'Before the episode':'Sebelum episode dimulai'}</strong>
            <p>{en?'Finish the ad break of up to two videos to skip this offer next episode':'Selesaikan sesi iklan hingga dua video agar episode berikutnya langsung diputar'}</p>
            <div><button onClick={()=>set('play')}>{en?'Skip & play':'Lewati dan putar'}</button>
                <button onClick={()=>void show()}>{en?'Watch ad':'Tonton iklan'}</button></div>
        </>:<KageLoader label={phase==='waiting'?(en?'Loading ad':'Memuat iklan'):(en?'Preparing video':'Menyiapkan video')}/>}
    </div>
}

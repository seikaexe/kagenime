import {shareStanding} from '../services/experience'
import {bindSync} from '../services/cloudSyncService'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { androidCall, tauriAndroid } from '../platform/tauri/android'
import { DEFAULT_BANNER_URL, resolveStaticAssetUrl } from '../config/cloudinaryAssets'

export type Preferences = {
    links?:Record<string,string>
    bio: string
    controls: boolean
    nickname: string
    username: string
    avatar: string
    border: string
    background: string
    color: string
    quality: string
    skip: boolean
    autoNext:boolean
    intro:number
    brightness:number
    volume:number
    animeUpdates:boolean
    banner:string
    language:''|'id'|'en'
    privateProfile:boolean
    shareLibrary:boolean
}
type Identity = { admin?:boolean, uid: string, created: string, profile: Preferences }
type Current = { account?: Identity }
const defaults: Preferences = {
    bio:'', controls:true, nickname:'Pengguna Kagenime', username:'', avatar:'/cid.webp', border:'#8066ff',
    background:'aurora', color:'#c3b5ff', quality:'Auto', skip:true,
    autoNext:true,intro:0,brightness:100,volume:100,animeUpdates:true,
    banner:'',language:'',privateProfile:true,shareLibrary:false,
}
const guestKey = 'kagenime.preferences.guest'
const oldUid = 'local-desktop-user'
const skipKey = 'yorumi:auto-skip-enabled'
function guest() {
    try {
        const old = JSON.parse(localStorage.getItem('yorumi_local_user') || '{}')
        const avatar = localStorage.getItem('avatar_' + oldUid)
        return { ...defaults, nickname:old.displayName?.replace(/^Yorumi User$/, defaults.nickname) || defaults.nickname,
            avatar:resolveStaticAssetUrl(avatar) || avatar || defaults.avatar, skip:localStorage.getItem(skipKey)!=='false',
            autoNext:localStorage.getItem('yorumi:auto-next-enabled')!=='false', ...JSON.parse(localStorage.getItem(guestKey) || '{}') } as Preferences
    } catch { return defaults }
}
export const backgrounds:Record<string,string> = {
    aurora:'radial-gradient(ellipse at 96% 0%,#6244bf 0%,transparent 65%),linear-gradient(125deg,#151122,#292044)',
    dusk:'linear-gradient(128deg,#181326,#662650 72%,#f39a79)',
    marine:'linear-gradient(115deg,#091827,#184267 70%,#237e86)',
    ink:'linear-gradient(120deg,#151518,#2a2c34)',
}
const message = (e:unknown) => e instanceof Error ? e.message : 'Koneksi terputus'
function useAccount() {
    const server=String(import.meta.env.VITE_KAGENIME_API||'').trim().replace(/\/$/,'')
    const [identity,setIdentity] = useState<Identity|null>(null)
    const [prefs,setPrefs] = useState<Preferences>(guest)
    const [error,setError] = useState('')
    const [isLoading,setLoading] = useState(()=>tauriAndroid())
    const [assetTick,refreshAssets] = useState(0)
    const generation = useRef(0)
    const current = useRef(prefs)
    const uid = identity?.uid || oldUid
    function apply(p:Preferences) {
        if(!['Auto','360p','480p','720p','1080p'].includes(p.quality))p={...p,quality:'1080p'}
        current.current=p
        setPrefs(p)
        localStorage.setItem(skipKey,String(p.skip))
        localStorage.setItem('yorumi:auto-next-enabled',String(p.autoNext))
        if(p.language) localStorage.setItem('kagenime.lang',p.language)
        window.dispatchEvent(new Event('kagenime-language'))
    }
    function activateIdentity(value: Identity|null) {
        generation.current++
        setIdentity(value)
        apply(value ? {...defaults,...value.profile} : guest())
    }
    useEffect(()=>{
        if(identity&&!server){
            try{shareStanding({...prefs,uid,admin:!!identity.admin},prefs.privateProfile!==false)}
            catch{setError('Penyimpanan perangkat penuh')}
        }
    },[uid,prefs,identity,server])
    const request = useCallback(async <T,>(method:string,data:Record<string,unknown>={}) => {
        if (!tauriAndroid()) throw Error('Masuk melalui aplikasi Android Kagenime')
        try { return await androidCall<T>(method,{...data,server}) }
        catch(e) {
            if (message(e).startsWith('Sesi berakhir')) activateIdentity(null)
            throw e
        }
    },[server])
    useEffect(()=>{
        if(!tauriAndroid()) return
        let alive=true
        setLoading(true)
        request<Current>('accountState').then(data=>{
            if(alive && data.account) activateIdentity(data.account)
        }).catch(e=>{if(alive)setError(message(e))}).finally(()=>{if(alive)setLoading(false)})
        return ()=>{alive=false}
    },[request,server])
    const syncKey='kagenime.sync.'+server+'/'+uid
    const [syncId,setSyncId]=useState('')
    const syncEnabled=!!server && !!identity && syncId===syncKey
    function enableSync(value:boolean) {
        if(value)localStorage.setItem(syncKey,'yes')
        else localStorage.removeItem(syncKey)
        setSyncId(value ? syncKey : '')
    }
    useEffect(()=>{setSyncId(localStorage.getItem(syncKey)==='yes' ? syncKey : '')},[syncKey])
    useEffect(()=>{
        bindSync(syncEnabled ? {user:{id:server+'/'+uid}, request} : null)
        return ()=>bindSync(null)
    },[syncEnabled,server,uid,request])
    async function login() {
        setLoading(true); setError('')
        try {
            const {account}=await request<Current>('accountLogin')
            if(!account)throw Error('Akun belum tersedia')
            activateIdentity(account)
        } catch(e){setError(message(e))} finally {setLoading(false)}
    }
    async function logout() {
        setLoading(true); setError('')
        try {
            const info=await request<{revoked:boolean}>('accountLogout')
            if(!info.revoked)setError('Sesi lokal dihapus, server tidak dapat dijangkau')
            activateIdentity(null)
        } catch(e){setError(message(e))} finally {setLoading(false)}
    }
    const social=useCallback(<T,>(data:Record<string,unknown>)=>request<T>('social',{data}),[request])
    const pending = useRef(Promise.resolve())
    function update(changes:Partial<Preferences>) {
        const before = current.current
        const profile={...before,...changes}
        const rev=generation.current
        setError('')
        if(!identity){
            localStorage.setItem(guestKey,JSON.stringify(profile))
            apply(profile)
            return Promise.resolve()
        }
        apply(profile)
        const task = pending.current.then(async()=>{
            if(generation.current!==rev) return
            try{
                const reply=await request<{account:Identity}>('accountProfile',{profile})
                if(generation.current===rev && current.current===profile)apply({...defaults,...reply.account.profile})
            }catch(e){
                if(generation.current===rev && current.current===profile) {apply(before);setError(message(e))}
                throw e
            }
        })
        pending.current=task.catch(()=>{})
        return task
    }
    const asset = (key:string,fallback:string|null) => {
        void assetTick
        return resolveStaticAssetUrl(localStorage.getItem(key+'_'+uid)) || fallback
    }
    const writeAsset = async (key:string,path:string)=>{
        localStorage.setItem(key+'_'+uid,path)
        refreshAssets(v=>v+1)
    }
    return {social,admin:identity?.admin===true,user:{uid,displayName:prefs.nickname,email:null as string|null,photoURL:prefs.avatar,metadata:{creationTime:identity?.created}},
        avatar:prefs.avatar,banner:prefs.banner||asset('banner',DEFAULT_BANNER_URL),profileCardBackground:asset('profile_card_bg',null),
        prefs,update,server,syncEnabled,enableSync,loggedIn:!!identity,login,logout,isLoading,error,request,
        updateName:(name:string)=>update({nickname:name}),updateAvatar:(avatar:string)=>update({avatar:resolveStaticAssetUrl(avatar)||avatar}),
        updateBanner:(path:string)=>writeAsset('banner',path),updateProfileCardBackground:(path:string)=>writeAsset('profile_card_bg',path)}
}
const AuthContext=createContext<ReturnType<typeof useAccount>|null>(null)
export function AuthProvider({children}:{children:ReactNode}) {
    const value=useAccount()
    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
export function useAuth(){
    const ctx=useContext(AuthContext)
    if(!ctx)throw Error('Penyedia akun tidak tersedia')
    return ctx
}

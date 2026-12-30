import {useId} from 'react'
import {levelOf,rankOf,ranks} from '../../utils/watchExperience'

export const vipBlue='#008cff'
export function Portrait({src,border,size=54}:{src:string,border:string,size?:number}){
    const id=useId().replace(/[^a-z0-9]/gi,'')
    const vip=border===vipBlue
    return <span className={'ka-face'+(vip?' ka-vip':'')} style={{width:size,height:size}}>
        <img src={src} alt="" style={{borderColor:border}} referrerPolicy="no-referrer"/>
        {vip&&<svg viewBox="0 0 128 128" aria-label="VIP" role="img">
            <defs>
                <linearGradient id={id} x2=".35" y2="1">
                    <stop stopColor="#f2ffff"/><stop offset=".18" stopColor="#45eaff"/>
                    <stop offset=".44" stopColor="#176aff"/><stop offset=".65" stopColor="#062ba8"/>
                    <stop offset=".86" stopColor="#13adff"/><stop offset="1" stopColor="#c4f7ff"/>
                </linearGradient>
                <g id={id+'wing'} stroke="#c6fbff" strokeWidth="1">
                    <path d="M27 96Q5 87 2 55L19 67 15 48 26 65Z"/>
                    <path d="M32 103Q14 99 5 77L26 86Z"/>
                    <path d="M7 65L24 82 18 70Z" fill="#fff"/>
                </g>
            </defs>
            <g fill={'url(#'+id+')'}>
                <use href={'#'+id+'wing'}/><use href={'#'+id+'wing'} transform="translate(128 0) scale(-1 1)"/>
                <circle cx="64" cy="64" r="46" fill="none" stroke={'url(#'+id+')'} strokeWidth="6"/>
                <circle cx="64" cy="64" r="43" fill="none" stroke="#a6f7ff" strokeWidth="1.3"/>
                <path stroke="#b1f7ff" strokeWidth="1.3" d="M40 11L54 16 64 2 74 16 88 11 81 26Q64 20 47 26Z"/>
                <path d="M64 7L70 15 64 22 58 15Z" fill="white"/>
                <path stroke="#c2ffff" strokeWidth="1.5" d="M25 95L47 100 64 96 81 100 103 95 87 113 64 124 41 113Z"/>
                <path d="M38 101L64 104 90 101 81 114 64 120 47 114Z" fill="#062b91"/>
            </g>
            <text x="65" y="115" fill="white" fontSize="15" fontWeight="1000" textAnchor="middle" letterSpacing="2">VIP</text>
            <path className="ka-glint" fill="white" d="M98 16L101 29 114 32 101 35 98 48 95 35 82 32 95 29Z"/>
        </svg>}
    </span>
}

export function Crest({tier,size=24}:{tier:typeof ranks[number],size?:number}){
    const index=ranks.indexOf(tier)
    const material=['M15 12L17 21 16 26M21 10L20 15 23 21 21 27','M13 17L20 12 26 18 21 25 14 23Z','M13 15L20 20 27 15M15 21L20 25 25 21']
    return <svg width={size} height={size} viewBox="0 0 40 40" role="img" aria-label={tier.name} style={{color:tier.tint,flex:'none'}}>
        {index>=3&&<path fill="currentColor" d="M13 16L1 9 4 21 8 23 4 23 14 31ZM27 16L39 9 36 21 32 23 36 23 26 31Z"/>}
        <path d="M20 4L34 10 31 26 20 36 9 26 6 10Z" fill="currentColor" stroke="#fff" strokeOpacity=".55"/>
        <path d="M20 8L30 12 28 24 20 32 12 24 10 12Z" fill="#130d23" opacity=".68"/>
        {index<3?<path d={material[index]} stroke="currentColor" strokeWidth="2.8" fill="none" strokeLinecap="round"/>:
            <path d={index<6?'M20 11L28 18 20 28 12 18Z':'M20 9L23 15 30 16 25 21 26 28 20 24 14 28 15 21 10 16 17 15Z'} fill="currentColor"/>}
        {index>=4&&<path d="M20 11L20 20 13 17Z" fill="white" opacity=".8"/>}
        {index>=7&&<path d="M11 9L9 1 16 6 20 0 24 6 31 1 29 9Z" fill={index===8?'#ffe282':'currentColor'}/>}
        <path d="M6 10L20 4 34 10 20 7Z" fill="white" opacity=".6"/>
    </svg>
}
export function Level({xp}:{xp:number}){
    const tier=rankOf(xp)
    return <span className="ka-level" style={{color:tier.tint}}><Crest tier={tier} size={20}/>Lv {levelOf(xp)}</span>
}

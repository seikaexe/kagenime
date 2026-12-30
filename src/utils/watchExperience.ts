export const periods = ['daily','weekly','monthly'] as const
export type Period = typeof periods[number]
export type Viewer = {
    uid:string, nickname:string, username:string, color:string, avatar:string, border:string, admin?:boolean
}
export type Standing = Viewer & {xp:number, points:number}
export type Score = {xp:number, minutes:number}
export const step = 100
export const levelOf = (xp:number) => 1 + Math.floor(xp/step)
export const scoreOf = (ms:number):Score => ({xp:Math.floor(ms/6000),minutes:Math.floor(ms/60000)})
export const ranks = [
    {name:'Kayu',level:1,tint:'#d68d56'},
    {name:'Batu',level:3,tint:'#9fadbb'},
    {name:'Perunggu',level:6,tint:'#f58046'},
    {name:'Perak',level:10,tint:'#bcdbf6'},
    {name:'Emas',level:16,tint:'#ffca48'},
    {name:'Platinum',level:25,tint:'#4fe7bb'},
    {name:'Berlian',level:40,tint:'#54baff'},
    {name:'Master',level:60,tint:'#ab82ff'},
    {name:'Legenda',level:100,tint:'#ff608c'}
]
export const rankOf=(xp:number)=>ranks.reduce((best,tier)=>levelOf(xp)>=tier.level?tier:best,ranks[0])

// Date keys use WIB for all clients. Monday is the first day of the week.
const dayMs=86400000
export function range(period:Period,time=Date.now()){
    const day=new Date(time+7*3600000)
    day.setUTCHours(0,0,0,0)
    if(period==='weekly')day.setUTCDate(day.getUTCDate()-(day.getUTCDay()+6)%7)
    if(period==='monthly')day.setUTCDate(1)
    const start=day.toISOString().slice(0,10)
    if(period==='monthly')day.setUTCMonth(day.getUTCMonth()+1)
    else day.setUTCDate(day.getUTCDate()+(period==='daily'?1:7))
    return {start,end:new Date(day.getTime()-dayMs).toISOString().slice(0,10)}
}

export type Journal={total:number,days:Record<string,number>}
export function credit(j:Journal,time:number,ms:number):Journal {
    if(!Number.isFinite(ms)||ms<=0)return j
    const days={...j.days}
    const current=range('daily',time).start
    const sinceMidnight=(time+7*3600000)%dayMs
    const today=Math.min(ms,sinceMidnight)
    days[current]=(days[current]||0)+today
    if(today<ms){
        const prev=range('daily',time-dayMs).start
        days[prev]=(days[prev]||0)+ms-today
    }
    const cutoff=range('daily',time-40*dayMs).start
    for(const key in days)if(key<cutoff)delete days[key]
    return {days,total:j.total+ms}
}
export function pointsFor(j:Journal,start:string,end:string){
    const ms=Object.entries(j.days).reduce((s,[key,v])=>s+(key>=start&&key<=end?v:0),0)
    return scoreOf(ms).xp
}
export type Sample={at:number,position:number,rate:number}
export function elapsed(last:Sample|undefined,current:Sample){
    if(!last||last.rate<=0||current.rate!==last.rate)return 0
    const wall=current.at-last.at
    const media=(current.position-last.position)*1000/last.rate
    // No credit for seeks, stalls or a suspended timer. Faster playback never multiplies EXP.
    if(!(wall>0&&wall<=5000&&media>0&&media<=wall+500))return 0
    return Math.round(Math.min(wall,media))
}

import {credit,pointsFor,range,scoreOf,type Journal,type Period,type Viewer,type Score} from '../utils/watchExperience'

const prefix='kagenime.xp.v1.'
const shared='kagenime.board.v1.'
const updates='kagenime-experience'
function read<T>(key:string,fallback:T):T{
    try{return JSON.parse(localStorage.getItem(key)||'null')??fallback}catch{return fallback}
}
function journal(uid:string):Journal{return read(prefix+uid,{total:0,days:{}})}
export function deviceScore(uid:string){return scoreOf(journal(uid).total)}
export function notifyScore(uid:string,score:Score){
    window.dispatchEvent(new CustomEvent(updates,{detail:{uid,score}}))
}
export function listenScore(uid:string,receive:(score:Score)=>void){
    const update=(event:Event)=>{
        const {detail}=event as CustomEvent<{uid:string,score:Score}>
        if(detail.uid===uid)receive(detail.score)
    }
    window.addEventListener(updates,update)
    return ()=>window.removeEventListener(updates,update)
}
export function addTime(uid:string,ms:number){
    const next=credit(journal(uid),Date.now(),ms)
    localStorage.setItem(prefix+uid,JSON.stringify(next))
    notifyScore(uid,scoreOf(next.total))
}
// Only accounts explicitly marked public can appear to other users on this installation.
export function shareStanding(viewer:Viewer,hidden:boolean){
    const {uid,nickname,username,avatar,color,border,admin}=viewer
    localStorage.removeItem(shared+uid)
    if(!hidden)localStorage.setItem(shared+uid,JSON.stringify({uid,nickname,username,avatar,color,border,admin}))
}
export function deviceBoard(self:Viewer,period:Period){
    const {start,end}=range(period)
    const people=[self]
    for(let i=0;i<localStorage.length;i++){
        const key=localStorage.key(i)
        if(key?.startsWith(shared)&&key!==shared+self.uid){
            const viewer=read<Viewer|null>(key,null)
            if(viewer)people.push(viewer)
        }
    }
    const rows=people.map(viewer=>{
        const j=journal(viewer.uid)
        return {...viewer,xp:scoreOf(j.total).xp,points:pointsFor(j,start,end)}
    }).filter(item=>item.points>0).sort((a,b)=>b.points-a.points||a.uid.localeCompare(b.uid))
    return {rows,start,end,more:false}
}

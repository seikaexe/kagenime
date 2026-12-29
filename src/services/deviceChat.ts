export type Person={uid:string,nickname:string,username:string,avatar:string,color:string,border:string,admin:boolean}
type Peer=Person&{device:string}
type Signal={from:string,description:RTCSessionDescriptionInit}
export type Packet={body:string,watch?:{label:string,route:string}}
export type ChatRow=Person&Packet&{id:string,created:number}
type Link={pc:RTCPeerConnection,channel?:RTCDataChannel,person:Peer,last:number,started:number}
type Discovery={people:Peer[],signals:Signal[]}
const deviceId=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')

// Only this device holds a transcript. Separate users and service origins never share a key.
export async function archive(key:string,append?:ChatRow,clear=false):Promise<ChatRow[]>{
    const db=await new Promise<IDBDatabase>((resolve,reject)=>{
        const open=indexedDB.open('kagenime.device.chat',1)
        open.onupgradeneeded=()=>open.result.createObjectStore('rooms')
        open.onsuccess=()=>resolve(open.result)
        open.onerror=()=>reject(open.error)
    })
    try{
        return await new Promise<ChatRow[]>((resolve,reject)=>{
            const tx=db.transaction('rooms','readwrite')
            const rooms=tx.objectStore('rooms')
            const req=rooms.get(key)
            let rows:ChatRow[]=[]
            req.onsuccess=()=>{
                rows=clear?[]:(req.result||[])
                if(append)rows=[...rows,append].slice(-300)
                if(clear)rooms.delete(key)
                else if(append)rooms.put(rows,key)
            }
            tx.oncomplete=()=>resolve(rows)
            tx.onabort=()=>reject(tx.error)
        })
    }finally{db.close()}
}
export function connectChat(
    find:(data:Record<string,unknown>)=>Promise<Discovery>,
    receive:(row:ChatRow)=>void,
    state:(count:number,ready:boolean)=>void
){
    const device=deviceId()
    const links=new Map<string,Link>()
    let active=true,timer=0,ready=false
    const report=()=>{if(active)state([...links.values()].filter(p=>p.channel?.readyState==='open').length,ready)}
    function drop(p:Link){
        if(links.get(p.person.device)!==p)return
        links.delete(p.person.device)
        p.pc.close()
        report()
    }
    function bind(p:Link,channel:RTCDataChannel){
        if(p.channel||channel.label!=='kagenime'){channel.close();return}
        p.channel=channel
        channel.onopen=report
        channel.onclose=()=>drop(p)
        channel.onmessage=event=>{
            if(!active||links.get(p.person.device)!==p||typeof event.data!=='string'||event.data.length>4096||Date.now()-p.last<400)return
            try{
                const data=JSON.parse(event.data)
                if(typeof data.body!=='string'||!data.body.trim()||data.body.length>500)return
                const w=data.watch
                const watch=typeof w?.route==='string'&&/^\/anime\/[^\\\s]{1,505}$/u.test(w.route)&&
                    typeof w.label==='string'&&w.label.length<=240 ? {label:w.label,route:w.route} : undefined
                p.last=Date.now()
                // Peer identity comes exclusively from the authenticated discovery response.
                receive({...p.person,body:data.body,watch,id:deviceId(),created:p.last})
            }catch{ /* Discard malformed peer payloads */ }
        }
    }
    async function negotiate(peer:Peer,description?:RTCSessionDescriptionInit){
        if(!active)return
        const id=peer.device
        let p=links.get(id)
        if(description?.type==='answer'){
            if(device<id&&p?.pc.signalingState==='have-local-offer')await p.pc.setRemoteDescription(description)
            return
        }
        if(description && (description.type!=='offer'||device<id))return
        if(p){
            if(!description||p.channel?.readyState==='open')return
            drop(p)
        }
        const pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]})
        const current:Link={pc,person:peer,last:0,started:Date.now()}
        links.set(id,current)
        pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed'||pc.connectionState==='closed')drop(current)}
        try{
            if(description){
                pc.ondatachannel=e=>bind(current,e.channel)
                await pc.setRemoteDescription(description)
            }else bind(current,pc.createDataChannel('kagenime'))
            await pc.setLocalDescription(description?await pc.createAnswer():await pc.createOffer())
            if(pc.iceGatheringState!=='complete')await new Promise<void>(resolve=>{
                const timeout=window.setTimeout(resolve,3200)
                pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete'){clearTimeout(timeout);resolve()}}
            })
            if(active&&links.get(id)===current)
                await find({action:'discover',device,to:id,description:pc.localDescription?.toJSON()})
        }catch{drop(current)}
    }
    async function poll(){
        if(!active)return
        try{
            const {people,signals}=await find({action:'discover',device})
            if(!active)return
            ready=true
            for(const p of links.values()){
                const next=people.find(x=>x.device===p.person.device)
                if(!next||(p.channel?.readyState!=='open'&&Date.now()-p.started>22000))drop(p)
                else p.person=next
            }
            for(const item of signals){
                const peer=people.find(x=>x.device===item.from)
                if(peer)void negotiate(peer,item.description).catch(()=>{})
            }
            for(const peer of people)if(peer.device>device&&!links.has(peer.device))void negotiate(peer).catch(()=>{})
        }catch{ready=false}
        report()
        if(active)timer=window.setTimeout(poll,ready?2200:5000)
    }
    void poll()
    return {
        send(data:Packet){
            let count=0
            for(const p of links.values()){
                if(p.channel?.readyState!=='open'||p.channel.bufferedAmount>65536)continue
                try{p.channel.send(JSON.stringify(data));count++}catch{drop(p)}
            }
            return count
        },
        close(){
            active=false
            clearTimeout(timer)
            for(const p of links.values())drop(p)
            void find({action:'discover',device,leave:true}).catch(()=>{})
        }
    }
}

import {useEffect,useState} from 'react'
import {ChevronDown,Crown,LockKeyhole,Trophy} from 'lucide-react'
import {useAuth} from '../../context/AuthContext'
import {deviceBoard} from '../../services/experience'
import {useExperience} from '../../hooks/useExperience'
import {type Period,periods,type Standing,ranks,rankOf} from '../../utils/watchExperience'
import {Crest,Level,Portrait} from './RankArt'

type Board={rows:Standing[],start:string,end:string,more:boolean}
const labels={daily:'Harian',weekly:'Mingguan',monthly:'Bulanan'}
export function Leaderboard({open}:{open:(id:string)=>void}){
    const {prefs,user:{uid},social,server,admin}=useAuth()
    const [period,choose]=useState<Period>('daily')
    const [tick,refresh]=useState(0)
    const [board,setBoard]=useState<Board>()
    const [failed,fail]=useState(false)
    const [busy,loading]=useState(false)
    const {xp}=useExperience()
    useEffect(()=>{
        let live=true
        const fetchBoard=async()=>{
            try{
                const next=server?await social<Board>({action:'ranking',period}):
                    deviceBoard({...prefs,uid,admin},period)
                if(live){setBoard(next);fail(false)}
            }catch{if(live)fail(true)}
        }
        void fetchBoard()
        const timer=setInterval(()=>{if(!document.hidden)void fetchBoard()},60000)
        return ()=>{live=false;clearInterval(timer)}
    },[server,period,social,prefs,uid,admin,tick,xp])
    async function more(){
        if(!board||busy)return
        loading(true)
        try{
            const next=await social<Board>({action:'ranking',period,offset:board.rows.length})
            setBoard(old=>old!==board?old:next.start!==old.start?undefined:
                {...next,rows:[...old.rows,...next.rows.filter(x=>!old.rows.some(y=>y.uid===x.uid))]})
            if(next.start!==board.start)refresh(i=>i+1)
        }catch{fail(true)}finally{loading(false)}
    }
    function card(row:Standing,position:number){
        const podium=position<=3
        const self=row.uid===uid
        return <button key={row.uid} disabled={!server&&!self} className={'kl-entry '+(podium?'kl-place kl-top'+position:'kl-line')+(self?' kl-me':'')}
            onClick={()=>open(row.uid)}>
            <span className="kl-number">#{position}</span>
            {position===1&&<Crown className="kl-crown" fill="#ffc755" size={22}/>}
            <Portrait src={row.avatar} border={row.border} size={podium?50:40}/>
            <span className="kl-person">
                <strong style={{color:row.color}} data-verbatim><span>{row.nickname}</span>{row.admin&&<i className="kg-admin">ADMIN</i>}</strong>
                <Level xp={row.xp}/>
            </span>
            <b>+{row.points.toLocaleString('id-ID')}</b>
        </button>
    }
    return <section className="kl-board">
        <div className="kl-periods">{periods.map(key=><button key={key} aria-pressed={key===period}
            onClick={()=>{if(key!==period){setBoard(undefined);fail(false);choose(key)}}}>{labels[key]}</button>)}</div>
        <div className="kl-date"><span>{server?'Global':'Di perangkat ini'}</span>
            {board&&<span>{board.start}{board.end!==board.start?' – '+board.end:''} WIB</span>}</div>
        {failed?<button className="kg-action" onClick={()=>{fail(false);refresh(i=>i+1)}}>Gagal memuat peringkat · Coba lagi</button>:
            !board?<p role="status">Memuat peringkat…</p>:board.rows.length?<>
                <div className="kl-podium">{board.rows.slice(0,3).map((row,i)=>card(row,i+1))}</div>
                {board.rows.slice(3).map((row,i)=>card(row,i+4))}
                {board.more&&<button className="kg-action" disabled={busy} onClick={more}>Muat lebih banyak</button>}
            </>:<div className="kl-empty"><Trophy size={34}/><b>Belum ada peringkat</b><span>Tonton anime untuk mengumpulkan EXP</span></div>}
        <div className="kl-own">
            <Crest tier={rankOf(xp)} size={42}/>
            <div><strong>{rankOf(xp).name}</strong><small>{xp} EXP · <span>Total</span></small></div>
            <Level xp={xp}/>
        </div>
        {prefs.privateProfile&&<small className="kl-private"><LockKeyhole size={14}/>Profil privat disembunyikan dari pengguna lain</small>}
        <details className="kl-guide" open={!board?.rows.length}>
            <summary>Tingkatan EXP<ChevronDown size={16}/></summary>
            <p>1 EXP tiap 6 detik menonton · 100 EXP per level</p>
            <div>{ranks.map(t=><div key={t.name} style={{color:t.tint}}><Crest tier={t} size={30}/><span>{t.name}</span><small>Lv {t.level}</small></div>)}</div>
        </details>
    </section>
}

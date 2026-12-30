// All identity, role and score fields are resolved using the authenticated session.
export function createSocial({db,get,run,check,account,now=Date.now}) {
    db.exec( `
        CREATE TABLE IF NOT EXISTS admins(uid TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE);
        CREATE TABLE IF NOT EXISTS scores(uid TEXT PRIMARY KEY REFERENCES users(id), seconds INTEGER NOT NULL, last INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS watch_days(
            uid TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, day TEXT NOT NULL,
            seconds INTEGER NOT NULL, PRIMARY KEY(day,uid)
        );
    `)
    function person(uid){
        const {profile,admin}=account(uid)
        const {avatar,nickname,username,color,border}=profile
        return {uid,avatar,nickname,username,color,border,admin}
    }
    const xp=seconds=>Math.floor(seconds/6)
    const score=seconds=>({minutes:Math.floor(seconds/60),xp:xp(seconds),level:1+Math.floor(xp(seconds)/100)})
    const iso=d=>d.toISOString().slice(0,10)
    const wib=t=>new Date(t+7*3600000)
    function ranking(period,offset=0){
        check(['daily','weekly','monthly'].includes(period))
        check(Number.isSafeInteger(offset)&&offset>=0&&offset<=100000)
        const d=wib(now())
        if(period==='weekly')d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7)
        if(period==='monthly')d.setUTCDate(1)
        const start=iso(d)
        if(period==='weekly')d.setUTCDate(d.getUTCDate()+6)
        if(period==='monthly')d.setUTCMonth(d.getUTCMonth()+1,0)
        const end=iso(d)
        const result=db.prepare(`
            SELECT w.uid AS uid, CAST(SUM(w.seconds)/6 AS INTEGER) AS points, s.seconds AS total
            FROM watch_days w JOIN users u ON u.id=w.uid JOIN scores s ON s.uid=w.uid
            WHERE day BETWEEN ? AND ? AND json_extract(u.profile,'$.privateProfile')=0
            GROUP BY w.uid HAVING SUM(w.seconds)>=6
            ORDER BY points DESC, w.uid LIMIT 26 OFFSET ?
        `).all(start,end,offset)
        const rows=result.slice(0,25).map(({uid,points,total})=>({...person(uid),xp:xp(total),points}))
        return {rows,more:result.length>25,start,end}
    }
    function credit(uid,t,seconds,delta){
        const add=(day,n)=>{
            if(n>0)run(`INSERT INTO watch_days VALUES(?,?,?)
                ON CONFLICT(day,uid) DO UPDATE SET seconds=seconds+excluded.seconds`,uid,day,n)
        }
        db.exec('BEGIN IMMEDIATE')
        try{
            run('INSERT OR REPLACE INTO scores VALUES(?,?,?)',uid,seconds,t)
            const today=Math.min(delta,Math.floor(wib(t).getTime()%86400000/1000))
            add(iso(wib(t)),today)
            add(iso(wib(t-86400000)),delta-today)
            db.exec('COMMIT')
        }catch(e){db.exec('ROLLBACK');throw e}
    }
    function library(target){
        const data=JSON.parse(get('SELECT payload FROM libraries WHERE uid=?',target)?.payload || '{}')
        // Never expose the raw sync document or stream links to other accounts.
        const list=(...names)=>names.flatMap(name=>Array.isArray(data[name])?data[name]:[])
            .map(x=>x?.animeTitle||x?.title||x?.mangaTitle||x?.novelTitle)
            .filter(x=>typeof x==='string'&&x.length<=250).slice(0,100)
        return {favorites:list('yorumi_favorite_anime','yorumi_favorite_manga','yorumi_favorite_ln'),
            history:list('yorumi_continue_watching','yorumi_continue_reading','yorumi_ln_continue_reading_v1')}
    }
    function act(uid,data){
        const {action,target}=data
        if(action==='ranking')return ranking(data.period,data.offset)
        if(action==='watch'){
            // Count elapsed server time between active-player samples, never submitted XP.
            const previous=get('SELECT * FROM scores WHERE uid=?',uid)
            const t=now()
            const delta=previous ? Math.floor((t-previous.last)/1000) : 0
            const played=data.seconds??16 // Clients prior to the EXP screen sent only a heartbeat
            check(Number.isSafeInteger(played)&&played>=0)
            const earned=delta>=1&&delta<=24&&!data.start?Math.min(delta,16,played):0
            const seconds=(previous?.seconds||0)+earned
            credit(uid,t,seconds,earned)
            return score(seconds)
        }
        check(action==='profile',404)
        check(typeof target==='string'&&get('SELECT id FROM users WHERE id=?',target),404)
        const {profile,created}=account(target)
        const hidden=uid!==target && profile.privateProfile!==false
        const seconds=get('SELECT seconds FROM scores WHERE uid=?',target)?.seconds||0
        const result={...person(target),...score(seconds),hidden}
        if(hidden)return {...result,xp:0,minutes:0,level:1}
        return {...result,created,links:profile.links,bio:profile.bio,banner:profile.banner,background:profile.background,minutes:Math.floor(seconds/60),
            ...(profile.shareLibrary===true||target===uid?library(target):{})}
    }
    return {act}
}

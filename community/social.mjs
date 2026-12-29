// All identity, role and score fields are resolved using the authenticated session.
export function createSocial({db,get,run,check,allow,account,now=Date.now}) {
    db.exec( `
        CREATE TABLE IF NOT EXISTS admins(uid TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE);
        CREATE TABLE IF NOT EXISTS friends(
            lo TEXT REFERENCES users(id), hi TEXT REFERENCES users(id), sender TEXT NOT NULL,
            accepted INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(lo,hi));
        CREATE TABLE IF NOT EXISTS clans(id INTEGER PRIMARY KEY, name TEXT COLLATE NOCASE UNIQUE NOT NULL);
        CREATE TABLE IF NOT EXISTS members(
            uid TEXT PRIMARY KEY REFERENCES users(id), clan INTEGER NOT NULL REFERENCES clans(id));
        CREATE TABLE IF NOT EXISTS comments(
            id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL REFERENCES users(id),
            series TEXT NOT NULL, episode TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, created INTEGER NOT NULL);
        CREATE INDEX IF NOT EXISTS thread_index ON comments(series,episode,id);
        CREATE INDEX IF NOT EXISTS series_index ON comments(series,id);
        CREATE INDEX IF NOT EXISTS author_index ON comments(uid,id);
        CREATE TABLE IF NOT EXISTS scores(uid TEXT PRIMARY KEY REFERENCES users(id), seconds INTEGER NOT NULL, last INTEGER NOT NULL);
    `)
    const all=(query,...params)=>db.prepare(query).all(...params)
    function person(uid){
        const {profile,admin}=account(uid)
        const {avatar,nickname,username,color,border}=profile
        return {uid,avatar,nickname,username,color,border,admin}
    }
    const relation=(row,uid)=>!row?'none':row.accepted?'friends':row.sender===uid?'sent':'received'
    const friend=(a,b)=>get('SELECT * FROM friends WHERE lo=? AND hi=?',...[a,b].sort())
    const xp=seconds=>Math.floor(seconds/60)*10
    const score=seconds=>({xp:xp(seconds),level:1+Math.floor(xp(seconds)/100)})
    function library(target){
        const data=JSON.parse(get('SELECT payload FROM libraries WHERE uid=?',target)?.payload || '{}')
        // Never expose the raw sync document or stream links to other accounts.
        const list=(...names)=>names.flatMap(name=>Array.isArray(data[name])?data[name]:[])
            .map(x=>x?.animeTitle||x?.title||x?.mangaTitle||x?.novelTitle)
            .filter(x=>typeof x==='string'&&x.length<=250).slice(0,100)
        return {favorites:list('yorumi_favorite_anime','yorumi_favorite_manga','yorumi_favorite_ln'),
            history:list('yorumi_continue_watching','yorumi_continue_reading','yorumi_ln_continue_reading_v1')}
    }
    const withAuthor=rows=>rows.map(c=>({...c,author:person(c.uid)}))
    const peers=new Map()
    function prune(){
        for(const [key,p] of peers)if(p.until<=now())peers.delete(key)
    }
    function revoke(session){
        for(const [key,p] of peers)if(p.session===session)peers.delete(key)
    }
    // Only session descriptions are exchanged here. Chat content stays on RTCDataChannel.
    function discovery(uid,session,{device,to,description,leave}){
        prune()
        check(typeof device==='string'&&/^[a-f0-9]{32}$/.test(device))
        let me=peers.get(device)
        check(!me||me.session===session,403)
        if(leave){peers.delete(device);return {}}
        if(!me){
            check(peers.size<64 && [...peers.values()].filter(p=>p.uid===uid).length<3,429)
            me={uid,session,inbox:[]}
            peers.set(device,me)
        }
        me.until=now()+16000
        if(description){
            const peer=peers.get(to)
            check(peer&&to!==device&&peer.inbox.length<80)
            const {type,sdp}=description
            check(['offer','answer'].includes(type)&&typeof sdp==='string'&&sdp.length<=16000&&
                sdp.startsWith('v=0')&&sdp.includes('m=application ')&&!/m=(audio|video) /.test(sdp))
            peer.inbox.push({from:device,description:{type,sdp}})
            return {}
        }
        return {people:[...peers].filter(([key])=>key!==device)
            .map(([key,p])=>({device:key,...person(p.uid)})),signals:me.inbox.splice(0)}
    }
    function act(uid,session,data){
        const {action,target,series,episode,title,body}=data
        if(action==='discover')return discovery(uid,session,data)
        if(action==='watch'){
            // Count elapsed server time between active-player samples, never submitted XP.
            const previous=get('SELECT * FROM scores WHERE uid=?',uid)
            const t=now()
            const delta=previous ? Math.floor((t-previous.last)/1000) : 0
            const seconds=(previous?.seconds||0)+(delta>=1&&delta<=24&&!data.start?Math.min(delta,16):0)
            run('INSERT OR REPLACE INTO scores VALUES(?,?,?)',uid,seconds,t)
            return score(seconds)
        }
        if(action==='ranking'){
            const rows=all('SELECT uid,seconds FROM scores WHERE seconds>=60 ORDER BY seconds DESC,uid LIMIT 100')
            return {people:rows.map(r=>({...person(r.uid),...score(r.seconds)}))}
        }
        if(action==='friends'){
            const rows=all('SELECT * FROM friends WHERE lo=? OR hi=? ORDER BY accepted, rowid DESC',uid,uid)
            return {people:rows.map(f=>({...person(f.lo===uid?f.hi:f.lo),relation:relation(f,uid)}))}
        }
        if(action==='clans'){
            const joined=get('SELECT clan FROM members WHERE uid=?',uid)?.clan
            if(data.op==='leave'){
                run('DELETE FROM members WHERE uid=?',uid)
                run('DELETE FROM clans WHERE id NOT IN (SELECT clan FROM members)')
            }else if(data.op==='create'||data.op==='join'){
                check(!joined)
                if(data.op==='create'){
                    const name=typeof data.name==='string'&&data.name.trim()
                    check(name&&/^[\p{L}\p{N} _-]{3,30}$/u.test(name))
                    check(!get('SELECT id FROM clans WHERE name=?',name),409)
                    const id=run('INSERT INTO clans(name) VALUES(?)',name).lastInsertRowid
                    run('INSERT INTO members VALUES(?,?)',uid,id)
                }else{
                    check(Number.isSafeInteger(data.id)&&get('SELECT id FROM clans WHERE id=?',data.id))
                    run('INSERT INTO members VALUES(?,?)',uid,data.id)
                }
            }
            const mine=get('SELECT clan FROM members WHERE uid=?',uid)?.clan||null
            const query=typeof data.query==='string'?data.query.slice(0,30):''
            return {mine,clans:all('SELECT id,name,count(*) AS size FROM clans JOIN members ON id=clan WHERE id=? OR instr(lower(name),lower(?))>0 GROUP BY id ORDER BY id IS ? DESC,size DESC,name LIMIT 100',mine,query,mine),
                people:mine?all('SELECT uid FROM members WHERE clan=? LIMIT 100',mine).map(r=>person(r.uid)):[]}
        }
        if(action==='comments'){
            check(typeof series==='string'&&series.length>0&&series.length<=180)
            check(typeof episode==='string'&&episode.length<=48)
            if(data.remove!==undefined){
                check(Number.isSafeInteger(data.remove))
                check(run('DELETE FROM comments WHERE id=? AND series=? AND uid=?',data.remove,series,uid).changes,403)
            }else if(body!==undefined){
                check(typeof title==='string'&&title.trim()&&title.length<=250)
                check(typeof body==='string'&&body.trim()&&body.length<=500)
                allow('post:'+uid,30000,8)
                run('INSERT INTO comments(uid,series,episode,title,body,created) VALUES(?,?,?,?,?,?)',uid,series,episode,title,body.trim(),now())
            }
            const before=Number.isSafeInteger(data.before)?data.before:Number.MAX_SAFE_INTEGER
            const rows=episode?all('SELECT * FROM comments WHERE series=? AND episode=? AND id<? ORDER BY id DESC LIMIT 30',series,episode,before)
                :all('SELECT * FROM comments WHERE series=? AND id<? ORDER BY id DESC LIMIT 30',series,before)
            return {comments:withAuthor(rows)}
        }
        check(typeof target==='string'&&get('SELECT id FROM users WHERE id=?',target),404)
        if(action==='friend'){
            check(uid!==target)
            const pair=[uid,target].sort()
            const existing=friend(uid,target)
            if(data.op==='remove')run('DELETE FROM friends WHERE lo=? AND hi=?',...pair)
            else if(data.op==='accept'){
                check(relation(existing,uid)==='received',403)
                run('UPDATE friends SET accepted=1 WHERE lo=? AND hi=?',...pair)
            }else{
                check(data.op==='request'&&!existing)
                allow('friends:'+uid,60000,15)
                run('INSERT INTO friends(lo,hi,sender) VALUES(?,?,?)',...pair,uid)
            }
        }else check(action==='profile')
        const {profile,created}=account(target)
        const hidden=uid!==target && profile.privateProfile!==false
        const seconds=get('SELECT seconds FROM scores WHERE uid=?',target)?.seconds||0
        const clan=get('SELECT name FROM members JOIN clans ON members.clan=clans.id WHERE members.uid=?',target)?.name
        const result={...person(target),...score(seconds),relation:relation(friend(uid,target),uid),hidden}
        if(hidden)return result
        const comments=withAuthor(all('SELECT * FROM comments WHERE uid=? ORDER BY id DESC LIMIT 30',target))
        const total=get('SELECT count(*) AS n FROM comments WHERE uid=?',target).n
        return {...result,clan,created,banner:profile.banner,background:profile.background,comments,total,minutes:Math.floor(seconds/60),
            ...(profile.shareLibrary===true||target===uid?library(target):{})}
    }
    return {act,revoke,prune}
}

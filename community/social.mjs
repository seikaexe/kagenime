// All identity, role and score fields are resolved using the authenticated session.
export function createSocial({db,get,run,check,account,now=Date.now}) {
    db.exec( `
        CREATE TABLE IF NOT EXISTS admins(uid TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE);
        CREATE TABLE IF NOT EXISTS scores(uid TEXT PRIMARY KEY REFERENCES users(id), seconds INTEGER NOT NULL, last INTEGER NOT NULL);
    `)
    function person(uid){
        const {profile,admin}=account(uid)
        const {avatar,nickname,username,color,border}=profile
        return {uid,avatar,nickname,username,color,border,admin}
    }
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
    function act(uid,data){
        const {action,target}=data
        if(action==='watch'){
            // Count elapsed server time between active-player samples, never submitted XP.
            const previous=get('SELECT * FROM scores WHERE uid=?',uid)
            const t=now()
            const delta=previous ? Math.floor((t-previous.last)/1000) : 0
            const seconds=(previous?.seconds||0)+(delta>=1&&delta<=24&&!data.start?Math.min(delta,16):0)
            run('INSERT OR REPLACE INTO scores VALUES(?,?,?)',uid,seconds,t)
            return score(seconds)
        }
        check(action==='profile',404)
        check(typeof target==='string'&&get('SELECT id FROM users WHERE id=?',target),404)
        const {profile,created}=account(target)
        const hidden=uid!==target && profile.privateProfile!==false
        const seconds=get('SELECT seconds FROM scores WHERE uid=?',target)?.seconds||0
        const result={...person(target),...score(seconds),hidden}
        if(hidden)return result
        return {...result,created,bio:profile.bio,banner:profile.banner,background:profile.background,minutes:Math.floor(seconds/60),
            ...(profile.shareLibrary===true||target===uid?library(target):{})}
    }
    return {act}
}

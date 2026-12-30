import {createServer} from 'node:http'
import {randomBytes,createHash} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {pathToFileURL} from 'node:url'
import {createSocial} from './social.mjs'

const random=()=>randomBytes(32).toString('base64url')
const hash=s=>createHash('sha256').update(s).digest('hex')
function check(ok,status=400){if(!ok)throw Object.assign(new Error('Invalid request'),{status})}
const avatarOk=s=>s==='/cid.webp'||s==='/kagenime.webp'||/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(s)||
    /^https:\/\/(lh3\.googleusercontent\.com|res\.cloudinary\.com)\//.test(s)
function validate(input){
    const {nickname,username,avatar,color,border,background,quality,skip}=input
    check(typeof nickname==='string' && nickname.trim() && nickname.length<=30 && !/[\u0000-\u001f]/.test(nickname))
    check(typeof username==='string' && /^[a-z0-9_]{3,24}$/.test(username))
    check(typeof avatar==='string' && avatar.length<=24576 && avatarOk(avatar))
    for(const v of [color,border])check(typeof v==='string' && /^#[\da-fA-F]{6}$/.test(v))
    check(['aurora','dusk','marine','ink'].includes(background))
    check(['Auto','360p','480p','720p','1080p'].includes(quality) && typeof skip==='boolean')
    const {bio='',controls=true,links={}}=input
    check(links&&typeof links==='object'&&!Array.isArray(links))
    for(const [key,value] of Object.entries(links)){
        check(['Instagram','TikTok','WhatsApp','Discord','Facebook','X'].includes(key))
        check(typeof value==='string'&&value.length<=60&&!/[\u0000-\u001f]/.test(value))
    }
    check(typeof bio==='string' && bio.length<=180 && typeof controls==='boolean')
    const {banner='',privateProfile=true,shareLibrary=false,autoNext=true,intro=0,brightness=100,volume=100,animeUpdates=true,language=''}=input
    check(typeof banner==='string' && banner.length<=220000 && (!banner||/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(banner)))
    check([privateProfile,shareLibrary,autoNext,animeUpdates].every(v=>typeof v==='boolean'))
    for(const [n,min,max] of [[intro,0,300],[brightness,15,100],[volume,0,100]])check(Number.isInteger(n)&&n>=min&&n<=max)
    check(['','id','en'].includes(language))
    return {bio:bio.trim(),links,controls,nickname:nickname.trim(),username,avatar,border,background,color,quality,skip,
        banner,privateProfile,shareLibrary,autoNext,intro,brightness,volume,animeUpdates,language}
}
export function createCommunity({dbFile,clientId,now}){
    const db=new DatabaseSync(dbFile)
    db.exec(`
      PRAGMA foreign_keys=ON;
      PRAGMA journal_mode=WAL;
      PRAGMA busy_timeout=3000;
      CREATE TABLE IF NOT EXISTS users(
        id TEXT PRIMARY KEY, google TEXT UNIQUE NOT NULL, handle TEXT UNIQUE NOT NULL,
        profile TEXT NOT NULL, created INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS libraries(
        uid TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, payload TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sessions(
        digest TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS challenges(nonce TEXT PRIMARY KEY, expires INTEGER NOT NULL);
    `)
    const get=(sql,...args)=>db.prepare(sql).get(...args)
    const run=(sql,...args)=>db.prepare(sql).run(...args)
    function account(uid){
        const row=get('SELECT profile,created FROM users WHERE id=?',uid)
        return {uid,created:new Date(row.created).toISOString(),profile:JSON.parse(row.profile),
            admin:!!get('SELECT uid FROM admins WHERE uid=?',uid)}
    }
    // Only called after Google's signed identity and the server-issued nonce have been verified.
    function login({sub,name,picture,email,email_verified}){
        check(typeof sub==='string'&&sub.length>0,401)
        let uid=get('SELECT id FROM users WHERE google=?',sub)?.id
        const existing=uid && account(uid).profile
        if(!uid)uid=randomBytes(16).toString('hex')
        const legacy='kage_'+uid.slice(0,12)
        if(!existing || existing.username===legacy){
            const stem=(email_verified===true && typeof email==='string' ? email.split(/[@+]/)[0] : name||'')
                .toLowerCase().replace(/[^a-z0-9_]/g,'').slice(0,24)
            let username=(stem||legacy).padEnd(3,'_')
            if(get('SELECT id FROM users WHERE handle=? AND id!=?',username,uid)){
                username=username.slice(0,15)+'_'+uid.slice(0,8)
                if(get('SELECT id FROM users WHERE handle=? AND id!=?',username,uid))username=legacy
            }
            const profile=existing?{...existing,username}:validate({username,nickname:(name?.trim()||'Kagenime').slice(0,30),
                avatar:picture&&avatarOk(picture)?picture:'/cid.webp',border:'#8066ff',color:'#c3b5ff',background:'aurora',skip:true,quality:'Auto'})
            if(existing)run('UPDATE users SET handle=?,profile=? WHERE id=?',username,JSON.stringify(profile),uid)
            else run('INSERT INTO users VALUES(?,?,?,?,?)',uid,sub,profile.username,JSON.stringify(profile),Date.now())
        }
        if(email_verified===true && typeof email==='string' && email.trim().toLowerCase()==='kagenimeofficial@gmail.com')
            run('INSERT OR IGNORE INTO admins VALUES(?)',uid)
        else run('DELETE FROM admins WHERE uid=?',uid)
        const token=random()
        run('INSERT INTO sessions VALUES(?,?,?)',hash(token),uid,Date.now()+30*86400000)
        return {token,account:account(uid)}
    }
    const social=createSocial({db,get,run,check,account,now})
    const limits=new Map()
    function allow(key,interval,max){
        const now=Date.now()
        let row=limits.get(key)
        if(!row||row.expires<now){row={count:0,expires:now+interval};limits.set(key,row)}
        check(++row.count<=max,429)
    }
    function clean(){
        run('DELETE FROM challenges WHERE expires<=?',Date.now())
        run('DELETE FROM sessions WHERE expires<=?',Date.now())
        for(const [key,row] of limits)if(row.expires<Date.now())limits.delete(key)
    }
    const sweep=setInterval(clean,60000)
    sweep.unref()
    const server=createServer(async(req,res)=>{
        const send=(result,status=200)=>{
            if(res.writableEnded||res.destroyed)return
            res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
            res.end(JSON.stringify(result))
        }
        try{
            const url=new URL(req.url,'http://localhost')
            const action=req.method+' '+url.pathname
            if(action==='GET /health')return send({ok:!!get('SELECT 1'),google:!!clientId})
            const body=async(limit=32768)=>{
                check(req.headers['content-type']?.split(';')[0].trim()==='application/json',415)
                let size=0;const data=[]
                for await(const chunk of req){size+=chunk.length;check(size<=limit,413);data.push(chunk)}
                let input
                try{input=JSON.parse(Buffer.concat(data).toString())}catch{check(false)}
                check(input&&typeof input==='object'&&!Array.isArray(input))
                return input
            }
            if(action==='POST /v1/challenge'||action==='POST /v1/google'){
                check(clientId?.endsWith('.apps.googleusercontent.com'),503)
                allow('login:'+req.socket.remoteAddress,60000,120)
                if(action.endsWith('challenge')){
                    const nonce=random()
                    run('INSERT INTO challenges VALUES(?,?)',nonce,Date.now()+180000)
                    return send({nonce,clientId})
                }
                const {nonce,idToken}=await body()
                check(typeof nonce==='string'&&typeof idToken==='string'&&idToken.length<12000,401)
                check(run('DELETE FROM challenges WHERE nonce=? AND expires>?',nonce,Date.now()).changes===1,401)
                const {OAuth2Client}=await import('google-auth-library')
                let profile
                try{
                    const ticket=await new OAuth2Client(clientId).verifyIdToken({idToken,audience:clientId})
                    profile=ticket.getPayload()
                }catch{check(false,401)}
                check(profile?.nonce===nonce && profile.email_verified===true && profile.sub,401)
                return send(login(profile))
            }
            const token=/^Bearer ([\w-]{43})$/.exec(req.headers.authorization||'')?.[1]
            check(token,401)
            const digest=hash(token)
            const user=()=>get('SELECT uid FROM sessions WHERE digest=? AND expires>?',digest,Date.now())?.uid
            const uid=user()
            check(uid,401)
            allow(uid,60000,150)
            if(action==='POST /v1/logout'){
                run('DELETE FROM sessions WHERE digest=?',digest)
                return send({})
            }
            if(action==='GET /v1/me')return send({account:account(uid)})
            if(action==='POST /v1/users'){
                const {uid:target,query,limit}=await body()
                check(user()===uid,401)
                check(typeof query==='string'&&query.length<=100&&typeof target==='string'&&Number.isSafeInteger(limit))
                const rows=target ? db.prepare('SELECT id,created,profile FROM users WHERE id=?').all(target)
                  : db.prepare("SELECT id,created,profile FROM users WHERE instr(lower(json_extract(profile,'$.nickname')),lower(?))>0 OR instr(handle,lower(?))>0 ORDER BY created DESC LIMIT ?").all(query,query,Math.max(1,Math.min(24,limit)))
                const users=rows.map(row=>{
                    const {avatar,nickname,username,border,background,color}=JSON.parse(row.profile)
                    return {uid:row.id,admin:account(row.id).admin,displayName:nickname,username,avatar,border,background,color,creationTime:new Date(row.created).toISOString(),
                        email:'',banner:null,profileCardBackground:null,watchList:[],readList:[],continueWatching:[],continueReading:[],
                        episodeHistory:{},chapterHistory:{},animeWatchTime:{},animeWatchTimeTotalSeconds:0,animeGenreCache:{},
                        animeCompletionCache:{},mangaCompletionCache:{},mangaGenreCache:{},activityHistory:{},favoriteAnime:[],favoriteManga:[]}
                })
                return send({users})
            }
            if(action==='GET /v1/library'){
                const row=get('SELECT payload FROM libraries WHERE uid=?',uid)
                return send({payload:row?JSON.parse(row.payload):null})
            }
            if(action==='POST /v1/library'){
                const {payload}=await body(2*1024*1024)
                check(user()===uid,401)
                check(payload&&typeof payload==='object'&&!Array.isArray(payload))
                check(Object.keys(payload).every(k=>/^yorumi_[a-z_0-9]+$/.test(k)))
                run('INSERT INTO libraries VALUES(?,?) ON CONFLICT(uid) DO UPDATE SET payload=excluded.payload',uid,JSON.stringify(payload))
                return send({saved:true})
            }
            if(action==='POST /v1/profile'){
                const profile=validate(await body(256000))
                check(user()===uid,401)
                check(!get('SELECT id FROM users WHERE handle=? AND id!=?',profile.username,uid),409)
                run('UPDATE users SET handle=?,profile=? WHERE id=?',profile.username,JSON.stringify(profile),uid)
                return send({account:account(uid)})
            }
            if(action==='POST /v1/social'){
                const data=await body()
                check(user()===uid,401)
                return send(social.act(uid,data))
            }
            send({},404)
        }catch(e){send({error:'Permintaan tidak dapat diproses'},e.status||500)}
    })
    server.on('close',()=>{clearInterval(sweep);db.close()})
    return {server,login}
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
    const {server}=createCommunity({dbFile:process.env.KAGENIME_DB||'kagenime.sqlite',clientId:process.env.GOOGLE_WEB_CLIENT_ID})
    server.listen(Number(process.env.PORT||8787),process.env.HOST||'127.0.0.1')
}

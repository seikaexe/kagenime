import {createServer} from 'node:http'
import {randomBytes,createHash} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {pathToFileURL} from 'node:url'
import {EventEmitter} from 'node:events'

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
    check(['Auto','360p','480p','720p','1080p','1440p','2160p'].includes(quality) && typeof skip==='boolean')
    return {nickname:nickname.trim(),username,avatar,border,background,color,quality,skip}
}
export function createCommunity({dbFile,clientId}){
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
      CREATE TABLE IF NOT EXISTS messages(
        id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL REFERENCES users(id), body TEXT NOT NULL,
        created INTEGER NOT NULL, watch TEXT
      );
      CREATE INDEX IF NOT EXISTS msg_owner ON messages(uid,id);
    `)
    const events=new EventEmitter()
    events.setMaxListeners(0)
    const get=(sql,...args)=>db.prepare(sql).get(...args)
    const run=(sql,...args)=>db.prepare(sql).run(...args)
    function account(uid){
        const row=get('SELECT profile,created FROM users WHERE id=?',uid)
        return {uid,created:new Date(row.created).toISOString(),profile:JSON.parse(row.profile)}
    }
    // Only called after Google's signed identity and the server-issued nonce have been verified.
    function login({sub,name,picture}){
        check(typeof sub==='string'&&sub.length>0,401)
        let uid=get('SELECT id FROM users WHERE google=?',sub)?.id
        if(!uid){
            uid=randomBytes(16).toString('hex')
            const profile=validate({username:'kage_'+uid.slice(0,12),nickname:(name?.trim()||'Kagenime').slice(0,30),
                avatar:picture&&avatarOk(picture)?picture:'/cid.webp',border:'#8066ff',color:'#c3b5ff',background:'aurora',skip:true,quality:'Auto'})
            run('INSERT INTO users VALUES(?,?,?,?,?)',uid,sub,profile.username,JSON.stringify(profile),Date.now())
        }
        const token=random()
        run('INSERT INTO sessions VALUES(?,?,?)',hash(token),uid,Date.now()+30*86400000)
        return {token,account:account(uid)}
    }
    function feed(after){
        const query=after?'WHERE m.id>? ORDER BY m.id ASC LIMIT 30':'ORDER BY m.id DESC LIMIT 30'
        const rows=db.prepare('SELECT m.*,u.profile FROM messages m JOIN users u ON m.uid=u.id '+query).all(...(after?[after]:[]))
        if(!after)rows.reverse()
        return rows.map(({id,uid,body,created,profile,watch})=>{
            const {nickname,username,avatar,border,color}=JSON.parse(profile)
            return {id,uid,body,created,nickname,username,avatar,border,color,watch:watch?JSON.parse(watch):undefined}
        })
    }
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
                events.emit('change')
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
                    return {uid:row.id,displayName:nickname,username,avatar,border,background,color,creationTime:new Date(row.created).toISOString(),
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
                const profile=validate(await body())
                check(user()===uid,401)
                check(!get('SELECT id FROM users WHERE handle=? AND id!=?',profile.username,uid),409)
                run('UPDATE users SET handle=?,profile=? WHERE id=?',profile.username,JSON.stringify(profile),uid)
                const {nickname,username,avatar,border,color}=profile
                events.emit('change',{uid,nickname,username,avatar,border,color})
                return send({account:account(uid)})
            }
            if(action==='POST /v1/messages'){
                const data=await body()
                check(user()===uid,401)
                const text=typeof data.body==='string' && data.body.trim()
                check(text&&text.length<=500)
                const w=data.watch
                if(w)check(typeof w.label==='string'&&w.label.length<=240&&typeof w.route==='string'&&w.route.length<=512&&/^\/anime\//.test(w.route))
                check((get('SELECT created FROM messages WHERE uid=? ORDER BY id DESC LIMIT 1',uid)?.created??0)<Date.now()-750,429)
                const result=run('INSERT INTO messages(uid,body,created,watch) VALUES(?,?,?,?)',uid,text,Date.now(),w?JSON.stringify({label:w.label,route:w.route}):null)
                events.emit('change')
                return send({id:result.lastInsertRowid},201)
            }
            if(action==='GET /v1/messages'){
                const after=Number(url.searchParams.get('after')||0)
                check(Number.isSafeInteger(after)&&after>=0)
                const messages=feed(after)
                if(messages.length||!after&&!url.searchParams.has('wait'))return send({messages})
                check(events.listenerCount('change')<2000,503)
                // Hold the request until an insert commits, a session is revoked or the idle window ends.
                const finish=profile=>{unbind();if(user()!==uid)return send({},401);send({messages:feed(after),profile})}
                const timer=setTimeout(finish,20000)
                function unbind(){clearTimeout(timer);events.off('change',finish)}
                events.once('change',finish)
                res.once('close',unbind)
                return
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

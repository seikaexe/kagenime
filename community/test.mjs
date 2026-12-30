import test from 'node:test'
import assert from 'node:assert/strict'
import {createCommunity} from './server.mjs'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'

test('HTTP, persisted profiles, session isolation access controls, disabled community actions and viewing time',async t=>{
    const dir=mkdtempSync(join(tmpdir(),'kage-'))
    let clock=Date.parse('2026-12-20T06:00:00Z')
    const init=async()=>{
        const instance=createCommunity({now:()=>clock,dbFile:join(dir,'test.sqlite'),clientId:'fixture.apps.googleusercontent.com'})
        instance.server.listen(0,'127.0.0.1')
        await once(instance.server,'listening')
        return instance
    }
    let current=await init()
    const stop=async()=>{const closed=once(current.server,'close');current.server.close();await closed}
    t.after(async()=>{await stop();rmSync(dir,{recursive:true,force:true})})
    const request=async(path,session,data,status=200)=>{
        const r=await fetch('http://127.0.0.1:'+current.server.address().port+'/v1/'+path,{
            method:data?'POST':'GET',headers:{'content-type':'application/json',authorization:'Bearer '+session},
            body:data?JSON.stringify(data):undefined,signal:AbortSignal.timeout(3500)})
        assert.equal(r.status,status,path)
        return r.json()
    }
    await request('messages','',null,401)
    const ch=await request('challenge','',{})
    assert.ok(ch.nonce)
    await request('google','',{nonce:'unused',idToken:'invalid'},401)
    // Feed fixture identities only at the verified identity boundary, never through an HTTP backdoor.
    const a=current.login({sub:'one',name:'A',email:'kagenimeofficial@gmail.com',email_verified:true})
    const b=current.login({sub:'two',name:'B',email:'kagenimeofficial@gmail.com',email_verified:false})
    assert.equal(a.account.profile.username,'kagenimeofficial')
    assert.notEqual(b.account.profile.username,a.account.profile.username)
    const profile={...a.account.profile,bio:'Anime',controls:false,nickname:'Kage',username:'kage_abc',quality:'720p',skip:false}
    await request('profile',a.token,profile)
    await request('profile',b.token,profile,409)
    await request('profile',a.token,{...profile,avatar:'notAnImage'},400)
    const payload={yorumi_favorite_anime:[{id:1}]}
    await request('library',a.token,{payload})
    assert.equal((await request('library',b.token)).payload,null)
    assert.deepEqual((await request('library',a.token)).payload,payload)
    const found=await request('users',b.token,{uid:'',query:'KAGE_ABC',limit:12})
    assert.equal(found.users.length,1)
    assert.deepEqual(found.users[0].favoriteAnime,[])
    assert.equal(found.users[0].displayName,'Kage')
    const social=(person,data,status)=>request('social',person.token,data,status)
    const target=a.account.uid
    const getProfile={action:'profile',target}
    assert.equal(a.account.admin,true)
    assert.equal(b.account.admin,false)
    await request('profile',b.token,{...b.account.profile,admin:true})
    assert.equal((await request('me',b.token)).account.admin,false)
    assert.equal((await social(b,getProfile)).hidden,true)
    assert.equal((await social(b,getProfile)).history,undefined)
    for(const action of ['friend','friends','discover','clans','comments']){
        await social(b,{action,target,body:'No new posts'},404)
    }
    const tick={action:'watch',xp:99999}
    assert.equal((await social(a,tick)).xp,0)
    for(let i=0;i<40;i++){clock+=15000;await social(a,tick)}
    clock+=60000
    assert.equal((await social(a,tick)).xp,100)
    assert.equal((await social(a,getProfile)).level,2)
    const board=(period='daily')=>social(b,{action:'ranking',period})
    assert.deepEqual((await board()).rows,[])
    assert.equal((await social(b,getProfile)).xp,0)
    await social(b,{action:'ranking',period:'all'},400)
    await request('profile',a.token,{...profile,privateProfile:false})
    const daily=await board()
    assert.equal(daily.rows.length,1)
    assert.equal(daily.rows[0].points,100)
    assert.equal(daily.rows[0].uid,target)
    assert.equal(daily.rows[0].admin,true)
    assert.equal(daily.rows[0].email,undefined)
    assert.equal((await board('weekly')).start,'2026-12-14')
    assert.equal((await board('monthly')).end,'2026-12-31')
    clock=Date.parse('2026-12-20T16:59:54Z')
    await social(a,{action:'watch',start:true})
    clock+=12000
    await social(a,{action:'watch',seconds:6000})
    assert.equal((await board()).rows[0].points,1)
    assert.equal((await board('weekly')).rows[0].points,1)
    assert.equal((await board('monthly')).rows[0].points,102)
    assert.equal((await social(b,getProfile)).favorites,undefined)
    await request('library',a.token,{payload:{yorumi_favorite_anime:[{title:'One',url:'private'}]}})
    await request('profile',a.token,{...profile,privateProfile:false,shareLibrary:true})
    const visible=await social(b,getProfile)
    assert.deepEqual(visible.favorites,['One'])
    assert.equal(visible.bio,'Anime')
    assert.equal(visible.comments,undefined)
    assert.equal(visible.minutes,10)
    await request('messages',a.token,{body:'no storage'},404)
    await stop()
    current=await init()
    assert.equal((await social(b,getProfile)).minutes,10)
    const saved=(await request('me',a.token)).account.profile
    assert.equal(saved.quality,'720p')
    assert.equal(saved.bio,'Anime')
    assert.equal(saved.controls,false)
    assert.equal(current.login({sub:'one',name:'A',email:'other@example.org',email_verified:true}).account.profile.username,'kage_abc')
    await request('profile',a.token,{...saved,quality:'1440p'},400)
    assert.equal(current.login({sub:'one'}).account.uid,a.account.uid)
    await request('logout',a.token,{})
    await request('me',a.token,null,401)
})

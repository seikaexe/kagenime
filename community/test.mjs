import test from 'node:test'
import assert from 'node:assert/strict'
import {createCommunity} from './server.mjs'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'

test('HTTP, persisted profiles, session isolation and peer discovery, access controls and social features',async t=>{
    const dir=mkdtempSync(join(tmpdir(),'kage-'))
    let clock=Date.now()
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
    const thread={action:'comments',series:'anime:1',episode:'S1 E1',title:'Test'}
    const posted=await social(a,{...thread,body:'Halo',uid:b.account.uid})
    assert.equal(posted.comments[0].author.admin,true)
    assert.equal((await social(b,{...thread,episode:'S1 E2'})).comments.length,0)
    assert.equal((await social(b,{...thread,episode:''})).comments.length,1)
    await social(b,{...thread,remove:posted.comments[0].id},403)
    await social(b,{action:'friend',target,op:'request'})
    await social(b,{action:'friend',target,op:'accept'},403)
    assert.equal((await social(a,{action:'friends'})).people[0].relation,'received')
    await social(a,{action:'friend',target:b.account.uid,op:'accept'})
    assert.equal((await social(b,getProfile)).relation,'friends')
    const clan=await social(a,{action:'clans',op:'create',name:'Kagenime'})
    assert.equal((await social(b,{action:'clans',op:'join',id:clan.mine})).people.length,2)
    assert.equal((await social(b,{action:'clans',op:'leave'})).mine,null)
    const tick={action:'watch',xp:99999}
    assert.equal((await social(a,tick)).xp,0)
    for(let i=0;i<40;i++){clock+=15000;await social(a,tick)}
    clock+=60000
    assert.equal((await social(a,tick)).xp,100)
    assert.equal((await social(b,{action:'ranking'})).people[0].level,2)
    await request('profile',a.token,{...profile,privateProfile:false})
    assert.equal((await social(b,getProfile)).favorites,undefined)
    await request('library',a.token,{payload:{yorumi_favorite_anime:[{title:'One',url:'private'}]}})
    await request('profile',a.token,{...profile,privateProfile:false,shareLibrary:true})
    const visible=await social(b,getProfile)
    assert.deepEqual(visible.favorites,['One'])
    assert.equal(visible.total,1)
    assert.equal(visible.minutes,10)
    const aa={action:'discover',device:'a'.repeat(32)}
    const bb={action:'discover',device:'b'.repeat(32)}
    await social(a,aa)
    assert.equal((await social(b,bb)).people[0].admin,true)
    await social(b,aa,403)
    const description={type:'offer',sdp:'v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel'}
    await social(a,{...aa,to:bb.device,description})
    assert.deepEqual((await social(b,bb)).signals,[{from:aa.device,description}])
    assert.equal((await social(b,bb)).signals.length,0)
    await request('messages',a.token,{body:'no storage'},404)
    await stop()
    current=await init()
    assert.equal((await social(b,bb)).people.length,0)
    assert.equal((await social(b,getProfile)).total,1)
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

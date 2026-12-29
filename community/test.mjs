import test from 'node:test'
import assert from 'node:assert/strict'
import {createCommunity} from './server.mjs'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'

test('HTTP, persisted profiles, session isolation and live message delivery',async t=>{
    const dir=mkdtempSync(join(tmpdir(),'kage-'))
    const init=async()=>{
        const instance=createCommunity({dbFile:join(dir,'test.sqlite'),clientId:'fixture.apps.googleusercontent.com'})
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
    const a=current.login({sub:'one',name:'A'})
    const b=current.login({sub:'two',name:'B'})
    const profile={...a.account.profile,nickname:'Kage',username:'kage_abc',quality:'720p',skip:false}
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
    const profileWait=request('messages?after=0&wait=1',b.token)
    await new Promise(r=>setTimeout(r,50))
    await request('profile',a.token,profile)
    assert.equal((await profileWait).profile.uid,a.account.uid)
    await request('messages',a.token,{body:' '},400)
    const wait=request('messages?after=0&wait=1',b.token)
    await new Promise(r=>setTimeout(r,100))
    await request('messages',a.token,{body:'Halo',uid:b.account.uid},201)
    const result=await wait
    assert.equal(result.messages[0].uid,a.account.uid)
    assert.equal(result.messages[0].nickname,'Kage')
    assert.equal(result.messages[0].color,profile.color)
    assert.equal(result.messages[0].body,'Halo')
    assert.equal(result.messages[0].avatar,profile.avatar)
    await request('messages',a.token,{body:'repeat'},429)
    await stop()
    current=await init()
    assert.equal((await request('messages',b.token)).messages.length,1)
    assert.equal((await request('me',a.token)).account.profile.quality,'720p')
    assert.equal(current.login({sub:'one'}).account.uid,a.account.uid)
    await request('logout',a.token,{})
    await request('me',a.token,null,401)
})

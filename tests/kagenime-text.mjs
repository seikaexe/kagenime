import test from 'node:test'
import assert from 'node:assert/strict'
import {displayText} from '../src/utils/displayText.ts'
test('Sentence endings in interface and descriptions',()=>{
    assert.equal(displayText('Selamat datang di Kagenime.'),'Selamat datang di Kagenime')
    assert.equal(displayText('Memuat...'),'Memuat…')
    assert.equal(displayText('Gagal. Coba lagi.\nSelesai.'),'Gagal Coba lagi\nSelesai')
    assert.equal(displayText('Episode 12.5 selesai.'),'Episode 12.5 selesai')
})
test('Technical text and contact information',()=>{
    for (const s of ['https://t.me/kagenime','@seika.name','1.0.0','support@example.org','com.kagenime.app','/data/a.b','U.S.A.'])assert.equal(displayText(s),s)
})

import {translate} from '../src/utils/language.ts'
test('Language changes restore both UI languages without translating addresses',()=>{
    for(const [a,b] of [['Video brightness','Kecerahan video'],['Settings','Pengaturan'],['Translate page','Terjemahkan halaman'],['Profile','Profil'],['Default quality','Kualitas default']]){
        assert.equal(translate(a,'id'),b)
        assert.equal(translate(b,'en'),a)
    }
    assert.equal(translate('https://t.me/kagenime','id'),'https://t.me/kagenime')
})

import {credit,elapsed,levelOf,pointsFor,range,rankOf,scoreOf} from '../src/utils/watchExperience.ts'
test('Active playback awards EXP at most once per six seconds, including at double speed',()=>{
    const start={at:0,position:0,rate:2}
    assert.equal(elapsed(start,{at:1000,position:2,rate:2}),1000)
    for(const [at,position,rate] of [[1000,0,2],[1000,180,2],[8000,16,2],[1000,2,1]]){
        assert.equal(elapsed(start,{at,position,rate}),0)
    }
    assert.equal(scoreOf(5999).xp,0)
    assert.equal(scoreOf(6000).xp,1)
    assert.equal(levelOf(100),2)
    assert.equal(rankOf(0).name,'Kayu')
    assert.equal(rankOf(9900).name,'Legenda')
})
test('WIB period boundaries split a single watch session over New Year',()=>{
    const time=Date.parse('2026-12-31T17:00:06Z')
    const journal=credit({total:0,days:{}},time,12000)
    assert.equal(pointsFor(journal,'2026-12-31','2026-12-31'),1)
    assert.equal(pointsFor(journal,'2027-01-01','2027-01-31'),1)
    assert.deepEqual(range('weekly',time),{start:'2026-12-28',end:'2027-01-03'})
    assert.deepEqual(range('monthly',time),{start:'2027-01-01',end:'2027-01-31'})
})

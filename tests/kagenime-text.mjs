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

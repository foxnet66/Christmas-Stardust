import { test } from 'node:test'
import assert from 'node:assert/strict'
import { languages, resolveLanguage, restoreLanguage, tr, sample, wish } from '../src/i18n'
import en from '../src/i18n/en.json'
import other from '../src/i18n/other.json'
import photos from '../public/photos/photos.json'
import gifts from '../public/gifts/gifts.json'
import type { Gift } from '../src/studio'

test('Chinese scripts, language regions and unsupported inputs',()=>{
  assert.equal(Object.keys(languages).length,7)
  for (const tag of ['zh-TW','zh-HK','zh-Hant-MO','zh_MO']) assert.equal(resolveLanguage(tag),'zh-Hant')
  for (const tag of ['zh','zh-CN','zh-SG','zh-Hans']) assert.equal(resolveLanguage(tag),'zh-Hans')
  for (const tag of ['fr-CA','ja-JP','ko-KR','es-MX','en-SG']) assert.equal(resolveLanguage(tag),tag.slice(0,2))
  for (const tag of ['de-DE','constructor','__proto__',null]) assert.equal(resolveLanguage(tag),'')
})
test('every locale keeps all messages and count placeholders',()=>{
  for(const dict of Object.values(other)){
    assert.deepEqual(Object.keys(dict),Object.keys(en))
    for(const [key,text] of Object.entries(dict)){
      assert.ok(text.trim())
      assert.equal(text.includes('{n}'),key.includes('{n}'))
    }
  }
  for(const code of Object.keys(languages)){
    restoreLanguage(code)
    assert.match(tr('已载入 {n} 张照片',17),/17/)
    assert.equal(wish('Amélie，圣诞快乐！'),'Amélie，圣诞快乐！')
  }
})
test('localizing the collection never overwrites authored memories or uploaded photos',()=>{
  for(const code of Object.keys(languages)){
    restoreLanguage(code)
    for(const p of photos){
      const view={...p,src:'./photos/'+p.src}
      assert.equal(sample(view).title,tr(p.title))
      assert.equal(sample(view).place,tr(p.place))
      assert.equal(sample(view).text,tr(p.text))
      const local={...view,src:'blob:local'}
      assert.deepEqual(sample(local),local)
      assert.equal(sample({...view,title:'圣诞星尘'}).title,'圣诞星尘')
      assert.equal(view.title,p.title)
    }
    for(const g of gifts as Gift[]){
      assert.equal(sample(g).text,tr(g.text))
      assert.equal(sample({...g,text:'时光相框'}).text,'时光相框')
    }
  }
})

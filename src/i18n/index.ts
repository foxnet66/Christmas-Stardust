import en from './en.json'
import other from './other.json'
import originals from './originals.json'
import type { Gift, Photo } from '../studio/store'

export const mini = import.meta.env?.MODE === 'xhs'
const tables: Record<string,Record<string,string>> = {en, ...other}
export const languages: Record<string,string> = mini
  ? {'zh-Hans':'简体中文',en:'English'}
  : {'zh-Hans':'简体中文','zh-Hant':'繁體中文',en:'English',ja:'日本語',ko:'한국어',fr:'Français',es:'Español'}
export function resolveLanguage(value?:string|null) {
  const parts = value?.toLowerCase().split(/[-_]/) || []
  if(parts[0]==='zh') return !mini && parts.some(v=>['hant','tw','hk','mo'].includes(v))?'zh-Hant':'zh-Hans'
  return Object.prototype.hasOwnProperty.call(languages,parts[0]) ? parts[0] : ''
}
const pref = 'stardust.lang'
function initial(){
  if (typeof window==='undefined') return 'zh-Hans'
  if(!mini) {
    const query=resolveLanguage(new URLSearchParams(location.search).get('lang'))
    if(query) return query
    try { const saved=resolveLanguage(localStorage.getItem(pref)); if(saved) return saved } catch {}
  }
  return (navigator.languages||[navigator.language]).map(resolveLanguage).find(Boolean) || (mini?'zh-Hans':'en')
}
export let locale = initial()
export function tr(key:string,n?:number) {
  const text = tables[locale]?.[key] ?? key
  return n===undefined ? text : text.replace('{n}',String(n))
}
// Localize only unedited fields belonging to the shipped collection.
export function sample<T extends Photo|Gift>(item:T):T {
  const id='id' in item ? item.id : item.type
  if ('id' in item && !item.src.endsWith('/photos/'+id+'.jpg')) return item
  const base:Partial<Photo>|undefined=originals[id as keyof typeof originals]
  if(!base) return item
  const copy={...item}
  if(item.title===base.title) copy.title=tr(item.title)
  if(item.text===base.text) copy.text=tr(item.text)
  if('place' in copy && copy.place===base.place) copy.place=tr(copy.place)
  return copy
}
export const wish=(s:string)=>s==='To the ones I love.' ? tr('致我爱的人。') : s
export function onLanguage(update:()=>void,signal:AbortSignal){
  update()
  window.addEventListener('stardust:locale',update,{signal})
}
export function languageMenu(group:HTMLElement,signal:AbortSignal,save?:(v:string)=>void){
  const holder=document.createElement('label')
  holder.className='language'
  holder.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18M5 6.5q7 3 14 0M5 17.5q7-3 14 0"/></svg>'
  const select=document.createElement('select')
  select.id='language'
  for(const [code,name] of Object.entries(languages)) select.add(new Option(name,code))
  select.onchange=()=>{
    locale=select.value
    if(save) save(locale)
    else if(!mini){
      try {localStorage.setItem(pref,locale)} catch {}
      try {
        const url=new URL(location.href)
        if(url.searchParams.has('lang')){url.searchParams.set('lang',locale);history.replaceState(history.state,'',url)}
      } catch {}
    }
    window.dispatchEvent(new Event('stardust:locale'))
    select.blur()
  }
  holder.append(select)
  group.append(holder)
  onLanguage(()=>{
    select.value=locale
    select.setAttribute('aria-label',tr('切换语言'))
    holder.title=tr('语言')+' · '+languages[locale]
    document.documentElement.lang=locale
    document.title=tr('圣诞星尘')
    group.setAttribute('aria-label',tr('互动控制'))
    document.getElementById('stage')?.setAttribute('aria-label',document.title+' · '+tr('拖动旋转，双击散开或聚拢，滚轮或双指缩放。'))
    document.querySelector('meta[name="description"]')?.setAttribute('content',document.title+' · '+tr('拖动旋转，双击散开或聚拢，滚轮或双指缩放。'))
  },signal)
}
export function restoreLanguage(code:string){
  locale=resolveLanguage(code)||locale
}

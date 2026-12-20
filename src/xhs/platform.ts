import { restoreLanguage } from '../i18n'

type Launch={miniToolEnv?:{buildVersion?:number|string}}
type Rect={top:number;bottom:number;width:number;height:number;right:number}
type Bridge={
  getLaunchOptions?:()=>Promise<Launch>
  getStorage?:(o:{key:string})=>Promise<{data:string}>
  setStorage?:(o:{key:string,data:string})=>Promise<{errMsg:string}>
  getWindowInfo?:()=>Promise<{windowHeight:number;safeArea:Rect;gestureArea?:Rect;menuButtons?:Partial<Record<'capsule'|'back'|'me'|'share',Rect>>}>
}
const xhs=(window as Window & {xhs?:{launchOptions?:Launch;miniTool?:Bridge}}).xhs
const api=xhs?.miniTool
let version=0
const failed=new Set<string>()
const prefix='noel.v1.'
export function persistent(){
  return version>=9460 && typeof api?.getStorage==='function' && typeof api?.setStorage==='function'
}
function timeout<T>(work:Promise<T>) {
  return new Promise<T>((ok,no)=>{
    const timer=setTimeout(()=>no(Error('timeout')),1600)
    work.then(value=>{clearTimeout(timer);ok(value)},err=>{clearTimeout(timer);no(err)})
  })
}
export async function read(key:string):Promise<unknown>{
  if(!persistent())return
  try{
    const {data}=await timeout(api!.getStorage!({key:prefix+key}))
    if(data===''||data===null)return
    if(typeof data!=='string')throw Error()
    return JSON.parse(data)
  }catch{ failed.add(key);return }
}
export function writable(key:string){return persistent()&&!failed.has(key)}
export async function write(key:string,value:unknown){
  if(!writable(key))return false
  try{
    const data=JSON.stringify(value)
    if(new Blob([data]).size>940000)return false
    const result=await timeout(api!.setStorage!({key:prefix+key,data}))
    return result?.errMsg==='setStorage:ok'
  }catch{return false}
}
async function safeArea(){
  if(version<9490 || typeof api?.getWindowInfo!=='function')return
  try{
    const info=await timeout(api.getWindowInfo())
    const m=info.menuButtons||{}
    const valid=(r?:Rect)=>!!r&&r.width>0&&r.height>0&&Number.isFinite(r.bottom)
    const all=valid(m.capsule)?[m.capsule]:[m.me,m.back,m.share].filter(valid)
    const css=document.documentElement.style
    css.setProperty('--top', Math.max(info.safeArea.top,...all.map(r=>r!.bottom))+8+'px')
    css.setProperty('--bottom', Math.max(12,info.windowHeight-info.safeArea.bottom+8)+'px')
    css.setProperty('--edge',Math.max(10,(info.gestureArea?.right||0)+4)+'px')
  }catch{ /* Keep CSS insets. */ }
}
function client(opts?:Launch){
  const raw=String(opts?.miniToolEnv?.buildVersion)
  return /^[1-9]\d{6,}$/.test(raw)&&Number.isSafeInteger(+raw)?Math.floor(+raw/1000):0
}
export async function platform(){
  version=client(xhs?.launchOptions)
  if(!version && typeof api?.getLaunchOptions==='function'){
    try{version=client(await timeout(api.getLaunchOptions()))}catch{}
  }
  void safeArea()
  window.addEventListener('resize',safeArea)
  const value=await read('lang')
  if(typeof value==='string')restoreLanguage(value)
}

export function clientVersion(){return version}

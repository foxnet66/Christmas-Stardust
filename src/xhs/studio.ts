import { say } from '../send/copy'
import photos from '../../public/photos/photos.json'
import gifts from '../../public/gifts/gifts.json'
import type { Settings,Photo,Gift } from '../studio/store'
import type { StudioActions } from '../studio'
import { locale,tr,sample,wish } from '../i18n'
import { read,write,writable } from './platform'

const copy=(zh:string,en:string)=>locale==='en'?en:zh
let opened:number[]=[]
let session:Settings|undefined
const defaults=():Settings=>({photos:photos.map(p=>({...p,src:'./photos/'+p.src})),gifts:gifts.map(g=>({...g} as Gift)),opened:[],name:'',blessing:'',music:''})
const fields=(a:unknown):a is string=>typeof a==='string'&&a.length<=5000
function valid(d:Settings){
  return !!d&&fields(d.name)&&fields(d.blessing)&&Array.isArray(d.photos)&&d.photos.length<=16&&
    d.photos.every(p=>p&&fields(p.id)&&fields(p.title)&&fields(p.place)&&fields(p.date)&&fields(p.text)&&
      Number.isInteger(p.style)&&p.style>=0&&p.style<=4&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&
      typeof p.src==='string'&&(/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(p.src)||photos.some(v=>p.src==='./photos/'+v.src)))&&
    Array.isArray(d.gifts)&&d.gifts.length===5&&d.gifts.every((g,i)=>g&&g.type===gifts[i].type&&fields(g.title)&&fields(g.text)&&g.src==='')
}
let corrupt=false
export async function loadSettings(){
  if(session)return session
  const [d,stars]=await Promise.all([read('album'),read('stars')])
  corrupt=d!==undefined&&!valid(d as Settings)
  const s=d&&!corrupt?d as Settings:defaults()
  opened=Array.isArray(stars)?stars.filter(i=>Number.isInteger(i)&&i>=0&&i<5):[]
  return session={...s,opened:[...opened],music:''}
}
let saving=Promise.resolve(true)
export function markOpened(i:number){
  if(!opened.includes(i))opened.push(i)
  saving=saving.then(()=>write('stars',opened))
  void saving.then(ok=>{
    if(!ok)window.dispatchEvent(new CustomEvent('noel:notice',{detail:copy('开启记录仅本次有效','Gift progress is for this session only')}))
  })
  return saving
}
export function releaseSettings(_data:Settings){}
async function resize(file:File){
  if(!/^image\//.test(file.type)||file.size>24000000)throw Error()
  const src=URL.createObjectURL(file)
  try{
    const im=new Image()
    await new Promise<void>((ok,no)=>{im.onload=()=>ok();im.onerror=no;im.src=src})
    const ratio=Math.min(1,720/Math.max(im.naturalWidth,im.naturalHeight))
    const c=document.createElement('canvas')
    c.width=Math.max(1,Math.round(im.naturalWidth*ratio))
    c.height=Math.max(1,Math.round(im.naturalHeight*ratio))
    const ctx=c.getContext('2d')!
    ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height)
    ctx.drawImage(im,0,0,c.width,c.height)
    const data=c.toDataURL('image/jpeg',.74)
    c.width=c.height=1
    if(!data.startsWith('data:image/jpeg;'))throw Error()
    return data
  }finally{URL.revokeObjectURL(src)}
}
function tag<K extends keyof HTMLElementTagNameMap>(kind:K,parent:HTMLElement,text=''){
  const el=document.createElement(kind)
  el.textContent=text
  parent.append(el)
  return el
}
export function openEditor(data:Settings,actions:StudioActions){
  const d:Settings={...data,photos:data.photos.map(p=>({...p})),gifts:data.gifts.map(g=>({...g}))}
  const root=tag('section',document.body)
  root.id='album'
  root.setAttribute('role','dialog')
  root.setAttribute('aria-modal','true')
  root.setAttribute('aria-label',tr('个性化设置'))
  const top=tag('header',root)
  const cancel=tag('button',top,tr('取消'))
  tag('strong',top,tr('个性化设置'))
  const save=tag('button',top,tr('保存'))
  const note=tag('small',root)
  note.setAttribute('role','status')
  const canSave=writable('album')&&!corrupt
  const hint=canSave?copy('仅在本机保存 · 照片将压缩','Saved locally · Photos are compressed'):copy('无法访问本机缓存，本次修改仅供预览','Storage unavailable. Session preview only.')
  note.textContent=hint
  const body=tag('div',root)
  function field(name:string,value:string,update:(v:string)=>void,limit=100){
    const label=tag('label',body,name)
    const input=limit>150?tag('textarea',label):tag('input',label)
    input.maxLength=limit
    input.value=value
    input.oninput=()=>update(input.value)
  }
  field(tr('收礼人'),d.name,v=>d.name=v,80)
  field(tr('星空中的祝福'),wish(d.blessing)||tr('致我爱的人。'),v=>d.blessing=v,360)
  tag('h3',body,tr('时光相框'))
  const upload=tag('label',body,tr('＋ 添加照片'))
  upload.className='add'
  const input=tag('input',upload)
  input.type='file';input.accept='image/*';input.multiple=true
  const list=tag('div',body)
  list.className='prints'
  const title=fieldPhoto(tr('标题'),'title')
  const memory=fieldPhoto(tr('回忆'),'text')
  function fieldPhoto(name:string,k:'title'|'text'){
    const label=tag('label',body,name)
    const entry=k==='title'?tag('input',label):tag('textarea',label)
    entry.maxLength=k==='title'?100:1000
    entry.oninput=()=>{if(selected)selected[k]=entry.value}
    return entry
  }
  const row=tag('section',body)
  const style=tag('select',row)
  style.setAttribute('aria-label',copy('相框','Frame'))
  ;['经典拍立得','香槟金拱门','欧式雕花黄铜','悬浮水晶','酒红丝绒'].forEach((v,i)=>style.add(new Option(tr(v),String(i))))
  let selected:Photo|undefined
  style.onchange=()=>{if(selected)selected.style=Number(style.value)}
  const remove=tag('button',row,tr('删除'))
  remove.onclick=()=>{d.photos=d.photos.filter(p=>p!==selected);draw()}
  function draw(p=d.photos[0]){
    selected=p
    list.textContent=''
    for(const photo of d.photos){
      const b=tag('button',list)
      const img=tag('img',b)
      img.alt=sample(photo).title||tr('照片')
      img.src=photo.src
      b.setAttribute('aria-pressed',String(photo===p))
      b.onclick=()=>{draw(photo);list.scrollLeft=b.offsetLeft-list.offsetLeft-8}
    }
    row.hidden=title.parentElement!.hidden=memory.parentElement!.hidden=!p
    if(p){
      const view=sample(p)
      title.value=view.title;memory.value=view.text;style.value=String(p.style)
    }
  }
  draw()
  const send=tag('button',top,say('saveSend'))
  let preview=!canSave
  if(preview)send.textContent=say('send')
  if(preview)save.textContent=copy('预览','Preview')
  const lock=(on:boolean)=>{send.disabled=save.disabled=input.disabled=cancel.disabled=on;body.style.pointerEvents=on?'none':''}
  input.onchange=async()=>{
    lock(true)
    let failed=0,first:Photo|undefined
    note.textContent=tr('正在读取照片…')
    for(const f of Array.from(input.files||[])){
      try{
        if(d.photos.length>=16) throw Error()
        const p={id:'local-'+Date.now()+'-'+d.photos.length,src:await resize(f),date:'',title:'',text:'',place:'',x:.5,y:.42,style:d.photos.length%5}
        if(new Blob([JSON.stringify(d)]).size+p.src.length>900000)throw Error()
        d.photos.unshift(p)
        first=p
      }catch{failed++}
    }
    input.value='';draw(first)
    list.scrollLeft=0
    note.textContent=failed?copy(failed+' 张未导入，请减少数量或改用小尺寸 JPEG',failed+' skipped. Try fewer or smaller JPEGs.'):hint
    lock(false)
  }
  tag('h3',body,tr('惊喜礼盒'))
  d.gifts.forEach((g,i)=>{
    const view=sample(g)
    field((i+1)+' · '+tr('卡片标题'),view.title,v=>g.title=v)
    field(tr('卡片文案'),view.text,v=>g.text=v,2000)
  })
  const reset=tag('button',body,copy('恢复示例照片','Restore sample photos'))
  reset.onclick=()=>{d.photos=defaults().photos;draw();note.textContent=copy('已换回示例相册，取消可撤销','Samples restored. Cancel to undo.')}
  cancel.onclick=()=>{root.remove();actions.cancel()}
  save.onclick=()=>finish(false)
  send.onclick=()=>finish(true)
  async function finish(sendNow:boolean){
    lock(true)
    if(!preview && !await write('album',d)){
      note.textContent=copy('未保存。可取消或仅本次预览。','Not saved. Cancel or preview for this session.')
      preview=true;send.textContent=say('send');save.textContent=copy('预览','Preview');lock(false);return
    }
    session=d
    root.remove()
    actions.preview(d,false,sendNow)
  }
  root.onkeydown=e=>{if(e.key==='Escape')cancel.click()}
}

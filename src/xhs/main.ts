import { send } from './send'
import { say } from '../send/copy'
import './compat'
import '../ui/style.css'
import { Experience } from '../keepsakes/experience'
import { Sound } from '../audio/score'
import { bindInput } from '../interactions/input'
import { Quality } from '../core/quality'
import { World } from '../scenes/world'
import { Compatibility } from '../scenes/compatibility'
import { languageMenu,onLanguage,tr,locale } from '../i18n'
import { svg } from '../ui/icons'
import { platform,write } from './platform'
import './style.css'

const group=document.getElementById('controls')!
const note=document.getElementById('notice')!
const boot=document.getElementById('boot')!
let timer=0
function toast(text:string){
  note.textContent=text
  note.className='live'
  clearTimeout(timer)
  timer=window.setTimeout(()=>note.className='',3600)
}
function start(flat=false):void{
  const stage=document.querySelector<HTMLCanvasElement>('#stage')!
  const sound=new Sound()
  const events=new AbortController(),signal=events.signal
  const quality=new Quality(true,(navigator.hardwareConcurrency||4)<=4)
  let gl:WebGL2RenderingContext|null=null
  try{if(!flat)gl=stage.getContext('webgl2',{alpha:false,antialias:false})}catch{}
  flat=!gl
  let player:World|Compatibility
  let bad=false
  try {
    player=gl?new World(stage,sound.cue):new Compatibility(stage,sound.cue)
    if(player instanceof World)player.renderer.debug.onShaderError=()=>{bad=true}
  } catch(e) {
    if(flat)throw e
    stage.replaceWith(stage.cloneNode())
    return start(true)
  }
  const seq=player.seq
  const buttons={} as Record<string,HTMLButtonElement>
  let muted=true,active=true,done=false,prev=0,raf=0,idle=0,slow=0,ready=false
  let release:(()=>void)|undefined
  function wake(){
    group.classList.remove('dim')
    clearTimeout(idle)
    idle=window.setTimeout(()=>group.classList.add('dim'),4600)
  }
  function icon(id:string,art:Parameters<typeof svg>[0],key:string){
    const b=buttons[id]
    b.innerHTML=svg(art)
    b.title=tr(key).split(' · ')[0]
    b.setAttribute('aria-label',b.title)
  }
  function morph(together:boolean){ icon('toggle',together?'field':'toggle',together?'散开 · S':'聚拢 · G') }
  function music(){
    icon('music',muted?'mute':'music',muted?'开启音乐 · M':'静音 · M')
    buttons.music.setAttribute('aria-pressed',String(!muted))
  }
  const ex=new Experience(stage,player,{group,toast,morph,handsOn:false,preview:{readingCard(){}}},sound,()=>{release?.();release=undefined})
  ex.sender=send
  const toggle=()=>{seq.set(!seq.target);morph(seq.target);player.idle=0}
  function controls(){
    if(!ex.busy&&!release)release=bindInput(stage,player,toggle,(x,y)=>ex.tap(x,y),(x,y)=>ex.point(x,y))
  }
  const actions:Record<string,()=>void>={
    toggle,
    music:async()=>{try{muted=!await sound.toggle();music()}catch{toast(tr('当前浏览器无法开启声音'))}},
    replay:()=>{player.replay();morph(true)},
    heart:()=>ready?ex.heart():toast(tr('正在载入相册，请稍候')),
    settings:()=>ex.edit(),send:()=>ex.send()
  }
  for(const id of Object.keys(actions)){
    const b=buttons[id]=document.createElement('button')
    b.id=id
    b.onclick=()=>{if(!ex.busy){actions[id]();b.blur();wake()}}
    group.append(b)
  }
  languageMenu(group,signal,async v=>{if(!await write('lang',v))toast(tr('仅本次有效'))})
  onLanguage(()=>{
    icon('send','send',say('send'));morph(seq.target);music();icon('replay','replay','重播 · R');icon('heart','heart','查看祝福');icon('settings','settings','个性化设置')
    toast(locale==='en'?'Drag to spin · Tap a gift twice · ♥ for a wish':'拖动旋转 · 点礼盒，再点一次拆开 · 点爱心看祝福')
  },signal)
  window.addEventListener('noel:notice',e=>toast((e as CustomEvent<string>).detail),{signal})
  window.addEventListener('pointerdown',wake,{signal,passive:true})
  function size(){
    const w=stage.clientWidth,h=stage.clientHeight
    if(w&&h)player.size(w,h,Math.min(devicePixelRatio||1,1.32,Math.sqrt(870000/w/h)),Math.min(quality.tier,1),true)
  }
  function pause(){
    active=false;cancelAnimationFrame(raf);prev=0;sound.pause(true)
  }
  function resume(){
    if(done||document.hidden)return
    cancelAnimationFrame(raf);active=true;prev=0;sound.pause(!!document.getElementById('send-panel'));size();raf=requestAnimationFrame(frame)
  }
  function stop(){
    done=true;pause();release?.();events.abort()
    ex.dispose();sound.dispose();player.dispose()
    clearTimeout(idle);group.textContent=''
  }
  function fallback(){
    if(done)return
    if(ex.busy&&!bad){slow=0;return}
    const next=stage.cloneNode() as HTMLCanvasElement
    next.removeAttribute('style')
    document.getElementById('album')?.remove()
    stop()
    stage.replaceWith(next)
    try{start(true);toast(locale==='en'?'Light mode enabled':'已切换为轻量模式')}catch{fail()}
  }
  function frame(t:number){
    if(!active||done)return
    if(bad&&!flat){fallback();return}
    const delta=prev?(t-prev)*.001:0
    prev=t
    if(document.getElementById('send-panel')){raf=requestAnimationFrame(frame);return}
    if(quality.sample(delta))size()
    const dt=Math.min(delta,.4)
    if(gl&&!seq.intro && quality.tier===0 && !ex.busy && delta>.075)slow+=dt
    else slow=Math.max(0,slow-dt*2)
    if(slow>4){fallback();return}
    try{
      ex.before(dt);player.frame(dt);ex.after(dt);controls();sound.tick()
    }catch{
      if(gl){bad=true;fallback()}else{pause();fail()}
      return
    }
    if(!boot.hidden)boot.hidden=true
    if(group.hidden)group.hidden=false
    raf=requestAnimationFrame(frame)
  }
  stage.addEventListener('webglcontextlost',e=>{e.preventDefault();bad=true;fallback()},{signal})
  document.addEventListener('visibilitychange',()=>document.hidden?pause():resume(),{signal})
  window.addEventListener('pagehide',e=>e.persisted?pause():stop(),{signal})
  window.addEventListener('pageshow',resume,{signal})
  window.addEventListener('resize',size,{signal})
  wake()
  size()
  void ex.load().then(()=>{ready=true}).catch(()=>toast(tr('相册载入失败，仍可欣赏星尘')))
  resume()
}
function fail(){boot.hidden=false;boot.textContent=tr('载入失败')}
void platform().then(()=>requestAnimationFrame(()=>{try{start()}catch{fail()}})).catch(fail)

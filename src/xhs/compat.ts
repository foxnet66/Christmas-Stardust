// Early WebViews ignore the signal listener option. Keep tear-down effective on replay.
const scope=window as unknown as Record<string,unknown>
if (!scope.globalThis) scope.globalThis=window
if (!Element.prototype.replaceChildren) Object.defineProperty(Element.prototype,'replaceChildren',{value:function(...nodes:Node[]){this.textContent='';this.append(...nodes)}})
if (!('inert' in HTMLElement.prototype)) Object.defineProperty(HTMLElement.prototype,'inert',{
  get(){return this.hasAttribute('inert')},
  set(v:boolean){if(v)this.setAttribute('inert','');else this.removeAttribute('inert')}
})
if(!scope.AbortController){
  scope.AbortController=class {
    signal=Object.assign(document.createDocumentFragment(),{aborted:false})
    abort(){this.signal.aborted=true;this.signal.dispatchEvent(new Event('abort'))}
  }
}
let detects=false
const probe=()=>{}
window.addEventListener('noel-test',probe,{get signal(){detects=true;return undefined}})
window.removeEventListener('noel-test',probe)
if(!detects){
  const add=EventTarget.prototype.addEventListener
  EventTarget.prototype.addEventListener=function(type,fn,opts){
    const s=typeof opts==='object'?opts?.signal:null
    if(s?.aborted)return
    add.call(this,type,fn,opts)
    if(s)add.call(s,'abort',()=>this.removeEventListener(type,fn,opts),{once:true})
  }
}
export {}

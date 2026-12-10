/* Build50: purely decorative wallpaper, independent of the keyboard-resized content viewport. */
(()=>{
'use strict';
const labels={
 '完整显示＋模糊补边':['Contain + blurred fill','完整顯示＋模糊補邊','全体表示＋ぼかし補完'],
 '拉伸铺满':['Stretch to fill','拉伸鋪滿','引き伸ばして全画面'],
 '补边模糊程度':['Fill blur','補邊模糊程度','補完ぼかし'],
 '衔接渐变范围':['Edge blend','銜接漸變範圍','境界のぼかし幅'],
 '补边不透明度':['Fill opacity','補邊不透明度','補完の不透明度']};
function label(t){const lang=globalThis.PublicLocale?.current?.()||document.documentElement.lang;const a=labels[t];return (a&&({en:a[0],'zh-TW':a[1],'zh-Hant':a[1],ja:a[2]}[lang]))||globalThis.PublicLocale?.t?.(t)||t}
const bounded=(v,min,max,d)=>v==null||!Number.isFinite(+v)?d:Math.max(min,Math.min(max,+v));
function dims(data){try{const b=Uint8Array.from(atob(data.slice(22,54)),c=>c.charCodeAt(0)),v=new DataView(b.buffer),w=v.getUint32(16),h=v.getUint32(20);if(w>0&&h>0&&w<=1024&&h<=1024)return {w,h}}catch{}return null}
function containRect(w,h,iw,ih,pos='center'){const r=Math.min(w/iw,h/ih),width=iw*r,height=ih*r;return {width,height,x:pos==='left'?0:pos==='right'?w-width:(w-width)/2,y:pos==='top'?0:pos==='bottom'?h-height:(h-height)/2}}
function mask(r,w,h,blend){const along=(size,first,last,axis)=>{const n=Math.min(blend,size/3);return n>0&&(first>.5||last>.5)?`linear-gradient(to ${axis},${first>.5?'transparent 0, black '+n+'px':'black 0'},${last>.5?'black '+(size-n)+'px, transparent 100%':'black 100%'})`:'none'};return w-r.width>.5?along(r.width,r.x,w-r.x-r.width,'right'):along(r.height,r.y,h-r.y-r.height,'bottom')}
function layers(parent,foreground){const fill=document.createElement('div'),fg=foreground||document.createElement('div');fill.className='fic-wallpaper-fill';fg.classList.add('fic-wallpaper-layer');parent.prepend(fill);if(!foreground)parent.append(fg);return {parent,fill,fg}}
function surface(){const e=document.createElement('div');e.className='fic-wallpaper';e.hidden=true;e.setAttribute('aria-hidden','true');return layers(e)}
const overlays=[...document.querySelectorAll('#fic-system-background,.fic-edge-strip')];const surfaces=[surface(),...overlays.map(()=>surface())];document.body.prepend(surfaces[0].parent);overlays.forEach((e,i)=>e.append(surfaces[i+1].parent));document.body.setAttribute('data-fic-wall-ready','');
let current,sourceDims,native=null,keyboard=false,lastW=0,lastH=0,lastMode=null,frame=0,revision=0,lastPaint='';
function viewport(){const w=Math.max(1,document.documentElement.clientWidth||innerWidth),h=Math.max(1,innerHeight),mode=document.documentElement.classList.contains('fic-immersive'),focused=document.activeElement?.matches('input,textarea,select,[contenteditable=true]');const visualSmall=window.visualViewport&&window.visualViewport.height<h*.8;const nativeGood=native&&Math.abs(native.w-w)<=Math.max(4,w*.025);const typing=keyboard||focused||visualSmall;
 // When native window metrics are present, they exclude neither the keyboard nor full-screen wallpaper space. On older systems retain the last non-IME geometry; a real width/orientation change starts a new geometry.
 if(nativeGood){lastW=w;lastH=Math.max(h,native.h);lastMode=mode;return {w,h:lastH}}
 if(Math.abs(w-lastW)>2||mode!==lastMode||!lastH){lastW=w;lastH=h;lastMode=mode}else if(!typing||h>lastH)lastH=h;
 return {w,h:lastH}}
function draw(pair,data,wh,image,preview=false){const {parent,fg,fill}=pair;if(!data||!image){parent.hidden=!preview;fill.hidden=true;return}parent.hidden=false;const {w,h}=wh,alpha=bounded(data.alpha,0,100,100)/100,blurred=data.fit==='contain-blur';const url='url("'+data.data+'")';fg.style.cssText='';fill.style.cssText='';fg.style.backgroundImage=url;fg.style.backgroundPosition=data.position||'center';fg.style.backgroundRepeat=data.fit==='repeat'?'repeat':'no-repeat';fg.style.backgroundSize=['repeat','original'].includes(data.fit)?'auto':data.fit==='stretch'?'100% 100%':blurred?'contain':data.fit;parent.style.setProperty('--fic-wall-alpha',String(alpha));if(preview)fg.style.opacity=String(alpha);fill.hidden=!blurred;if(!blurred)return;
 const r=containRect(w,h,image.w,image.h,data.position),blur=bounded(data.fillBlur,0,48,24),blend=bounded(data.fillBlend,0,60,20),fillAlpha=bounded(data.fillAlpha,0,100,100)/100;fg.style.inset='auto';fg.style.left=r.x+'px';fg.style.top=r.y+'px';fg.style.width=r.width+'px';fg.style.height=r.height+'px';fg.style.backgroundSize='100% 100%';fg.style.maskImage=mask(r,w,h,blend);fg.style.webkitMaskImage=fg.style.maskImage;
 // Only the backing image is filtered, clipped outside the foreground rectangle by normal compositing. Overscan avoids pale blur edges at the screen boundary.
 fill.style.inset=(-Math.ceil(blur*2))+'px';fill.style.backgroundImage=url;fill.style.backgroundPosition=data.position||'center';fill.style.filter=`blur(${blur}px)`;fill.style.opacity=String(fillAlpha*(preview?alpha:1));}
function update(){if(frame)return;frame=requestAnimationFrame(()=>{frame=0;const wh=viewport(),key=[wh.w,wh.h,revision].join(':');if(key===lastPaint)return;lastPaint=key;for(const pair of surfaces){pair.parent.style.setProperty('--fic-wall-w',wh.w+'px');pair.parent.style.setProperty('--fic-wall-h',wh.h+'px');draw(pair,current,wh,sourceDims)}})}
function set(data){revision++;current=data;sourceDims=data?dims(data.data):null;update()}
function nativeViewport(w,h,ime){if(typeof ime==='boolean')keyboard=ime;if(Number.isFinite(+w)&&+w>0&&Number.isFinite(+h)&&+h>0)native={w:+w,h:+h};else if(typeof ime==='boolean')native=null;update()}
const previewState=new WeakMap();const previewObserver=typeof ResizeObserver==='function'?new ResizeObserver(entries=>{for(const {target} of entries){if(!target.isConnected){previewObserver.unobserve(target);continue}const state=previewState.get(target);if(state)paintPreview(target,state.fg,state.data)}}):null;
function paintPreview(parent,fg,data){let fill=parent.querySelector('.fic-wallpaper-preview-fill');if(!fill){fill=document.createElement('div');fill.className='fic-wallpaper-fill fic-wallpaper-preview-fill';parent.prepend(fill);fg.classList.add('fic-wallpaper-preview-layer')}draw({parent,fg,fill},data,{w:parent.clientWidth||300,h:parent.clientHeight||90},dims(data.data),true)}
function preview(parent,fg,data){if(!previewState.has(parent))previewObserver?.observe(parent);previewState.set(parent,{fg,data});paintPreview(parent,fg,data);requestAnimationFrame(()=>{if(parent.isConnected)paintPreview(parent,fg,data)})}
for(const ev of ['resize','orientationchange','focusin','focusout','fic-system-insets'])window.addEventListener(ev,update,{passive:true});window.visualViewport?.addEventListener('resize',update);globalThis.FicWallpaper={set,nativeViewport,preview,label,containRect};update();
})();

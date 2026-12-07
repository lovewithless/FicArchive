/* Device-local work-list navigation only. No library/backup schema or network changes. */
const FicBrowsePosition=(()=>{
 const STORAGE='ficarchive.work-list-position.v1',LIMIT=48,MAX_CONTEXT=16384;
 const pages=new Set(['all','hidden','results','recent','missing','favorites','added','removed']);
 const clamp=(n,total)=>Math.max(1,Math.min(Math.max(1,total),Number.isSafeInteger(n)?n:1));
 const jump=(value,total,current)=>{const s=String(value).trim();if(!/^\d+$/.test(s))return current;const n=Number(s);return n>total?Math.max(1,total):clamp(n,total)};
 const offset=n=>Number.isFinite(n)?Math.max(0,n):0;
 function context(raw,keys){
  if(!raw||!pages.has(raw.page)||typeof raw.author!=='string'||raw.author.length>4096)return null;
  const facet=raw.facet;if(facet!==null&&(!Array.isArray(facet)||facet.length<2||facet.length>3||facet.some(x=>typeof x!=='string'||x.length>4096)))return null;
  const f=raw.filters;if(!f||typeof f!=='object'||Array.isArray(f))return null;
  const clean={};for(const k of [...new Set([...keys,'tagInputMode'])].sort()){const v=f[k];if(typeof v==='string'&&v.length<=8192&&v!=='')clean[k]=v;else if(typeof v==='number'&&Number.isFinite(v))clean[k]=String(v)}
  if(!clean.inc&&!clean.exc)delete clean.tagInputMode;
  const shelf=typeof raw.shelf==='string'&&raw.shelf.length<=4096?raw.shelf:'';const c={page:raw.page,author:raw.author,facet:facet&&[...facet],shelf,filters:clean};return JSON.stringify(c).length<=MAX_CONTEXT?c:null;
 }
 const key=c=>JSON.stringify(c);
 let records=new Map(),last=null,active=null,enabled=false,revision=0,pending=false,scrollTimer=null,forceReset=false;
 const current=()=>context({page,author:selectedAuthor,facet:selectedFacet,shelf:browseShelfId,filters},filterKeys);
 function persist(){if(!enabled)return;try{localStorage.setItem(STORAGE,JSON.stringify({v:1,last,records:[...records.values()]}))}catch{/* Storage denied/full: still works in this session. */}}
 function remember(c,n,y){if(!enabled||!c)return;const k=key(c);records.delete(k);records.set(k,{context:c,pageNum:n,scroll:offset(y)});while(records.size>LIMIT)records.delete(records.keys().next().value);last=k;persist()}
 function capture(){if(!active||pending||!enabled)return;remember(active.context,active.pageNum,window.scrollY)}
 function cancel(){revision++;pending=false;clearTimeout(scrollTimer);scrollTimer=null}
 function start(){
  if(enabled)return;enabled=true;
  try{const s=JSON.parse(localStorage.getItem(STORAGE)||'null');if(s?.v!==1||!Array.isArray(s.records))return;
   for(const r of s.records.slice(-LIMIT)){const c=context(r?.context,filterKeys);if(!c||!Number.isSafeInteger(r.pageNum)||r.pageNum<1)continue;records.set(key(c),{context:c,pageNum:r.pageNum,scroll:offset(r.scroll)})}
   const previous=records.get(s.last);if(!previous||previous.context.shelf&&!state.shelves.some(s=>s.id===previous.context.shelf&&!s.archived))return;last=s.last;
   ({page,author:selectedAuthor,facet:selectedFacet,shelf:browseShelfId,filters}=previous.context);filters={...filters};selectedFacet=selectedFacet&&[...selectedFacet];pageNum=previous.pageNum;
  }catch{/* Corrupt/legacy preference is ignored. */}
 }
 function leave(){capture();cancel();active=null;forceReset=false}
 function begin(total){
  const c=current(),k=c&&key(c),same=active&&k===active.key,prior=active,oldPending=pending;
  capture();cancel();let desired=0;
  if(!forceReset&&same&&pageNum===prior.pageNum)desired=oldPending?prior.scroll:window.scrollY;
  else if(!forceReset&&!same&&k&&records.has(k)){const r=records.get(k);pageNum=r.pageNum;desired=r.scroll}
  forceReset=false;const valid=clamp(pageNum,total);if(valid!==pageNum)desired=0;pageNum=valid;
  active=c?{context:c,key:k,pageNum,scroll:desired}:null;pending=!!active;return desired;
 }
 function finish(){
  if(!active)return;const token=revision,a=active;remember(a.context,a.pageNum,a.scroll);
  // Existing navigation handlers scroll to top synchronously after render; restore after those handlers and layout.
  requestAnimationFrame(()=>requestAnimationFrame(()=>{if(token!==revision||active!==a)return;window.scrollTo(0,a.scroll);pending=false;capture()}));
 }
 function reset(){forceReset=true}
 function labels(){const lang=globalThis.PublicLocale?.current?.()||'zh-CN';return ({'zh-CN':['输入页码','跳转','取消','上一页','下一页','跳至第','页','分页导航','跳至第 {n} 页'],'zh-TW':['輸入頁碼','跳轉','取消','上一頁','下一頁','跳至第','頁','分頁導覽','跳至第 {n} 頁'],en:['Page number','Go','Cancel','Previous page','Next page','Page','pages','Pagination','Go to page {n}'],ja:['ページ番号','移動','キャンセル','前のページ','次のページ','ページ','ページ','ページ移動','{n} ページへ移動']})[lang]||['Page number','Go','Cancel','Previous page','Next page','Page','pages','Pagination','Go to page {n}']}
 function numbers(n,total){return [...new Set([1,n-1,n,n+1,total].filter(x=>x>=1&&x<=total))].sort((a,b)=>a-b)}
 function markup(n,total,pos){const [label,go,cancel,prev,next,lead,tail,nav,to]=labels();let last=0;const links=numbers(n,total).map(v=>{const gap=last&&v-last>1?`<button type="button" class="fic-page-gap" data-fic-edit aria-label="${label}" title="${label}">…</button>`:'';last=v;return gap+`<button type="button" class="fic-page-link${v===n?' fic-page-current':''}" ${v===n?`aria-current="page" data-fic-edit aria-label="${n} / ${total} · ${label}" title="${label}"`:`data-fic-page="${v}" aria-label="${to.replace('{n}',v)}"`}>${v}</button>`}).join('');return `<nav class="pager fic-pager fic-pager-${pos}" data-fic-pager="${pos}" aria-label="${nav}"><div class="fic-page-links"><button type="button" class="fic-page-arrow" data-fic-page="${n-1}" aria-label="${prev}" title="${prev}" ${n===1?'disabled':''}>‹</button>${links}<button type="button" class="fic-page-arrow" data-fic-page="${n+1}" aria-label="${next}" title="${next}" ${n===total?'disabled':''}>›</button></div><form class="fic-page-jump" hidden><label for="fic-page-number-${pos}">${lead}</label><input id="fic-page-number-${pos}" type="text" inputmode="numeric" enterkeyhint="go" autocomplete="off" maxlength="12" value="${n}" aria-label="${label}"><span class="fic-page-total">/ ${total} ${tail}</span><button type="submit">${go}</button><button type="button" data-fic-cancel>${cancel}</button></form></nav>`}
 function bind(total){const navs=[...document.querySelectorAll('[data-fic-pager]')];function close(nav,focus=false){nav.querySelector('.fic-page-jump').hidden=true;nav.querySelector('.fic-page-links').hidden=false;if(focus)nav.querySelector('.fic-page-current').focus({preventScroll:true})}function go(n){if(n===pageNum){navs.forEach(nav=>close(nav));return}pageNum=n;reset();renderLibrary();window.scrollTo(0,0)}for(const nav of navs){const form=nav.querySelector('.fic-page-jump'),links=nav.querySelector('.fic-page-links'),input=form.querySelector('input');for(const b of links.querySelectorAll('[data-fic-page]'))b.onclick=()=>go(clamp(Number(b.dataset.ficPage),total));for(const b of links.querySelectorAll('[data-fic-edit]'))b.onclick=()=>{navs.forEach(other=>close(other));links.hidden=true;form.hidden=false;input.value=String(pageNum);input.removeAttribute('aria-invalid');input.focus();input.select()};form.onsubmit=e=>{e.preventDefault();const v=input.value.trim();if(!/^\d+$/.test(v)){input.setAttribute('aria-invalid','true');input.focus();return}go(jump(v,total,pageNum))};input.oninput=()=>input.removeAttribute('aria-invalid');form.querySelector('[data-fic-cancel]').onclick=()=>close(nav,true);form.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();close(nav,true)}})}}
 window.addEventListener('scroll',()=>{if(!active||pending||!enabled)return;clearTimeout(scrollTimer);scrollTimer=setTimeout(()=>{scrollTimer=null;capture()},120)},{passive:true});
 window.addEventListener('pagehide',capture);document.addEventListener('visibilitychange',()=>{if(document.hidden)capture()});
 return {start,leave,begin,finish,reset,markup,bind,clamp,jump,context,numbers};
})();

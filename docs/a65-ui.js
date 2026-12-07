/* A6.5: lightweight, local-only filtering and manual ordering. No storage schema changes. */
(()=>{
 const D=FicArchiveDomain,C=A62Core,make=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!=null)el.textContent=text;return el};
 const button=(text,fn)=>{const b=make('button','quiet',text);b.type='button';b.onclick=fn;return b};
 globalThis.ficA65FacetField=(label,id,options,value='')=>{
  const normalize=xs=>xs.map(x=>Array.isArray(x)?{v:x[0],l:x[1]}:{v:x,l:x});
  facetSearchOptions.set(id,typeof options==='function'?()=>D.withReadSnapshot(()=>normalize(options())):normalize(options));
  return `<div class="field a65-facet"><label for="a65-query-${E(id)}">${E(PublicLocale.t(label))}</label><input type="hidden" id="${E(id)}" value="${E(value||'')}"><div data-a65-single="${E(id)}" data-label="${E(PublicLocale.t(label))}"></div></div>`;
 };
 let lastForm=null;
 const aliasNames=new Map();
 function prepareAliases(){aliasNames.clear();for(const g of arr(state.settings.tagAliases))for(const t of arr(g.tags)){const k=C.key(t);aliasNames.set(k,[...(aliasNames.get(k)||[]),g.name]);}}
 function pairEntries(){const d=new Map(D.allPairDirectory(state.works).map(x=>[x.key,{v:x.key,l:x.label,raw:[]}])) ;for(const p of commonPairs()){const row=d.get(p.key)||{v:p.key,l:p.label,raw:[]};row.raw.push(p.label);d.set(p.key,row)}for(const w of state.works){if(w.hidden)continue;for(const t of arr(workMeta(w).relationships)){const row=d.get(D.pairingFilterKey(t));if(row&&!row.raw.includes(t))row.raw.push(t)}}return [...d.values()]}
 function searchable(entries,dict,id){return entries.map(({v,l,raw=[]})=>{
  const lookup=t=>dict?.lookup(t,true)||A2TranslationCore.defaults.get(t)||'';
  const parts=id==='mainPair'?String(l).split(/\s*\/\s*|\s*&\s*/).map(lookup):[];
  const rawZh=raw.map(lookup).filter(Boolean);const cp=id==='mainPair'?globalThis.ficA66CPName?.(v,l,true):'';const zh=(cp&&C.key(cp)!==C.key(l)?cp:'')||lookup(l)||lookup(v)||rawZh[0]||(parts.length>1&&parts.every(Boolean)?parts.join('/'):''), aliases=aliasNames.get(C.key(l))||aliasNames.get(C.key(v))||[];
  return {v,l,zh:C.key(zh)!==C.key(l)?zh:'',keys:[v,l,zh,...parts,...raw,...rawZh,...aliases,...raw.flatMap(t=>aliasNames.get(C.key(t))||[])].map(C.key).filter(Boolean)};
 });}
 function matches(entries,q){
  const key=C.key(q),limit=30,groups=[[],[],[]];
  if(!key)return [];
  for(const entry of entries){
   const score=entry.keys.some(v=>v===key)?0:entry.keys.some(v=>v.startsWith(key))?1:entry.keys.some(v=>v.includes(key))?2:-1;
   if(score>=0&&groups[score].length<limit)groups[score].push(entry);
   if(groups[0].length===limit)break;
  }
  return groups.flat().slice(0,limit);
 }
 function suggestionIndex(entries,id,dictionary){
  let load;
  return ()=>load??=Promise.resolve().then(async()=>{
   const source=entries();
   return searchable(source,await dictionary(),id);
  });
 }
 function mount(host,id,getIndex,multi){if(host.dataset.a65Mounted)return;host.dataset.a65Mounted='yes';const target=$(id),label=host.dataset.label||({inc:'包含标签',exc:'排除标签'}[id]);let index=null,active=-1,results=[],loading=false;
  const input=make('input','a65-query');input.type='search';input.id='a65-query-'+id;input.autocomplete='off';input.placeholder=id==='pair'?PublicLocale.t('搜索配对（中/英）'):multi?PublicLocale.t('搜索标签（中/英）'):PublicLocale.format('搜索{0}（中/英）',PublicLocale.t(label));input.setAttribute('aria-label',PublicLocale.format("搜索{0}",(PublicLocale.t(label))));input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');input.setAttribute('aria-controls','a65-results-'+id);input.setAttribute('aria-expanded','false');
  const choice=make('div','a65-choice'),list=make('div','a65-results');list.id='a65-results-'+id;list.setAttribute('role','listbox');list.hidden=true;host.append(choice,input,list);
  function hide(){list.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');active=-1;}
  function showSelected(){choice.replaceChildren();const value=target.value;if(multi){const values=D.tagLines(value,'lines');choice.hidden=!values.length;input.hidden=false;if(values.length&&!index)load();for(const raw of values){const item=index?.find(r=>r.v===raw),chip=make('span','a712-tag-chip'),name=make('span','',item?.zh||raw);chip.title=raw;const clear=button('×',()=>{target.value=D.tagLines(target.value,'lines').filter(x=>x!==raw).join('\n');showSelected();input.focus()});clear.setAttribute('aria-label',PublicLocale.format("移除 {0}",(raw)));chip.append(name,clear);choice.append(chip)}return}if(!value){choice.hidden=true;input.hidden=false;return}const item=index?.find(r=>r.v===value)||{v:value,l:value};if(!index)load();const text=make('span','grow',item.zh||item.l);if(item.zh)text.append(make('small','',item.l));const clear=button('×',()=>{target.value='';input.value='';showSelected();input.focus()});clear.setAttribute('aria-label',PublicLocale.format("清除{0}",(label)));choice.append(text,clear);choice.hidden=false;input.hidden=true;hide()}
  function select(item){if(multi){target.value=[...new Set([...D.tagLines(target.value,'lines'),item.v])].join('\n')}else target.value=item.v;input.value='';hide();showSelected();}
  function load(){
   if(index||loading)return;
   loading=true;
   getIndex().then(data=>{
    if(!host.isConnected)return;
    index=data;showSelected();
    if(document.activeElement===input)draw();
   }).catch(()=>{
    if(!host.isConnected)return;
    index=[];
    if(document.activeElement===input)draw();
   });
  }
  function draw(){if(!host.isConnected||!input.value.trim()||input.hidden){hide();return}
   if(!index){
    load();results=[];list.replaceChildren(make('small','muted',PublicLocale.t('正在读取本地候选…')));
    list.hidden=false;input.setAttribute('aria-expanded','true');return;
   }
   const selected=multi?new Set(D.tagLines(target.value,'lines')):null;results=matches(multi?index.filter(x=>!selected.has(x.v)):index,input.value);active=-1;list.replaceChildren();input.removeAttribute('aria-activedescendant');for(const [i,item] of results.entries()){const b=button('',()=>select(item));b.id='a65-result-'+id+'-'+i;b.setAttribute('role','option');b.setAttribute('aria-selected','false');b.append(make('span','',item.zh||item.l));if(item.zh)b.append(make('small','',item.l));b.addEventListener('mousedown',e=>e.preventDefault());list.append(b)}if(multi){const raw=input.value.trim();if(!D.tagLines(target.value,'lines').includes(raw)&&!results.some(x=>C.key(x.v)===C.key(raw))){const b=button(PublicLocale.format("使用输入的标签：{0}",(raw)),()=>select({v:raw}));b.classList.add('a712-literal');b.addEventListener('mousedown',e=>e.preventDefault());list.append(b)}}if(!results.length&&!multi)list.append(make('small','muted',PublicLocale.t('没有匹配项')));list.hidden=false;input.setAttribute('aria-expanded','true');}
  input.addEventListener('input',draw);input.addEventListener('focus',draw);input.addEventListener('keydown',e=>{if(e.key==='Escape'){hide();return}if(e.isComposing||e.keyCode===229)return;if(e.key==='Enter'&&multi&&!index){e.preventDefault();load();return}if(e.key==='Enter'&&multi&&input.value.trim()&&!results.length){e.preventDefault();select({v:input.value.trim()});return}if(list.hidden||!results.length)return;if(e.key==='Enter'){e.preventDefault();select(results[active<0?0:active]);return}if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const down=e.key==='ArrowDown';active=active<0?(down?0:results.length-1):(active+(down?1:results.length-1))%results.length;for(const [i,b] of [...list.querySelectorAll('button')].entries())b.setAttribute('aria-selected',String(i===active));const b=list.children[active];input.setAttribute('aria-activedescendant',b.id);b.scrollIntoView({block:'nearest'})}});host.addEventListener('focusout',()=>setTimeout(()=>{if(!host.contains(document.activeElement))hide()},120));showSelected();
 }
 globalThis.ficA65BindFilters=()=>{
  const form=$('filterform'),adv=$('adv');
  if(!form||!adv||!adv.open||lastForm===form)return;
  lastForm=form;prepareAliases();
  let dictionary;
  const getDictionary=()=>dictionary??=Promise.resolve().then(()=>globalThis.ficA63TagDictionary?.()).catch(()=>null);
  for(const host of form.querySelectorAll('[data-a65-single]')){
   const id=host.dataset.a65Single,entries=facetSearchOptions.get(id)||[];
   const index=suggestionIndex(()=>id==='mainPair'?D.withReadSnapshot(pairEntries):typeof entries==='function'?entries():entries,id,getDictionary);
   mount(host,id,index,false);
  }
  const tagIndex=suggestionIndex(()=>{
   D.withReadSnapshot(buildTagCatalogue);
   return (tagSearchIndex||[]).map(x=>({v:x.value,l:x.value}));
  },'tags',getDictionary);
  for(const host of form.querySelectorAll('[data-a65-tag]'))mount(host,host.dataset.a65Tag,tagIndex,true);
 };
 // Deferred fields still require their original hidden values; opening the section mounts search widgets.
 let sortOpen=false;
 const oldLibrary=renderLibrary;renderLibrary=function(){const r=oldLibrary(),form=$('filterform');if(!form)return r;const adv=$('adv'),sort=form.querySelector('.quick-sort'),shortcuts=document.querySelector('.a64-shelf-shortcuts');if(sort&&adv){const group=make('details','a65-search-more');group.open=sortOpen||adv.open;const sum=make('summary','', PublicLocale.t('排序与筛选'));const status=make('small','muted',filters.sort?$('sort')?.selectedOptions[0]?.textContent||'':'');sum.append(status);group.append(sum);sort.before(group);group.append(sort,adv);if(shortcuts)group.append(shortcuts);group.addEventListener('toggle',()=>{if(group.isConnected)sortOpen=group.open});if(adv.open)ficA65BindFilters();
   // Reuse the existing bottom handlers; no duplicate ids or separate filter drafts.
   const save=$('saveShelf'),bottom=save?.parentElement,apply=bottom?.querySelector('button[type=submit]');
   if(apply&&save&&shortcuts&&shortcuts.children.length>=2){
    const originals=[apply,save,shortcuts.children[0],shortcuts.children[1]],top=make('div','fic-filter-actions fic-filter-actions-top');
    bottom.classList.add('fic-filter-actions','fic-filter-actions-bottom');shortcuts.classList.add('fic-filter-actions','fic-filter-shortcuts');
    for(const original of originals){const copy=original.cloneNode(true);copy.removeAttribute('id');copy.type='button';copy.onclick=()=>{if(original===apply)form.requestSubmit(apply);else original.click()};top.append(copy)}
    adv.querySelector('summary').after(top);
   }
  }
  const cards=document.querySelector('.cards');const isWant=selectedFacet?.[0]==='reading'&&selectedFacet?.[1]==='想读'&&!selectedAuthor&&!filters.sort&&!bulkMode;
  // Manual sorting is safe only when the visible list isn't filtered. Page-local moves retain positions outside the page.
  const narrowed=filterKeys.some(k=>!['sort','direction','mode','pairScope','languageMode'].includes(k)&&!!filters[k]);
  if(isWant&&cards&&!narrowed&&cards.children.length>1){cards.before(make('p','muted tiny a65-drag-hint',PublicLocale.t('长按卡片可调整顺序')));ficA65Drag(cards,'.work',async(from,to,original)=>{const ids=original.map(x=>x.dataset.a65Work);if(!ids[from]||!ids[to])return;try{await localStateEdit(next=>{const order=D.wantReadOrder(next.works),positions=ids.map(id=>order.findIndex(w=>w.id===id));if(positions.some(i=>i<0)||positions.some((p,i)=>i>0&&p!==positions[i-1]+1))throw Error(PublicLocale.t('列表顺序已变化，请重新尝试'));const chosen=positions.map(i=>order[i]);chosen.splice(to,0,chosen.splice(from,1)[0]);positions.forEach((p,i)=>order[p]=chosen[i]);order.forEach((w,i)=>w.wantReadRank=i+1)});render();notify(PublicLocale.t('想读顺序已保存'))}catch(e){render();notify(PublicLocale.format("顺序未保存：{0}",(e.message)),true)}})}else if(isWant&&narrowed&&cards)cards.before(make('p','muted tiny',PublicLocale.t('清除筛选后可长按卡片调整顺序')));
  if(filters.originalStatus){const chip=form.querySelector('.a65-legacy-filter')||make('p','muted tiny a65-legacy-filter',PublicLocale.t('已保留旧书架的原作状态条件；可通过筛选标签清除。'));if(!chip.isConnected)form.append(chip)}return r;
 };
 // Maintain access to old private tags and hidden records, without extra top-level menu entries.
 const oldHealth=renderHealth;renderHealth=async function(){await oldHealth();if(page!=='health')return;const details=make('details','panel a65-recovery');details.append(make('summary','',PublicLocale.t('已有数据维护')));details.append(make('p','muted tiny',PublicLocale.t('保留旧的作品自定义 Tag 和隐藏记录；不会自动删除或取消隐藏。')),button(PublicLocale.t('管理作品自定义 Tag'),()=>navigate('aliases')),button(PublicLocale.t('旧标签别名维护'),()=>navigate('legacyAliases')),button(PublicLocale.t('恢复已隐藏作品'),()=>navigate('hidden')));$('view').append(details)};
 // Long-press sorter: touch handling preserves ordinary scroll before activation; mouse works too.
 // Draft-only ordering for the editors. Persistent work ordering is committed atomically by the caller.
 const bindings=new WeakMap();let current=null,suppress=null;
 const excluded='button,input,select,textarea,a,summary,[contenteditable],.facet-tag,.tag,.full-summary,.summary';
 const getPoint=e=>e.changedTouches?.[0]||e;
 function cleanup(g,commit){if(current!==g)return;clearTimeout(g.timer);cancelAnimationFrame(g.raf||0);document.removeEventListener('touchmove',move,true);document.removeEventListener('touchend',end,true);document.removeEventListener('touchcancel',cancel,true);document.removeEventListener('mousemove',move,true);document.removeEventListener('mouseup',end,true);window.removeEventListener('blur',cancel);g.ghost?.remove();g.row.classList.remove('a65-dragging');document.body.classList.remove('a65-drag-active');current=null;if(!g.active)return;const now=[...g.host.children].filter(x=>x.matches(g.selector));const to=now.indexOf(g.row);suppress={host:g.host,until:Date.now()+450};if(!commit||!g.host.isConnected||to<0){if(g.host.isConnected)g.host.append(...g.original);return}if(g.from===to)return;if(g.onReorder){g.host.append(...g.original);void g.onReorder(g.from,to,g.original)}}
 function cancel(){if(current)cleanup(current,false)}
 function ghostPosition(g){if(g.ghost)g.ghost.style.top=Math.max(2,Math.min(innerHeight-g.ghost.offsetHeight-2,g.y-g.ghostOffset))+'px'}
 function place(g){ghostPosition(g);if(!g.host.isConnected){cleanup(g,false);return}const rows=[...g.host.children].filter(x=>x.matches(g.selector)&&x!==g.row);const target=rows.find(x=>{const r=x.getBoundingClientRect();return g.y>=r.top&&g.y<=r.bottom});if(!target)return;const rect=target.getBoundingClientRect();const children=[...g.host.children];const from=children.indexOf(g.row),to=children.indexOf(target);if(from<to&&g.y>rect.top+rect.height/2)target.after(g.row);else if(from>to&&g.y<rect.top+rect.height/2)target.before(g.row);}
 function tick(g){if(current!==g||!g.active)return;if(!g.host.isConnected){cleanup(g,false);return}const dialog=g.host.closest('dialog');const scroll=g.host.closest('.a66-cp-body')||dialog||document.scrollingElement;const rect=dialog?scroll.getBoundingClientRect():{top:0,bottom:innerHeight};const edge=56;let dy=g.y<rect.top+edge?-12:g.y>rect.bottom-edge?12:0;if(dy){scroll.scrollTop+=dy;place(g)}g.raf=requestAnimationFrame(()=>tick(g));}
 function move(e){const g=current;if(!g)return;if(e.touches&&e.touches.length!==1){cleanup(g,false);return}const p=getPoint(e);g.y=p.clientY;g.x=p.clientX;if(!g.active){if(Math.hypot(g.x-g.startX,g.y-g.startY)>9)cleanup(g,false);return}if(e.cancelable)e.preventDefault();place(g);}
 function end(e){const g=current;if(!g)return;if(g.active&&e.cancelable)e.preventDefault();cleanup(g,true)}
 document.addEventListener('pointerdown',()=>{suppress=null},true);
 document.addEventListener('click',e=>{
  if(e.detail>0&&suppress&&Date.now()<suppress.until&&suppress.host.contains(e.target)){
   e.preventDefault();e.stopImmediatePropagation();suppress=null;
  }
 },true);
 document.addEventListener('contextmenu',e=>{if(current?.active){e.preventDefault();e.stopImmediatePropagation()}},true);
 globalThis.ficA65Drag=(host,selector,onReorder)=>{if(!host)return;bindings.set(host,{selector,onReorder});for(const row of host.querySelectorAll(':scope > '+selector)){row.classList.add('a65-sortable');row.tabIndex=0;row.setAttribute('aria-description','长按拖动调整顺序；键盘可用 Alt 加方向键')}
  if(host.dataset.a65DragBound)return;host.dataset.a65DragBound='yes';
  const start=e=>{if(current||e.button>0||e.touches&&e.touches.length!==1||e.target.closest(excluded))return;const cfg=bindings.get(host),row=e.target.closest(cfg.selector);if(!row||row.parentElement!==host)return;const original=[...host.children].filter(x=>x.matches(cfg.selector));if(original.length<2)return;const p=getPoint(e),g={...cfg,host,row,original,from:original.indexOf(row),x:p.clientX,y:p.clientY,startX:p.clientX,startY:p.clientY,active:false};current=g;g.timer=setTimeout(()=>{if(current!==g||!row.isConnected){cleanup(g,false);return}g.active=true;const rect=row.getBoundingClientRect();const ghost=row.cloneNode(true);ghost.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));ghost.removeAttribute('id');ghost.inert=true;ghost.setAttribute('aria-hidden','true');ghost.classList.add('a65-drag-ghost');ghost.style.width=Math.min(rect.width,innerWidth-4)+'px';ghost.style.left=Math.max(2,rect.left)+'px';g.ghost=ghost;g.ghostOffset=Math.min(g.startY-rect.top,65);const layer=row.closest('dialog')||document.body;layer.append(ghost);ghostPosition(g);row.classList.add('a65-dragging');document.body.classList.add('a65-drag-active');try{navigator.vibrate?.(15)}catch{}tick(g)},480);document.addEventListener('touchmove',move,{capture:true,passive:false});document.addEventListener('touchend',end,{capture:true,passive:false});document.addEventListener('touchcancel',cancel,true);document.addEventListener('mousemove',move,true);document.addEventListener('mouseup',end,true);window.addEventListener('blur',cancel)};
  host.addEventListener('touchstart',start,{passive:true});host.addEventListener('mousedown',e=>{if(e.sourceCapabilities?.firesTouchEvents)return;start(e)});host.addEventListener('keydown',e=>{if(!e.altKey||!['ArrowUp','ArrowDown'].includes(e.key)||e.target.closest(excluded))return;const cfg=bindings.get(host),row=e.target.closest(cfg.selector),original=[...host.children].filter(x=>x.matches(cfg.selector)),from=original.indexOf(row),to=from+(e.key==='ArrowUp'?-1:1);if(from<0||to<0||to>=original.length)return;e.preventDefault();if(cfg.onReorder)void cfg.onReorder(from,to,original);else{if(to<from)original[to].before(row);else original[to].after(row);row.focus()}})
 };
})();

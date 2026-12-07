/* A6.4 display and workflow improvements. Existing records and native interfaces are untouched. */
(()=>{
 const C=A62Core,D=FicArchiveDomain;
 const make=(tag,cls,txt)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(txt!=null)el.textContent=txt;return el};
 function button(txt,fn){const b=make('button','',txt);b.type='button';b.onclick=fn;return b}
 function foldButton(el,kind){let b=el.nextElementSibling;if(b?.dataset.a64Fold===kind)return b;b=button(PublicLocale.t('展开'),()=>{el.dataset.a64Expanded=el.dataset.a64Expanded==='yes'?'no':'yes';apply(C.prefs(state.settings.a62Display))});b.className='quiet a64-fold';b.dataset.a64Fold=kind;el.after(b);return b}
 const tagOrder=new WeakMap();
 function apply(p){
  const brand=document.querySelector('.brandbar .brand'),name=p.brandTitle||'Fic Archive';
  if(brand&&brand.textContent!==name){brand.textContent=name;brand.setAttribute('aria-label',name+PublicLocale.t(' · 返回全部作品'))}
  const selected=new Set(p.tagFoldEnabled?p.foldedTagCategories||[]:[]),measured=[];
  for(const group of document.querySelectorAll('.work [data-a64-group]')){
   const tags=[...group.querySelectorAll(':scope > .facet-tag')];
   const original=tagOrder.get(group)||tags;
   const enabled=selected.has(group.dataset.a64Group)&&tags.length>1;
   const expanded=enabled&&group.dataset.a64Expanded==='yes';
   const ordered=enabled&&!expanded&&p.highlightPriority!==false
    ? [...original.filter(t=>t.dataset.a62Color),...original.filter(t=>!t.dataset.a62Color)] : original;
   if(enabled)tagOrder.set(group,original);else tagOrder.delete(group);
   group.classList.toggle('a64-measure-group',enabled);
   for(const tag of tags)tag.classList.remove('a64-fold-hidden');
   if(ordered.some((tag,i)=>tag!==tags[i]))group.append(...ordered);
   if(!enabled){
    if(group.nextElementSibling?.dataset.a64Fold==='tags')group.nextElementSibling.hidden=true;
    delete group.dataset.a64Expanded;
   }else if(expanded){
    const b=foldButton(group,'tags');
    if(b.textContent!==PublicLocale.t('收起 Tags'))b.textContent=PublicLocale.t('收起 Tags');
    b.setAttribute('aria-expanded','true');b.hidden=false;
   }else measured.push({group,tags:ordered});
  }
  // Read the laid-out rows together before changing visibility, so each category uses one shared layout pass.
  const limit=p.tagLines||3;
  for(const entry of measured){
   const positions=entry.tags.map(tag=>tag.getBoundingClientRect().top);
   let row=0,last=-Infinity;
   entry.hidden=positions.findIndex(y=>{
    if(y>last+2){last=y;row++}
    return row>limit;
   });
  }
  for(const {group,tags,hidden} of measured){
   if(hidden<0){
    if(group.nextElementSibling?.dataset.a64Fold==='tags')group.nextElementSibling.hidden=true;
    continue;
   }
   for(const tag of tags.slice(hidden))tag.classList.add('a64-fold-hidden');
   const b=foldButton(group,'tags'),label='展开 Tags · '+(tags.length-hidden)+' 个';
   if(b.textContent!==label)b.textContent=label;
   b.setAttribute('aria-expanded','false');b.hidden=false;
  }
 }
 globalThis.ficA64Apply=apply;
 let resizePending=false;window.addEventListener('resize',()=>{if(!resizePending){resizePending=true;requestAnimationFrame(()=>{resizePending=false;apply(C.prefs(state.settings.a62Display))})}});
 // Saved filters already use durable intelligent shelves; expose direct navigation without another schema.
 const oldLibrary=renderLibrary;renderLibrary=function(){const r=oldLibrary();const search=document.querySelector('.library-search');if(search){const line=make('div','row a64-shelf-shortcuts');line.append(button(PublicLocale.t('常用筛选 / 智能书架'),()=>navigate('shelves')),button(PublicLocale.t('保存当前筛选'),()=>{const adv=$('adv');if(adv)adv.open=true;$('saveShelf')?.click()}));const shelves=state.shelves.filter(s=>!s.archived).slice(0,6);for(const s of shelves){const b=button(s.name,()=>{});b.dataset.shelf=s.id;line.append(b)}search.append(line)}return r};
 // A6.5 uses the original alias editor directly; no redundant hub.
 // The original duplicate review and reversible snapshot transaction remain authoritative.
 const oldDuplicates=renderDuplicates;renderDuplicates=function(){oldDuplicates();const panel=make('section','panel');panel.append(make('h3','',PublicLocale.t('同一原作 ID · 跨作品记录')),make('p','muted tiny',PublicLocale.t('只列出可靠的相同 AO3 ID；逐对预览合并并核对冲突，不自动修改文件。')));const groups=new Map();for(const w of state.works){if(w.demo||w.versions.some(v=>v.identityConflict))continue;const ids=LocalAssociation.ids(w);if(w.versions.some(v=>v.demo||v.aoId&&!ids.includes(v.aoId)))continue;if(ids.length!==1)continue;const list=groups.get(ids[0])||[];list.push(w);groups.set(ids[0],list)}let count=0;for(const [id,ws] of groups){if(ws.length<2)continue;count++;if(count>30)continue;const row=make('div','listrow');row.append(make('strong','', 'AO3 '+id));const keep=ws[0];for(const w of ws.slice(1)){if(state.settings.duplicateReviews?.[D.reviewKey([keep,w])]==='distinct')continue;const sub=make('div','row');sub.append(make('span','grow',workMeta(w).title+' → '+workMeta(keep).title),button(PublicLocale.t('预览安全合并'),()=>openAssociation(keep.id,w.id)));row.append(sub)}panel.append(row)}if(!count)panel.append(make('p','muted tiny',PublicLocale.t('暂无相同 ID 的独立记录')));else if(count>30)panel.append(make('p','muted tiny',PublicLocale.t('本页最多显示 30 组，处理后刷新继续核对。')));$('view').prepend(panel)};
 function historyPanel(){return D.withReadSnapshot(renderHistoryPanel)}
 function renderHistoryPanel(){const panel=make('section','panel a64-import-history');panel.append(make('h3','',PublicLocale.t('导入历史')));const jobs=(state.jobs||[]).filter(j=>j.type==='import').slice().sort((a,b)=>b.updated-a.updated);if(!jobs.length){panel.append(make('p','muted tiny',PublicLocale.t('暂无已保存的导入记录')));return panel}const groups=D.authorDirectory(state.works),favorite=new Map(groups.filter(g=>D.authorRecord(g,groups,state.authors).favorite).map(g=>[g.key,g]));const workMap=new Map(state.works.map(w=>[w.id,w]));let latest=jobs[0],favoriteIds=new Set();for(const id of latest.newWorkIds||[]){const w=workMap.get(id);if(w&&D.authorEntries(w).some(a=>favorite.has(a.key)))favoriteIds.add(id)}if(favoriteIds.size)panel.append(make('p','notice','最近一次导入：收藏作者新增 '+favoriteIds.size+' 部作品（展开查看）'));const outer=make('details');outer.append(make('summary','',PublicLocale.t('查看导入记录')));for(const j of jobs.slice(0,50)){const row=make('details','listrow');row.append(make('summary','',new Date(j.updated).toLocaleString()+' · '+(j.state==='complete'?'完成':j.state==='paused'?'已暂停':'上次记录尚未确认完成')));row.append(make('p','tiny','处理 '+(j.done||0)+' / '+(j.total||0)+' · 保存 '+(j.saved||0)+' · 重复 '+(j.duplicates||0)+' · 失败 '+(j.failed||0)+' · 跳过 '+(j.skipped||0)));const found=new Map();for(const id of j.newWorkIds||[]){const w=workMap.get(id);if(!w)continue;for(const a of D.authorEntries(w)){if(favorite.has(a.key)){const ids=found.get(a.key)||new Set();ids.add(id);found.set(a.key,ids)}}}for(const [k,ids] of found){const line=make('div','row');line.append(make('span','grow','收藏作者：'+favorite.get(k).names[0]+' · 新入库 '+ids.size+' 部'));const link=button(PublicLocale.t('查看作者'),()=>{});link.dataset.author=k;line.append(link);row.append(line)}if(j.errors?.length){const e=make('details');e.append(make('summary','',PublicLocale.t('失败文件与原因')));for(const err of j.errors)e.append(make('p','tiny a64-path',PublicLocale.importError(String(err))));const zipErrors=j.errors.filter(err=>/\.zip[/:：]/i.test(err));
  if(zipErrors.length<j.errors.length)e.append(button(PublicLocale.t('重新选择失败文件'),()=>{
   notify(PublicLocale.t('请按上面的完整路径重新选择文件。'));
   $('view').querySelector('[data-a4-action=pick],[data-pick=files]')?.click();
  }));
  if(zipErrors.length)e.append(button(PublicLocale.t('重新选择失败 ZIP'),()=>{
   notify(PublicLocale.t('请重新选择修复后的 ZIP，已入库作品会按指纹识别。'));
   $('view').querySelector('[data-pick=zip]')?.click();
  }));row.append(e)}outer.append(row)}if(jobs.length>50)outer.append(make('p','tiny muted',PublicLocale.t('显示最近 50 次导入，历史记录未删除。')));panel.append(outer);return panel}
 const oldImport=renderImport;renderImport=function(){oldImport();if(!queue?.running&&!scanning)$('view').append(historyPanel())};
})();

/* A7.1.3 private finish: UI grouping and safe draft navigation. */
(()=>{
 const relevant=()=>page==='beauty'||page==='settings';
 const dirty=()=>[...$('view').querySelectorAll('*')].some(x=>typeof x.a713Dirty==='function'&&x.a713Dirty());
 globalThis.ficA713ConfirmLeave=()=>!dirty()||confirm(PublicLocale.t('有未保存的美化或显示设置。放弃未保存的修改？'));
 let force=false;const originalRender=render;
 render=function(){const view=$('view');if(!force&&relevant()&&view.dataset.a713RenderedPage===page&&dirty())return;const result=originalRender();view.dataset.a713RenderedPage=page;return result};
 globalThis.ficA713ForceRender=()=>{const prior=force;force=true;try{return render()}finally{force=prior}};
 const old=navigate;navigate=function(p){if(relevant()&&!ficA713ConfirmLeave())return;const prior=force;force=true;try{return old(p)}finally{force=prior}};
 const oldBack=globalThis.ficA51Back;globalThis.ficA51Back=()=>{if(relevant()&&!document.querySelector('dialog[open]')&&!document.body.classList.contains('nav-open')&&!editBusy&&!bulkRunning&&!backupBusy&&!queue?.running&&!scanning&&!ficA713ConfirmLeave())return true;return oldBack()};
 // Facet and translation shortcuts can change pages without calling navigate().
 window.addEventListener('click',event=>{
  if(relevant()&&event.target.closest('#nav button[data-facet],#nav button[data-translation-results]')&&!ficA713ConfirmLeave()){
   event.preventDefault();
   event.stopImmediatePropagation();
  }
 },true);
 window.addEventListener('beforeunload',e=>{if(relevant()&&dirty()){e.preventDefault();e.returnValue=''}});
})();

/* Confirm pending main CPs by explicit user choice, never by tag order or display translation. */
(()=>{
 const D=FicArchiveDomain;
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n};
 const btn=(text,fn,cls)=>{const b=el('button',text,cls);b.type='button';b.onclick=fn;return b};
 $('dialog').addEventListener('cancel',event=>{
  if(bulkRunning&&$('a713-cp-progress'))event.preventDefault();
 });
 const pendingPage=()=>selectedFacet?.[0]==='mainPair'&&selectedFacet[1]===':unconfirmed';
 const candidates=D.pendingPairOptions;
 const signature=w=>JSON.stringify([arr(workMeta(w).relationships),candidates(w).map(p=>[p.key,p.label])]);
 function makePlan(rows,choose){return rows.flatMap(r=>{const k=choose(r),p=r.options.find(x=>x.key===k);return p?[{id:r.id,key:p.key,label:p.label,signature:r.signature,title:r.title}]:[]})}
 function open(ids){
  try{assertEditAvailable();if(editBusy||bulkRunning||backupBusy)throw Error(PublicLocale.t('请先完成当前操作'));
   const wanted=new Set(ids),rows=D.withReadSnapshot(()=>state.works.filter(w=>wanted.has(w.id)).map(w=>({id:w.id,title:workMeta(w).title||'未命名',options:candidates(w),signature:signature(w)})));
   if(!rows.length)throw Error(PublicLocale.t('请先选择待确认作品'));
   const groups=new Map(),catalogue=new Map();for(const r of rows){const key=JSON.stringify(r.options.map(p=>p.key));r.group=key;if(!groups.has(key))groups.set(key,{key,options:r.options,rows:[]});groups.get(key).rows.push(r);for(const p of r.options){if(!catalogue.has(p.key))catalogue.set(p.key,{...p,count:0});catalogue.get(p.key).count++}}
   const ordered=[...groups.values()].filter(g=>g.options.length).sort((a,b)=>b.rows.length-a.rows.length);const sorted=[...catalogue.values()].sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label));
   const display=p=>{const name=globalThis.ficA66CPName?.(p.key,p.label,true)||p.label;return name===p.label?name:name+' · '+p.label};
   const searchIndex=new Map(sorted.map(p=>[p.key,norm(display(p)+' '+p.key)]));
   const picks=new Map();let choice='',mode='one',groupPage=0,previewPage=0,plan=[];const size=20;
   dialog(PublicLocale.markup`<div class="row"><h2 class="grow">批量确认主 CP</h2><button id="a713-cp-close">取消</button></div><p>已选 ${wanted.size} 部。仅确认原配对中明确存在且由你选中的主 CP；未匹配、未选择或已变化的作品保持原状。</p><p class="muted tiny">仅修改私人主 CP 分类，不修改原始标签、版本或文件。建议先备份；逐部确认写入，失败时停止。</p><div id="a713-cp-edit"><label for="a713-cp-mode">确认方式</label><select id="a713-cp-mode"><option value="one">统一指定主 CP</option><option value="groups">按候选 CP 分组确认</option></select><div id="a713-cp-choice"></div><p id="a713-cp-count" role="status"></p><button class="primary" id="a713-cp-preview">核对确认清单</button></div><div id="a713-cp-review" hidden></div><p id="a713-cp-progress" role="status" aria-live="polite"></p>`);
   const d=$('dialog'),host=$('a713-cp-choice'),edit=$('a713-cp-edit'),review=$('a713-cp-review'),count=$('a713-cp-count'),close=$('a713-cp-close'),modeInput=$('a713-cp-mode'),progress=$('a713-cp-progress');
   const refresh=()=>{plan=makePlan(rows,r=>mode==='one'?choice:picks.get(r.group));count.textContent=PublicLocale.phrase`可确认 ${plan.length} 部 · 跳过 ${wanted.size-plan.length} 部`;$('a713-cp-preview').disabled=!plan.length};
   function one(){host.replaceChildren();const query=el('input');query.type='search';query.placeholder=PublicLocale.t('搜索中文或英文配对');query.setAttribute('aria-label',PublicLocale.t('搜索候选主 CP'));const chosen=el('p','');const list=el('div',null,'a713-cp-list');host.append(query,chosen,list);const draw=()=>{chosen.textContent=choice?PublicLocale.t('已选：')+display(catalogue.get(choice)):PublicLocale.t('未选择主 CP');list.replaceChildren();const q=norm(query.value),hits=sorted.filter(p=>!q||searchIndex.get(p.key).includes(q));for(const p of hits.slice(0,30)){const b=btn(display(p)+' · '+p.count+PublicLocale.t(' 部'),()=>{choice=p.key;draw();refresh()});b.setAttribute('aria-pressed',String(choice===p.key));list.append(b)}if(hits.length>30)list.append(el('small',PublicLocale.format("还有 {0} 项，输入关键词查找",(hits.length-30)),'muted'));if(!hits.length)list.append(el('p',PublicLocale.t('没有匹配的候选主 CP'),'muted'))};query.oninput=draw;draw()}
   function grouped(){host.replaceChildren();const max=Math.max(1,Math.ceil(ordered.length/size));groupPage=Math.min(groupPage,max-1);host.append(el('p',PublicLocale.t('仅对已明确选择主 CP 的候选组确认，其余组跳过。'),'muted tiny'));for(const g of ordered.slice(groupPage*size,(groupPage+1)*size)){const row=el('div',null,'a713-cp-group');row.append(el('strong',g.rows.length+PublicLocale.t(' 部 · 候选 ')+g.options.length+PublicLocale.t(' 项')));const select=el('select');select.setAttribute('aria-label',PublicLocale.t('为候选组选择主 CP'));select.add(new Option(PublicLocale.t('暂不确认'),''));for(const p of g.options)select.add(new Option(display(p),p.key));select.value=picks.get(g.key)||'';select.onchange=()=>{picks.set(g.key,select.value);refresh()};const detail=el('details');detail.append(el('summary',PublicLocale.t('查看本组作品')));detail.ontoggle=()=>{if(detail.open&&detail.children.length===1){for(const r of g.rows.slice(0,30))detail.append(el('p',r.title,'tiny'));if(g.rows.length>30)detail.append(el('p',PublicLocale.format("其余 {0} 部在确认清单中逐页核对。",(g.rows.length-30)),'muted tiny'))}};row.append(select,detail);host.append(row)}const prev=btn(PublicLocale.t('上一组页'),()=>{groupPage--;grouped()}),next=btn(PublicLocale.t('下一组页'),()=>{groupPage++;grouped()});prev.disabled=groupPage===0;next.disabled=groupPage+1>=max;const nav=el('div',null,'row');nav.append(prev,el('small',`${groupPage+1} / ${max}`),next);host.append(nav)}
   modeInput.onchange=()=>{mode=modeInput.value;mode==='one'?one():grouped();refresh()};close.onclick=()=>{if(!bulkRunning)d.close()};one();refresh();
   $('a713-cp-preview').onclick=()=>{if(!plan.length)return;edit.hidden=true;review.hidden=false;previewPage=0;review.replaceChildren();review.append(el('strong',PublicLocale.phrase`确认 ${plan.length} 部 · 跳过 ${wanted.size-plan.length} 部`));const listing=el('div',null,'a713-cp-list'),pager=el('div',null,'row');const pg=el('small');const prev=btn(PublicLocale.t('上一页'),()=>{previewPage--;draw()}),next=btn(PublicLocale.t('下一页'),()=>{previewPage++;draw()});function draw(){listing.replaceChildren(...plan.slice(previewPage*size,(previewPage+1)*size).map(r=>el('p',r.title+' · '+display(catalogue.get(r.key)),'listrow tiny')));const max=Math.ceil(plan.length/size);pg.textContent=`${previewPage+1} / ${max}`;prev.disabled=previewPage===0;next.disabled=previewPage+1>=max}pager.append(prev,pg,next);const back=btn(PublicLocale.t('返回修改'),()=>{review.hidden=true;edit.hidden=false});const stop=btn(PublicLocale.t('停止后续写入'),()=>{bulkStop=true;stop.disabled=true});stop.disabled=true;const go=btn(PublicLocale.t('确认主 CP'),async()=>{if(bulkRunning)return;try{assertEditAvailable();if(editBusy||backupBusy)throw Error(PublicLocale.t('请先完成当前操作'));const confirmed=plan.slice();let saved=0,skipped=0,uncertain=0,attempted=0,error='';bulkRunning=true;bulkStop=false;editBusy=true;close.disabled=back.disabled=go.disabled=true;stop.disabled=false;const describe=()=>PublicLocale.format('已保存 {0} · 已变化/跳过 {1} · 写入未确认 {2} · 未处理 {3}',saved,skipped+wanted.size-confirmed.length,uncertain,confirmed.length-attempted);progress.textContent=describe();try{const byId=new Map(state.works.map(w=>[w.id,w]));for(const r of confirmed){if(bulkStop)break;assertEditAvailable();attempted++;const w=byId.get(r.id);if(!w||!state.works.includes(w)||signature(w)!==r.signature||!candidates(w).some(p=>p.key===r.key)){skipped++;progress.textContent=describe();continue}const patch=D.classificationPatch(w,{mainPair:r.label});const next={...w,...patch};try{await save({work:next});Object.assign(w,next);saved++}catch(e){uncertain++;error=e.message;break}progress.textContent=describe();if(attempted%10===0)await new Promise(r=>setTimeout(r,0))}}catch(e){error=e.message}finally{bulkRunning=false;editBusy=false;stop.disabled=true;close.disabled=false;close.textContent=PublicLocale.t('完成，关闭');progress.textContent=describe()+(bulkStop?PublicLocale.t(' · 已停止'):'')+(error?PublicLocale.t(' · 已暂停：')+error+PublicLocale.t('；请核对后重试'):'');bulkSelected.clear();render();notify(progress.textContent,!!error)}}catch(e){progress.textContent=e.message}},'primary');review.append(listing,pager,back,go,stop);draw()};
  }catch(e){notify(e.message,true)}
 }
 const original=bindBulkToolbar;
 bindBulkToolbar=function(works){original(works);if(!bulkMode||!pendingPage())return;const host=$('view').querySelector('.a712-bulk-tools');if(!host)return;const b=btn(PublicLocale.t('批量确认主 CP'),()=>open([...bulkSelected]),'primary a713-cp-bulk');b.id='a713-bulk-confirm-cp';host.prepend(b);const sync=()=>b.disabled=!bulkSelected.size;for(const node of [$('bulkpage'),$('bulkall'),$('bulkclear')])node?.addEventListener('click',sync);for(const node of $('view').querySelectorAll('[data-bulk-select]'))node.addEventListener('change',sync);sync()};
 globalThis.ficA713PendingCP=Object.freeze({candidates,makePlan});
})();

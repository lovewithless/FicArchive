/* L7a: explicit, conservative work regrouping. Only portable metadata changes. */
const LocalAssociation=(()=>{
 const clone=structuredClone, equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b), uniq=a=>[...new Set(a)], rows=p=>p.records.filter(r=>r.collection==='works'), key=(c,id)=>JSON.stringify([c,id]);
 const fail=m=>{throw Error(m)};
 function work(p,id){const r=rows(p).find(x=>x.id===id);if(!r||r.value.demo)fail('作品不存在或属于演示数据');return r.value}
 function known(v){return !v.identityConflict&&typeof v.aoId==='string'&&/^\d+$/.test(v.aoId)?v.aoId:''}
 function ids(w){return uniq(w.versions.map(known).filter(Boolean))}
 function verify(w){if(w.versions.some(v=>v.demo||v.identityConflict||v.aoId&&!known(v)))fail('存在待核验的原作身份，请先修正元数据')}
 function mergeFields(a,b,choices=null,conflicts=null){const out=clone(a);const skip=new Set(['id','versions','associationReview','added','lastViewed','customTags','priorityTranslationRank','wantReadRank']);const defaults={status:'未读',translation:'未知',ending:'未知',originalStatus:'未知',note:''};const flags=new Set(['favorite','loved','reread']);
  function pick(path,x,y,message){const id=JSON.stringify(path);if(conflicts){conflicts.push({id,path,local:clone(x),incoming:clone(y)});return clone(x)}if(choices&&Object.hasOwn(choices,id)&&['local','incoming'].includes(choices[id]))return clone(choices[id]==='local'?x:y);fail(message)}
  const selectable=new Set(['note','status','translation','ending','originalStatus','hidden','seriesOverride','mainPairOverride']);
  for(const k of new Set([...Object.keys(a),...Object.keys(b)])){
   if(skip.has(k))continue;const x=a[k],y=b[k];if(equal(x,y)||y===undefined)continue;if(x===undefined){out[k]=clone(y);continue}
   if(flags.has(k)&&typeof x==='boolean'&&typeof y==='boolean'){out[k]=x||y;continue}
   if(Object.hasOwn(defaults,k)){if(y===defaults[k])continue;if(x===defaults[k]){out[k]=clone(y);continue}}
   if(k==='override'&&x&&y&&!Array.isArray(x)&&!Array.isArray(y)&&typeof x==='object'&&typeof y==='object'){for(const f of Object.keys(y)){if(Object.hasOwn(x,f)&&!equal(x[f],y[f]))out.override[f]=pick(['override',f],x[f],y[f],'人工元数据冲突：'+f);else out.override[f]=clone(y[f])}continue}
   if(selectable.has(k)){out[k]=pick([k],x,y,'作品级字段冲突：'+k+'；请先在作品详情核对并统一，未修改任何数据');continue}
   fail('作品级字段冲突：'+k+'；请先在作品详情核对并统一，未修改任何数据');
  }
  const ranks=[a.priorityTranslationRank,b.priorityTranslationRank].filter(n=>Number.isSafeInteger(n)&&n>0);if(ranks.length)out.priorityTranslationRank=Math.min(...ranks);else if(Object.hasOwn(a,'priorityTranslationRank')||Object.hasOwn(b,'priorityTranslationRank'))out.priorityTranslationRank=null;
  const readRanks=[a,b].filter(w=>w.status==='想读').map(w=>w.wantReadRank).filter(n=>Number.isSafeInteger(n)&&n>0);if(out.status==='想读'&&readRanks.length)out.wantReadRank=Math.min(...readRanks);else if(Object.hasOwn(a,'wantReadRank')||Object.hasOwn(b,'wantReadRank'))out.wantReadRank=null;
  out.customTags=uniq([...(a.customTags||[]),...(b.customTags||[])]);for(const [k,fn] of [['added',Math.min],['lastViewed',Math.max]]){const values=[a[k],b[k]].filter(Number.isFinite);if(values.length)out[k]=fn(...values)}
  out.versions=[...clone(a.versions),...clone(b.versions)];return out;
 }
 function merge(p,keep,remove,choices=null,conflicts=null){LocalBackup.validate(p);if(keep===remove)fail('请选择两部不同作品');const a=work(p,keep),b=work(p,remove);verify(a);verify(b);const evidence=uniq([...ids(a),...ids(b)]);if(evidence.length>1)fail('原作 AO3 ID 不同，不允许合并');const reviews=[[a,remove],[b,keep]].filter(([w])=>w.associationReview);const resolvedDriveReview=reviews.length>0&&reviews.every(([w,other])=>w.associationReview.reason==='changed-drive-file'&&w.associationReview.candidateIds?.length===1&&w.associationReview.candidateIds[0]===other);if(reviews.length&&!resolvedDriveReview){if(!evidence.length||[...a.versions,...b.versions].some(v=>known(v)!==evidence[0]))fail('仍存在未核实的关联冲突');}
  const next=clone(p),merged=mergeFields(a,b,choices,conflicts);if(resolvedDriveReview||evidence.length&&merged.versions.every(v=>known(v)===evidence[0]))delete merged.associationReview;
  for(const r of next.records){if(r.collection==='settings'){const reviews=r.value.duplicateReviews;if(reviews){for(const [k,decision] of Object.entries(reviews)){let group;try{group=JSON.parse(k)}catch{continue}if(!Array.isArray(group))continue;if(group.includes(keep)&&group.includes(remove)&&decision==='distinct')fail('曾标记为不同作品，请先撤销该核对标记');if(group.includes(remove))delete reviews[k]}}}
   if(r.collection==='authors'&&Array.isArray(r.value.representativeIds))r.value.representativeIds=uniq(r.value.representativeIds.map(x=>x===remove?keep:x));
   if(r.collection==='works'&&r.id!==keep&&r.id!==remove&&r.value.associationReview&&Array.isArray(r.value.associationReview.candidateIds))r.value.associationReview.candidateIds=uniq(r.value.associationReview.candidateIds.map(x=>x===remove?keep:x));
  }
  if(merged.associationReview?.candidateIds)merged.associationReview.candidateIds=uniq(merged.associationReview.candidateIds.filter(x=>x!==keep&&x!==remove));
  next.records=next.records.filter(r=>!(r.collection==='works'&&r.id===remove)).map(r=>r.collection==='works'&&r.id===keep?{...r,value:merged}:r);next.deleted=uniq([...(next.deleted||[]),key('works',remove)]).sort();LocalBackup.validate(next);return next;
 }
 function split(p,id,ao,newId,now=Date.now()){LocalBackup.validate(p);const original=work(p,id);verify(original);if(!/^\d+$/.test(ao)||typeof newId!=='string'||!newId||rows(p).some(r=>r.id===newId)||(p.deleted||[]).includes(key('works',newId)))fail('拆分目标无效或 ID 已使用');if(ids(original).length<2||original.versions.some(v=>!known(v)))fail('只能按明确且不同的原作 ID 拆分；未知身份需先核对');const moved=original.versions.filter(v=>known(v)===ao),left=original.versions.filter(v=>known(v)!==ao);if(!moved.length||!left.length)fail('请选择一个原作 ID，且至少保留一个版本');if(rows(p).some(r=>r.id!==id&&ids(r.value).includes(ao)))fail('该原作已存在于其他作品，请先核对关联');const next=clone(p),old=next.records.find(r=>r.collection==='works'&&r.id===id).value;old.versions=clone(left);if(ids(old).length===1&&old.associationReview?.reason==='ambiguous-work')delete old.associationReview;
  // Keep work-level edits and author representative references on original record.
  const fresh={id:newId,versions:clone(moved),added:now,status:'未读',translation:'未知',ending:'未知',customTags:[]};next.records.push({collection:'works',id:newId,value:fresh});LocalBackup.validate(next);return next;
 }
 // Move one explicitly selected file, without modifying the extracted identity or its hash.
 // Keep both work records and their personal fields. Never create duplicate known AO3 owners.
 function move(p,source,hash,destination,newId,now=Date.now()){
  LocalBackup.validate(p);const a=work(p,source);verify(a);
  if(typeof hash!=='string'||!(/^[a-f0-9]{64}$/.test(hash)))fail('请选择有效的文件指纹');
  const chosen=a.versions.find(v=>v.hash===hash);if(!chosen)fail('文件版本不存在');
  const left=a.versions.filter(v=>v.hash!==hash);if(!left.length)fail('原作品必须保留至少一个版本；整体合并请使用合并功能');
  if(destination===source)fail('请选择另一部作品');
  const b=destination?work(p,destination):null;if(b)verify(b);
  const destId=b?destination:newId;
  if(!b&&(typeof destId!=='string'||!destId||rows(p).some(r=>r.id===destId)||(p.deleted||[]).includes(key('works',destId))))fail('新作品 ID 无效或已使用');
  const into=[...(b?.versions||[]),chosen], targetIds=uniq(into.map(known).filter(Boolean));
  if(targetIds.length>1)fail('目标作品存在不同原作 AO3 ID，不允许移动');
  if(targetIds.some(ao=>left.some(v=>known(v)===ao)||rows(p).some(r=>r.id!==source&&r.id!==destId&&ids(r.value).includes(ao))))fail('移动后同一已知原作 ID 仍会分布在多个作品；请先核对或按原作 ID 整组拆分');
  if(b)for(const r of p.records.filter(r=>r.collection==='settings'))for(const [k,decision] of Object.entries(r.value.duplicateReviews||{})){
   let group;try{group=JSON.parse(k)}catch{continue}if(Array.isArray(group)&&group.includes(source)&&group.includes(destId)&&decision==='distinct')fail('曾标记为不同作品，请先撤销该核对标记');
  }
  const next=clone(p),old=work(next,source);old.versions=clone(left);
  if(b)work(next,destId).versions=clone(into);
  else next.records.push({collection:'works',id:destId,value:{id:destId,versions:clone(into),added:now,status:'未读',translation:'未知',ending:'未知',customTags:[]}});
  // Reviews that depend on prior file ownership are deliberately retained for manual review.
  // Exact fingerprint lookup in the import/Drive path now finds the new owner.
  LocalBackup.validate(next);return next;
 }
 function mergePlan(p,keep,remove){const conflicts=[];merge(p,keep,remove,null,conflicts);return conflicts}
 function mergeSelected(p,keep,remove,choices){const conflicts=mergePlan(p,keep,remove);if(!choices||Object.keys(choices).length!==conflicts.length||conflicts.some(c=>!Object.hasOwn(choices,c.id)||!['local','incoming'].includes(choices[c.id])))fail('请逐项完成冲突选择');return merge(p,keep,remove,choices)}
 // Plan a bounded atomic batch; exact AO3 identity and known file roles are mandatory.
 function exactTranslationBatch(p,limit=30){
  LocalBackup.validate(p);if(!Number.isInteger(limit)||limit<1||limit>30)fail('批量预览范围无效');
  const all=rows(p).map(r=>r.value),originals=new Map();
  for(const w of all){if(w.demo||w.associationReview||!w.versions.some(v=>v.kind==='original')||w.versions.some(v=>!known(v)||v.demo)||ids(w).length!==1)continue;const id=ids(w)[0];if(!originals.has(id))originals.set(id,[]);originals.get(id).push(w)}
  const items=[],skipped=[];let next=p;
  for(const w of all){if(w.demo||!w.versions.length||!w.versions.every(v=>['translation','proofread'].includes(v.kind)&&known(v)&&!v.demo)||ids(w).length!==1)continue;
   const ao=ids(w)[0],targets=originals.get(ao)||[];
   // Never choose among multiple original owners, even if one has an unresolved review.
   const owners=all.filter(a=>!a.demo&&a.versions.some(v=>v.kind==='original'&&known(v)===ao));
   if(targets.length!==1||owners.length!==1){if(owners.length)skipped.push({id:w.id,reason:'原版归属需核对'});continue}
   const target=targets[0];if(items.length>=limit)break;
   try{const conflicts=mergePlan(next,target.id,w.id);if(conflicts.length){skipped.push({id:w.id,reason:'个人信息冲突'});continue}next=merge(next,target.id,w.id);items.push({keep:target.id,remove:w.id,ao,title:target.versions.find(v=>v.kind==='original').title,translation:w.versions[0].title})}catch(e){skipped.push({id:w.id,reason:e.message})}
  }
  return {result:next,items,skipped};
 }
 // R6: preview type repair and exact association in a single reversible snapshot.
 function inventoryRepair(p,domain){LocalBackup.validate(p);const next=clone(p),changes=[];for(const r of rows(next)){const w=r.value;if(w.demo||w.associationReview||ids(w).length>1)continue;for(const v of w.versions){const evidence=domain.chineseEditionEvidence(v);if(!evidence||v.demo||v.identityConflict)continue;changes.push({id:w.id,hash:v.hash,title:v.filename||v.title,evidence});v.kindBeforeRepair=v.kind;v.kind='translation';v.kindEvidence=evidence;}}const batch=exactTranslationBatch(next);LocalBackup.validate(batch.result);return {...batch,changes};}
 // Weak evidence is never automatic. Explicitly selected unique candidates, atomic preview.
 function selectedCandidateBatch(p,domain,selected){LocalBackup.validate(p);const all=rows(p).map(r=>r.value),reviews=p.records.find(r=>r.collection==='settings')?.value.duplicateReviews||{},candidates=domain.translationCandidates(all,reviews);let next=p,items=[],skipped=[];if(!Array.isArray(selected)||selected.length>30||new Set(selected).size!==selected.length)fail('选择范围无效');for(const id of selected){const hits=candidates.get(id)||[];if(hits.length!==1){skipped.push({id,reason:'候选不唯一'});continue}const w=all.find(x=>x.id===id),target=hits[0].work;try{if(!w||!w.versions.every(v=>['translation','proofread'].includes(v.kind)))fail('版本类型需先核对');if(mergePlan(next,target.id,id).length)fail('个人信息冲突');next=merge(next,target.id,id);items.push({keep:target.id,remove:id,title:domain.workMeta(target).title,evidence:hits[0].evidence})}catch(e){skipped.push({id,reason:e.message})}}return {result:next,items,skipped};}
 function crossFormatBatch(p,limit=30){LocalBackup.validate(p);if(!Number.isInteger(limit)||limit<1||limit>30)fail('批量预览范围无效');const groups=new Map(),items=[],skipped=[];let next=p;for(const {value:w} of rows(p)){if(w.demo||w.versions.some(v=>!known(v)||v.demo)||ids(w).length!==1)continue;const id=ids(w)[0];if(!groups.has(id))groups.set(id,[]);groups.get(id).push(w)}for(const [ao,group] of groups){if(group.length!==2||rows(p).filter(r=>ids(r.value).includes(ao)).length!==2)continue;const [a,b]=group;if(new Set([...a.versions,...b.versions].map(v=>v.format).filter(Boolean)).size<2)continue;if(items.length>=limit)break;try{if(mergePlan(next,a.id,b.id).length)fail('个人信息冲突');next=merge(next,a.id,b.id);items.push({keep:a.id,remove:b.id,ao,title:a.versions[0].title,other:b.versions[0].title})}catch(e){skipped.push({ao,reason:e.message})}}return {result:next,items,skipped}}
 return {merge,mergePlan,mergeSelected,split,move,ids,exactTranslationBatch,inventoryRepair,selectedCandidateBatch,crossFormatBatch};
})();
function associationAvailable(){assertEditAvailable();if(editBusy||bulkRunning||backupBusy)throw Error(PublicLocale.t('请先完成当前编辑、备份或同步'))}
async function applyAssociation(baseline,result,{allowUndo=false}={}){
 associationAvailable();editBusy=true;
 try{
  await saveChain;
  const safety=await LocalBackup.encode(baseline);
  await replaceFromBackup(result,baseline,safety,baseline.parents||[]);
  state=await readDB();await refreshPending();
  if(allowUndo){
   const committed=baseline.generation+1;
   A612UI.offerUndo(async()=>{
    associationAvailable();editBusy=true;
    try{
     await saveChain;
     const current=await captureBackup();
     if(current.generation!==committed||JSON.stringify(current.pending)!==JSON.stringify(baseline.pending)||
       JSON.stringify(current.checkpoints)!==JSON.stringify(baseline.checkpoints)||
       JSON.stringify(current.parents||[])!==JSON.stringify(baseline.parents||[])){
      throw Error(PublicLocale.t('合并后书库已更新，无法直接撤销。仍可查看合并前安全快照。'));
     }
     await replaceFromBackup(baseline,current,await LocalBackup.encode(current),baseline.parents||[]);
     state=await readDB();await refreshPending();render();notify(PublicLocale.t('已撤销作品合并'));
    }finally{editBusy=false}
   });
  }
  $('dialog').close();render();notify(PublicLocale.t('作品关联已保存；恢复前完整快照已保留。'));
 }finally{editBusy=false}
}
function associationSearchText(work){
 const m=workMeta(work);
 return norm([m.title,m.chineseTitle,work.id,...arr(m.authors),...LocalAssociation.ids(work),
  ...work.versions.flatMap(v=>[v.filename,v.title,...arr(v.translators)])].join(' '));
}
async function openAssociation(id,preferredId=null){try{await saveChain;associationAvailable();const current=state.works.find(w=>w.id===id);if(!current||current.demo)return;dialog(PublicLocale.markup`<div class="row"><h2 class="grow">关联已入库的原版或译本</h2><button data-close>关闭</button></div><p>${E(workMeta(current).title)}</p><p>合并保留此作品 ID，并移动另一条记录的全部文件版本。不同原作 ID 时拒绝合并；已支持的个人字段冲突需逐项选择。拆分仅按明确的不同原作 ID 分组；原作品笔记、状态、代表作引用及人工修正留在原记录，新记录使用默认个人状态。原文件始终不变。</p><label for="assoc-query">搜索另一条记录（书名、作者、文件名或 AO3 ID）</label><input id="assoc-query" type="search"><select id="assoc-target" aria-label="待合并作品"></select><button id="assoc-merge">预览合并</button><hr><label>按原作 ID 拆出全部对应版本</label><select id="assoc-split-id" aria-label="拆分原作 ID"></select><button id="assoc-split">预览拆分</button><div id="assoc-preview" aria-live="polite"></div>`);
 const target=$('assoc-target'),split=$('assoc-split-id'),preview=$('assoc-preview');const search=()=>{target.replaceChildren(new Option(PublicLocale.t('选择另一部作品'),''));let q=norm($('assoc-query').value);for(const w of state.works.filter(w=>w.id!==id&&!w.demo&&(!q||associationSearchText(w).includes(q))).slice(0,60))target.append(new Option([workMeta(w).title,arr(workMeta(w).authors).join('、'),LocalAssociation.ids(w)[0]?'AO3 #'+LocalAssociation.ids(w)[0]:''].filter(Boolean).join(' · '),w.id))};search();if(preferredId){const preferred=state.works.find(w=>w.id===preferredId&&w.id!==id&&!w.demo);if(preferred){if(!Array.from(target.options).some(o=>o.value===preferredId))target.append(new Option(workMeta(preferred).title,preferredId));target.value=preferredId}}$('assoc-query').oninput=search;split.append(new Option(PublicLocale.t('选择原作 ID'),''));for(const ao of LocalAssociation.ids(current))split.append(new Option(PublicLocale.format("AO3 #{0} · {1} 个版本",(ao),(current.versions.filter(v=>v.aoId===ao).length)),ao));
 const plan=async mode=>{preview.replaceChildren();try{associationAvailable();await saveChain;associationAvailable();const other=target.value,ao=split.value;const baseline=await captureBackup();if(!preview.isConnected)return;if(baseline.generation!==localGeneration)throw Error(PublicLocale.t('本机书库已在其他标签页更新，请刷新'));if(other!==target.value||ao!==split.value)return;const conflicts=mode==='merge'?LocalAssociation.mergePlan(baseline,id,other):[];if(conflicts.length){renderAssociationChoices(preview,baseline,id,other,conflicts,target);return}const result=mode==='merge'?LocalAssociation.merge(baseline,id,other):LocalAssociation.split(baseline,id,ao,uuid());if(other!==target.value||ao!==split.value)return;const before=LocalBackup.summary(baseline),after=LocalBackup.summary(result);const p=document.createElement('p');p.textContent=PublicLocale.phrase`${mode==='merge'?'合并 '+(state.works.find(w=>w.id===other)?workMeta(state.works.find(w=>w.id===other)).title:other)+'（'+other+'）':'拆分 AO3 #'+ao}：作品 ${before.works} → ${after.works}，文件版本 ${before.versions} → ${after.versions}。保留原始文件及来源；确认后写入。${mode==='merge'?'不同字段值冲突已阻止预览；默认状态由非默认值替代，自定义 Tag取并集，收藏/喜欢/重读保留任一方的肯定标记。':''}`;const details=document.createElement('details');const caption=document.createElement('summary');caption.textContent=PublicLocale.t('查看调整后的文件和个人标记');details.append(caption);for(const r of result.records.filter(r=>r.collection==='works'&&(r.id===id||(mode==='split'&&!baseline.records.some(x=>x.collection==='works'&&x.id===r.id))))){const pre=document.createElement('pre');pre.style.whiteSpace='pre-wrap';pre.style.overflowWrap='anywhere';const {versions,...marks}=r.value;pre.textContent=JSON.stringify({个人记录:marks,文件:versions.map(v=>({文件:v.filename||v.title,原作ID:v.aoId,语言:v.language,类型:v.kind,章节:v.chapters,来源:v.locations}))},null,2);details.append(pre)}const button=document.createElement('button');button.textContent=PublicLocale.t('确认保存关联调整');button.onclick=async()=>{button.disabled=true;try{if(!preview.isConnected||!button.isConnected||other!==target.value||ao!==split.value||!confirm(PublicLocale.t('确认调整作品关联？恢复前快照将保存在本机。')))return;await applyAssociation(baseline,result,{allowUndo:mode==='merge'})}catch(e){p.textContent=PublicLocale.format("未完成：{0}",(e.message))}finally{button.disabled=false}};preview.append(p,details,button)}catch(e){preview.textContent=PublicLocale.format("无法预览：{0}",(e.message))}};
 $('assoc-merge').onclick=()=>plan('merge');$('assoc-split').onclick=()=>plan('split');target.onchange=split.onchange=()=>preview.replaceChildren();
 if(preferredId&&target.value===preferredId)void plan('merge');
 }catch(e){notify(e.message,true)}}
function renderAssociationChoices(preview,baseline,keep,other,conflicts,target){
 const labels={note:'作品笔记',status:'阅读状态',translation:'旧版兼容字段（保留历史记录）',ending:'结局类型',originalStatus:'原作访问状态',hidden:'隐藏状态',seriesOverride:'人工系列',override:'人工元数据',mainPairOverride:'手动主 CP'};
 const intro=document.createElement('p');intro.textContent=PublicLocale.phrase`发现 ${conflicts.length} 项个人信息冲突，请逐项选择。未选择前不会写入；原始文件、来源与安全快照仍保留。`;preview.append(intro);
 const choices=Object.create(null),button=document.createElement('button');button.textContent=PublicLocale.t('确认保存冲突合并');button.disabled=true;
 for(const c of conflicts){const box=document.createElement('div');box.className='listrow';const label=document.createElement('p');label.textContent=c.path.map(k=>labels[k]||k).join(' / ');box.append(label);for(const [side,value] of [['保留作品',c.local],['被合并作品',c.incoming]]){const pre=document.createElement('pre');pre.style.whiteSpace='pre-wrap';pre.style.overflowWrap='anywhere';pre.textContent=side+'：'+JSON.stringify(value,null,2);box.append(pre)}const select=document.createElement('select');select.setAttribute('aria-label',label.textContent);select.append(new Option(PublicLocale.t('请选择'),''),new Option(PublicLocale.t('保留作品的值'),'local'),new Option(PublicLocale.t('被合并作品的值'),'incoming'));select.onchange=()=>{if(select.value)choices[c.id]=select.value;else delete choices[c.id];button.disabled=Object.keys(choices).length!==conflicts.length};box.append(select);preview.append(box)}
 button.onclick=async()=>{button.disabled=true;try{if(!button.isConnected||target.value!==other||!confirm(PublicLocale.t('确认按所选字段合并？将保留操作前完整快照。')))return;const result=LocalAssociation.mergeSelected(baseline,keep,other,choices);await applyAssociation(baseline,result,{allowUndo:true})}catch(e){intro.textContent=PublicLocale.format("未完成：{0}",(e.message))}finally{button.disabled=Object.keys(choices).length!==conflicts.length}};preview.append(button);
}
const assocBaseShow=showWork;showWork=function(id){assocBaseShow(id);if(!state.works.some(w=>w.id===id&&!w.demo))return;const b=document.createElement('button');b.textContent=PublicLocale.t('关联已入库的原版或译本');b.onclick=()=>openAssociation(id);($('association-actions')||$('dialog')).append(b)};

/* L7b1: explicit single-version reassignment. Reuse the same atomic safety transaction. */
function openVersionMove(id){try{
 associationAvailable();const w=state.works.find(x=>x.id===id&&!x.demo);if(!w)return;
 dialog(PublicLocale.markup`<div class="row"><h2 class="grow">移动指定文件版本</h2><button data-close>关闭</button></div><p>${E(workMeta(w).title)}</p><p>仅移动选定文件的书库归属，保留原始指纹、语言、章节、来源及文件级修正。原作品笔记、状态和代表作留在原记录；新作品使用默认状态。不会修改小说文件，也不会为未知身份猜测 AO3 ID。相同文件以后扫描时按指纹识别。</p><label for="move-version">文件版本</label><select id="move-version"></select><label for="move-query">搜索目标作品</label><input id="move-query" type="search"><label for="move-target">目标</label><select id="move-target"></select><button id="move-plan">预览移动</button><div id="move-preview" aria-live="polite"></div>`);
 const version=$('move-version'),target=$('move-target'),query=$('move-query'),preview=$('move-preview');
 version.append(new Option(PublicLocale.t('选择文件版本'),''));for(const v of w.versions)version.append(new Option(PublicLocale.phrase`${v.filename||v.title} · ${v.language||'未知语言'} · ${v.chapters??'未知'} 章 · ${v.aoId?'AO3 #'+v.aoId:'原作 ID 未知'} · ${v.hash.slice(0,12)}`,v.hash));
 function search(){target.replaceChildren(new Option(PublicLocale.t('请选择目标'),''),new Option(PublicLocale.t('拆出为独立新作品'),'@new'));const q=query.value.trim().toLowerCase();for(const x of state.works.filter(x=>x.id!==id&&!x.demo&&(!q||[x.id,workMeta(x).title,...LocalAssociation.ids(x)].join(' ').toLowerCase().includes(q))).slice(0,60))target.append(new Option(workMeta(x).title+' · '+x.id,'work:'+x.id));preview.replaceChildren()}
 search();query.oninput=search;version.onchange=target.onchange=()=>preview.replaceChildren();
 $('move-plan').onclick=async()=>{preview.replaceChildren();try{associationAvailable();await saveChain;associationAvailable();const hash=version.value,selection=target.value;if(!hash||!selection)throw Error(PublicLocale.t('请选择文件和目标'));const baseline=await captureBackup();if(!preview.isConnected||hash!==version.value||selection!==target.value)return;if(baseline.generation!==localGeneration)throw Error(PublicLocale.t('本机书库已在其他标签页更新，请刷新'));const dest=selection==='@new'?null:selection.slice(5),newId=dest?null:uuid();const result=LocalAssociation.move(baseline,id,hash,dest,newId);const before=LocalBackup.summary(baseline),after=LocalBackup.summary(result),moved=result.records.find(r=>r.collection==='works'&&r.id===(dest||newId));const msg=document.createElement('p');msg.textContent=PublicLocale.phrase`移动至 ${dest?workMeta(moved.value).title:'独立新作品'}：作品 ${before.works} → ${after.works}，文件版本 ${before.versions} → ${after.versions}。原记录个人标记不转移。`;const pre=document.createElement('pre');pre.style.whiteSpace='pre-wrap';pre.style.overflowWrap='anywhere';const file=moved.value.versions.find(v=>v.hash===hash);pre.textContent=JSON.stringify({文件:file.filename||file.title,指纹:file.hash,原作ID:file.aoId||'未知',来源:file.locations,云盘来源:file.driveLocations},null,2);const button=document.createElement('button');button.textContent=PublicLocale.t('确认保存版本移动');button.onclick=async()=>{button.disabled=true;try{if(!preview.isConnected||!button.isConnected||hash!==version.value||selection!==target.value||!confirm(PublicLocale.t('确认移动选定文件版本？原始文件不变，恢复前快照保存在本机。')))return;await applyAssociation(baseline,result)}catch(e){msg.textContent=PublicLocale.format("未完成：{0}",(e.message))}finally{button.disabled=false}};preview.append(msg,pre,button)}catch(e){preview.textContent=PublicLocale.format("无法预览：{0}",(e.message))}};
 }catch(e){notify(e.message,true)}}
const moveBaseShow=showWork;showWork=function(id){moveBaseShow(id);if(!state.works.some(w=>w.id===id&&!w.demo&&w.versions.length>1))return;const b=document.createElement('button');b.textContent=PublicLocale.t('移动指定文件版本');b.onclick=()=>openVersionMove(id);($('dialog').querySelector('details.maintenance')||$('dialog')).append(b)};

async function openExactTranslationBatch(){try{
 associationAvailable();await saveChain;associationAvailable();const baseline=await captureBackup();const plan=LocalAssociation.exactTranslationBatch(baseline);
 dialog(PublicLocale.markup`<div class="row"><h2 class="grow">批量关联预览</h2><button data-close>关闭</button></div><p>仅合并明确相同 AO3 原作 ID、唯一原版归属、已确认译本类型且无个人信息冲突的记录。一次最多 30 条，保留所有文件和来源。</p><p>可安全合并 ${plan.items.length} 条 · 已检查但需单独处理 ${plan.skipped.length} 条</p>${plan.items.map(item=>PublicLocale.markup`<div class="listrow"><strong>${E(item.title)}</strong><div>译本：${E(item.translation)} · AO3 #${E(item.ao)}</div></div>`).join('')}${plan.skipped.length?PublicLocale.markup`<details><summary>查看需单独处理的记录</summary>${plan.skipped.map(item=>`<div>${E(workMeta(state.works.find(w=>w.id===item.id)||{}).title||item.id)}：${E(item.reason)}</div>`).join('')}</details>`:''}<button id="confirm-exact-batch" ${plan.items.length?'':'disabled'}>确认本批关联</button>`);
 $('confirm-exact-batch').onclick=async()=>{const b=$('confirm-exact-batch');b.disabled=true;try{if(!confirm(PublicLocale.t('确认合并本批记录？操作前将保存完整安全快照。')))return;await applyAssociation(baseline,plan.result)}catch(e){notify(PublicLocale.format("本批未保存：{0}",(e.message)),true)}finally{b.disabled=false}};
 }catch(e){notify(e.message,true)}}

async function openInventoryRepair(){try{associationAvailable();await saveChain;associationAvailable();const baseline=await captureBackup(),plan=LocalAssociation.inventoryRepair(baseline,FicArchiveDomain);dialog(PublicLocale.markup`<div class="row"><h2 class="grow">整理原版与中文译本</h2><button data-close>关闭</button></div><p>仅整理有明确中文版本线索的未知类型，并合并唯一、同 AO3 原作 ID 且无冲突的记录。原文件不变，保存前自动留存安全快照。</p><p>可修正中文版本类型 ${plan.changes.length} 个 · 可合并 ${plan.items.length} 部（每批最多30部）</p><details><summary>查看类型修正清单</summary>${plan.changes.map(x=>`<div class="listrow">${E(x.title)}<small> · ${E(x.evidence)}</small></div>`).join('')||PublicLocale.markup('<p>没有需要修正的记录</p>')}</details><details open><summary>查看原译本关联清单</summary>${plan.items.map(x=>`<div class="listrow">${E(x.title)} · ${E(x.translation)} · AO3 #${E(x.ao)}</div>`).join('')||PublicLocale.markup('<p>没有可以安全合并的记录</p>')}</details><button class="primary" id="confirm-inventory-repair" ${plan.changes.length||plan.items.length?'':'disabled'}>确认整理</button>`);$('confirm-inventory-repair').onclick=async()=>{try{if(!confirm(PublicLocale.t('确认保存以上整理结果？')))return;await applyAssociation(baseline,plan.result)}catch(e){notify(PublicLocale.format("未保存：{0}",(e.message)),true)}}}catch(e){notify(e.message,true)}}
async function openCandidateBatch(){try{associationAvailable();await saveChain;associationAvailable();const baseline=await captureBackup(),all=baseline.records.filter(r=>r.collection==='works').map(r=>r.value),candidates=FicArchiveDomain.translationCandidates(all,state.settings.duplicateReviews||{}),items=[...candidates].filter(([id,hits])=>hits.length===1&&!hits[0].verified&&all.find(w=>w.id===id)?.versions.every(v=>['translation','proofread'].includes(v.kind))).slice(0,30);dialog(PublicLocale.markup`<div class="row"><h2 class="grow">批量核对疑似关联</h2><button data-close>关闭</button></div><p>书名和作者等线索不能证明是同一作品。请选择你确认无误的对应项；默认不勾选。一次最多30部。</p><div id="candidate-batch-list">${items.map(([id,hits])=>`<label class="listrow candidate-choice"><input type="checkbox" value="${E(id)}"><span>${E(FicArchiveDomain.workMeta(all.find(w=>w.id===id)).title)} → ${E(FicArchiveDomain.workMeta(hits[0].work).title)}<small>${E(hits[0].evidence)} · ${E(arr(FicArchiveDomain.workMeta(hits[0].work).authors).join('、'))}</small></span></label>`).join('')||PublicLocale.markup('<p>暂无唯一候选</p>')}</div><button id="preview-candidate-batch" ${items.length?'':'disabled'}>预览选中项</button><div id="candidate-batch-preview"></div>`);$('preview-candidate-batch').onclick=()=>{try{const checked=[...$('candidate-batch-list').querySelectorAll('input:checked')].map(x=>x.value),plan=LocalAssociation.selectedCandidateBatch(baseline,FicArchiveDomain,checked);const view=$('candidate-batch-preview');view.innerHTML=PublicLocale.markup`<p>可合并 ${plan.items.length} 部 · 跳过 ${plan.skipped.length} 部</p>${plan.skipped.map(x=>`<small>${E(x.id)}：${E(x.reason)}</small>`).join('')}<button class="primary" id="confirm-candidate-batch" ${plan.items.length?'':'disabled'}>保存选中关联</button>`;$('confirm-candidate-batch').onclick=async()=>{try{if(JSON.stringify([...$('candidate-batch-list').querySelectorAll('input:checked')].map(x=>x.value))!==JSON.stringify(checked))throw Error(PublicLocale.t('选择已变化，请重新预览'));if(confirm(PublicLocale.t('确认保存本批关联？')))await applyAssociation(baseline,plan.result)}catch(e){notify(e.message,true)}}}catch(e){notify(e.message,true)}}}catch(e){notify(e.message,true)}}

async function openCrossFormatRepair(){try{associationAvailable();await saveChain;associationAvailable();const baseline=await captureBackup(),plan=LocalAssociation.crossFormatBatch(baseline);dialog(PublicLocale.markup`<div class="row"><h2 class="grow">跨格式重复作品整理</h2><button data-close>关闭</button></div><p>仅预览同一明确 AO3 ID、两张卡片且存在不同文件格式的记录。保留所有文件、来源和私人标记。冲突不写入；每批最多30组。</p><p>可合并 ${plan.items.length} 组；冲突 ${plan.skipped.length} 组。</p>${plan.items.map(x=>`<div class="listrow">${E(x.title)} · ${E(x.other)} · AO3 #${E(x.ao)}</div>`).join('')}${plan.skipped.map(x=>`<p class="error">AO3 #${E(x.ao)}：${E(x.reason)}</p>`).join('')}<button class="primary" id="cross-format-confirm" ${plan.items.length?'':'disabled'}>确认合并</button>`);$('cross-format-confirm').onclick=async()=>{try{if(confirm(PublicLocale.t('确认合并以上作品？')))await applyAssociation(baseline,plan.result)}catch(e){notify(PublicLocale.format("未保存：{0}",(e.message)),true)}}}catch(e){notify(e.message,true)}}
const crossPreviousDuplicates=renderDuplicates;renderDuplicates=function(){crossPreviousDuplicates();const b=document.createElement('button');b.textContent=PublicLocale.t('预览跨格式重复作品');b.onclick=openCrossFormatRepair;$('view').prepend(b)};

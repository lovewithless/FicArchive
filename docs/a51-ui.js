/* Android-only A5.1 integration. Keep the R6.4 data model and L3 format. */
(()=>{
 const libraryPages=new Set(['all','hidden','results','recent','missing','favorites','added','removed']);
 const groups=[['书库',['all','favorites','added','recent']],['阅读管理',['r:想读','r:在读','r:已读','r:未读','r:弃文','notes']],['译文管理',['t:已翻译','t:尚无中文译本','t:仅有中文版','t:中文原作','t:待核对','translationLinks']],['分类目录',['authors','mainPair','fandomGroup','tags','series','languages','originalLanguages','endingType','formats','localSource','shelves']],['管理工具',['translationCenter','import','duplicates','missing','aliases','beauty','settings','backup','health']]];
 const labels={translationCenter:'翻译中心',translationLinks:'原译本关联与核对',reading:'阅读状态总览',import:'文件管理 / 导入',aliases:'自定义 Tag',settings:'设置',backup:'备份与恢复',health:'书库健康检查', 't:已翻译':'已有译文','t:尚无中文译本':'尚无译文'};
 const navPreference=(()=>{
  try{
   const stored=JSON.parse(localStorage.getItem('ficarchive.a64.nav'));
   const known=items=>Array.isArray(items)?items.filter(x=>groups.some(g=>g[0]===x)):[];
   if(Array.isArray(stored))return {open:known(stored),closed:[]};
   if(stored)return {open:known(stored.open),closed:known(stored.closed)};
  }catch{}
  return {open:['书库','管理工具'],closed:[]};
 })();
 const expanded=new Set(navPreference.open),collapsed=new Set(navPreference.closed);let history=[],renderedPage='',renderedKey='',skipScroll=false;
 const key=()=>JSON.stringify([page,selectedAuthor,selectedFacet,filters,browseShelfId,pageNum]);
 function snapshot(){return{page,browseShelfId,selectedAuthor,selectedFacet:structuredClone(selectedFacet),filters:structuredClone(filters),pageNum,scroll:window.scrollY,author:page==='authors'&&$('authorq')?{query:$('authorq').value,sort:$('author-sort').value,page:Number($('authorlist').dataset.currentPage)||1}:null};}
 function push(){const x=snapshot();if(history.length>=40)history.shift();history.push(x);}
 function nav(){const counts=A62Core.readingCounts(state.works),inventory=FicArchiveDomain.inventoryMenuCounts(state.works);const n=$('nav');n.replaceChildren();for(const [group,items] of groups){const d=document.createElement('details');d.className='a51-nav-group';d.open=!collapsed.has(group)&&(expanded.has(group)||items.includes(page)||(page==='results'&&items.some(item=>item===(selectedFacet?.[0]==='reading'?'r:':selectedFacet?.[0]==='translationInventory'?'t:':'')+selectedFacet?.[1])));const summary=document.createElement('summary');summary.textContent=PublicLocale.t(group);d.append(summary);summary.addEventListener('click',()=>{if(d.open){expanded.delete(group);collapsed.add(group)}else{collapsed.delete(group);expanded.add(group)}try{localStorage.setItem('ficarchive.a64.nav',JSON.stringify({open:[...expanded],closed:[...collapsed]}))}catch{}});const inner=document.createElement('div');inner.className='a51-nav-items';for(const item of items){const b=document.createElement('button');b.type='button';const [prefix,value]=item.split(':');b.textContent=PublicLocale.t(labels[item]||value||navItems.find(x=>x[0]===item)?.[1]||item);if(prefix==='r'&&value){const count=document.createElement('small');count.className='a63-reading-count';count.textContent=String(counts[value]||0);b.append(count)}else if(prefix==='t'&&value){const count=document.createElement('small');count.className='a71-inventory-count';count.textContent=String(inventory.categories[value]||0);b.append(count)}if(value){b.dataset.facet=({r:'reading',t:'translationInventory'})[prefix];b.dataset.val=value;if(page==='results'&&selectedFacet?.[0]===b.dataset.facet&&selectedFacet?.[1]===value)b.className='active'}else{b.dataset.nav=item;if(page===item)b.className='active'}inner.append(b)}d.append(inner);n.append(d)}}
 const baseNav=navigate;navigate=function(p){if(p==='translationState')p='translationLinks';if(p==='translationCenter'&&libraryPages.has(page)){const ws=filtered();globalThis.ficA51Scope=ws.map(w=>w.id);globalThis.ficA51PageScope=ws.slice((pageNum-1)*24,pageNum*24).map(w=>w.id);}if(page!==p||selectedFacet||selectedAuthor||Object.keys(filters).length)push();skipScroll=true;try{return baseNav(p)}finally{skipScroll=false}};
 document.addEventListener('click',e=>{const b=e.target.closest?.('button');if(!b)return;if(b.dataset.facet||b.dataset.author){push();if(b.closest('#nav'))setNav(false)}},true);
 const baseRender=renderNow;renderNow=function(){if(page==='translationState')page='translationLinks';const k=key(),scroll=window.scrollY,keep=!skipScroll&&renderedPage===page&&renderedKey===k;const author=keep&&page==='authors'&&$('authorq')?snapshot().author:null;const result=baseRender();if(page==='translationCenter'){ $('heading').textContent=PublicLocale.t('翻译中心');globalThis.ficA51TranslationCenter();}else if(page==='translationLinks')$('heading').textContent=PublicLocale.t('原译本关联与核对');else if(page==='settings')$('heading').textContent=PublicLocale.t('设置');else if(page==='backup')$('heading').textContent=PublicLocale.t('备份与恢复');else if(page==='aliases')$('heading').textContent=PublicLocale.t('自定义 Tag');else if(page==='health')$('heading').textContent=PublicLocale.t('书库健康检查');if(author)renderAuthors(author);nav();renderedPage=page;renderedKey=key();if(keep)requestAnimationFrame(()=>{if(key()===k)window.scrollTo(0,scroll)});return result};
 globalThis.ficA51Back=()=>{const confirmation=document.querySelector('.a612-choice[open]');if(confirmation){confirmation.close();return true}if(editBusy||bulkRunning||backupBusy||queue?.running||scanning){notify(PublicLocale.t('当前操作尚未完成，请稍后返回'),true);return true}const d=$('dialog');if(d.open){if(d.querySelector('form,input:not([type=hidden]),textarea,select')&&!confirm(PublicLocale.t('关闭当前窗口？未保存的修改不会保留。')))return true;d.close();return true}if(document.body.classList.contains('nav-open')){setNav(false);return true}const prev=history.pop();if(!prev)return false;({page,browseShelfId,selectedAuthor,selectedFacet,filters,pageNum}=prev);skipScroll=true;try{render();if(prev.author)renderAuthors(prev.author);requestAnimationFrame(()=>window.scrollTo(0,prev.scroll))}finally{skipScroll=false}return true};
 // Only cached translations are searchable; never perform network requests from search.
 let index=new Map(),searchDictionary=null,termSnapshot=null;const cacheKey=(kind,text)=>kind+'\u0000'+text;
 function buildIndex(rows){index=new Map(rows.map(r=>[cacheKey(r.kind,r.text),r.value]));searchDictionary=null;}
 const cacheValue=(t,lang='en')=>index.get(cacheKey('manual',t))??index.get(cacheKey('term',t))??A2TranslationCore.defaults.get(t)??index.get(cacheKey('deepseek',t))??'';
 function getSearchDictionary(){if(termSnapshot?.works!==state.works||termSnapshot?.generation!==localGeneration){searchDictionary=null;termSnapshot=null}if(!searchDictionary){const T=A2TranslationCore,rows=[...index].map(([key,value])=>({kind:key.slice(0,key.indexOf('\0')),text:key.slice(key.indexOf('\0')+1),value}));termSnapshot??={works:state.works,generation:localGeneration,terms:T.termTexts(state.works,workMeta)};searchDictionary=T.dictionary(rows,termSnapshot.terms)}return searchDictionary}
 globalThis.ficA58InvalidateSearchDictionary=()=>{if(termSnapshot?.works!==state.works||termSnapshot?.generation!==localGeneration||queue?.running){searchDictionary=null;termSnapshot=null}};
 globalThis.ficA67KeepTermSnapshot=previous=>{
  if(termSnapshot?.works===state.works&&termSnapshot.generation===previous)termSnapshot.generation=localGeneration;
 };
 globalThis.ficA51SearchExtra=(w,m)=>{const d=getSearchDictionary();return [[m.title,false],[m.summary,false],...['warnings','characters','tags','relationships','category','fandoms'].flatMap(k=>arr(m[k]).map(t=>[t,true]))].filter(([t])=>A2TranslationCore.eligible(m.language,t)).map(([t,term])=>d.lookup(t,term)||'').join(' ')};
 const ready=A3Store.list().then(rows=>{buildIndex(rows);globalThis.ficA66RefreshCP?.(document)}).catch(e=>console.warn('Translation search cache:',e.message));
 globalThis.ficA63TagDictionary=async()=>{await ready;return getSearchDictionary()};
 globalThis.ficA66Dictionary=()=>getSearchDictionary();
 const storeLegacy=A3Store.clearLegacy;A3Store.clearLegacy=async()=>{await ready;const r=await storeLegacy();buildIndex(await A3Store.list());return r};
 const storePut=A3Store.put,storeRemove=A3Store.remove,storeMerge=A3Store.merge,storeClear=A3Store.clearMachine;
 A3Store.put=async(kind,text,value)=>{await ready;await storePut(kind,text,value);index.set(cacheKey(kind,text),value);searchDictionary=null;if(kind==='source')A2TranslationCore.forgetDetection()};
 A3Store.remove=async(kind,text)=>{await ready;await storeRemove(kind,text);index.delete(cacheKey(kind,text));searchDictionary=null;if(kind==='source')A2TranslationCore.forgetDetection()};
 A3Store.merge=async(rows,options)=>{
   await ready;
   const result=await storeMerge(rows,options);
   if(result.inserted){
     for(const row of result.inserted)index.set(cacheKey(row.kind,row.text),row.value);
   }else{
     buildIndex(await A3Store.list());
   }
   searchDictionary=null;A2TranslationCore.forgetDetection();
   return result;
 };
 A3Store.clearMachine=async()=>{await ready;await storeClear();buildIndex(await A3Store.list())};
 globalThis.ficA51EditTranslation=id=>{const w=state.works.find(w=>w.id===id);if(!w)return;const m=workMeta(w);const fields=[['书名',m.title],['简介',m.summary],...['warnings','characters','tags','relationships','category','fandoms'].flatMap(k=>arr(m[k]).map(t=>[({warnings:'警告',characters:'角色',tags:'标签',relationships:'配对',category:'分类',fandoms:'作品世界'})[k],t]))].filter(([,t])=>A2TranslationCore.eligible(m.language,t));if(!fields.length)return notify(PublicLocale.t('没有可修正的外语文本'),true);dialog(PublicLocale.markup('<h2>修正显示译文</h2><p>按完整原文保存修正；相同原文在其他作品中也使用同一译文。原始元数据不变。</p><label>选择字段<select id="a51-field">')+fields.map(([k,t],i)=>`<option value="${i}">${E(k+' · '+t.slice(0,70))}</option>`).join('')+PublicLocale.markup('</select></label><p id="a51-source" class="a51-source"></p><label>原文语言（按完整原文修正）<select id="a52-source-lang"><option value="">自动识别</option>')+Object.entries(A2TranslationCore.languages).filter(([c])=>c!=='zh').map(([c,n])=>`<option value="${c}">${E(PublicLocale.languageName(c))}</option>`).join('')+PublicLocale.markup('</select></label><button id="a52-save-lang">保存原文语言</button><label>中文译文<textarea id="a51-value" rows="5" maxlength="24000"></textarea></label><div class="row"><button id="a51-save" class="primary">保存译文</button><button id="a51-remove">恢复机器译文</button><button id="a60-precise">仅翻译所选字段</button><button data-close>关闭</button></div><p id="a51-edit-status" role="status"></p>'));const get=()=>fields[Number($('a51-field').value)][1];const display=()=>{$('a51-source').textContent=get();$('a51-value').value=!['书名','简介'].includes(fields[Number($('a51-field').value)][0])?(getSearchDictionary().lookup(get(),true)||''):cacheValue(get(),m.language);$('a52-source-lang').value=index.get(cacheKey('source',get()))||''};$('a51-field').onchange=display;display();$('a60-precise').onclick=()=>{const text=get(),kind=fields[Number($('a51-field').value)][0];globalThis.ficA60Selected={text,kind,workId:id};$('dialog').close();navigate('translationCenter')};$('a52-save-lang').onclick=async()=>{try{if(globalThis.ficA51TranslationBusy())throw Error(PublicLocale.t('请先等待翻译完成'));const text=get(),lang=$('a52-source-lang').value;if(lang)await A3Store.put('source',text,lang);else await A3Store.remove('source',text);await A3Store.remove('deepseek',text);display();$('a51-edit-status').textContent=PublicLocale.t('已保存语言设置；下次显示时使用')}catch(e){$('a51-edit-status').textContent=e.message}};$('a51-save').onclick=async()=>{try{if(globalThis.ficA51TranslationBusy())throw Error(PublicLocale.t('请先等待翻译完成'));await A3Store.put('manual',get(),$('a51-value').value.trim());$('a51-edit-status').textContent=PublicLocale.t('已保存')}catch(e){$('a51-edit-status').textContent=e.message}};$('a51-remove').onclick=async()=>{try{await A3Store.remove('manual',get());display();$('a51-edit-status').textContent=PublicLocale.t('已移除人工译文')}catch(e){$('a51-edit-status').textContent=e.message}}};
 // Combined backup wraps intact L3 + A3 payloads. No credentials, file URIs or novel bytes.
 const MAX=256*1024*1024,format='FicArchiveAndroidCombinedA51',lastKey='ficarchive.a51.lastBackup';
 async function digest(s){return sha(new Blob([s],{type:'application/json'}))}
 async function encodeCombined(l3,translation,associations){await LocalBackup.decode(l3);A3Store.validateBackup(JSON.stringify(translation));if(associations!==undefined)validateAssociations(associations);const payload=JSON.stringify({created:new Date().toISOString(),library:l3,translation,...(associations===undefined?{}:{associations})});const raw=JSON.stringify({format,version:1,sha256:await digest(payload),payload});if(new Blob([raw]).size>MAX)throw Error(PublicLocale.t('统一备份超过256 MiB，请使用分别导出'));return raw}
 async function decodeCombined(raw){if(new Blob([raw]).size>MAX)throw Error(PublicLocale.t('备份超过256 MiB'));const obj=JSON.parse(raw);if(obj.format!==format||obj.version!==1||typeof obj.payload!=='string'||await digest(obj.payload)!==obj.sha256)throw Error(PublicLocale.t('统一备份格式或校验失败，未写入'));const p=JSON.parse(obj.payload);const info=await LocalBackup.decode(p.library),rows=A3Store.validateBackup(JSON.stringify(p.translation));if(p.associations!==undefined)validateAssociations(p.associations);return{library:p.library,info,rows,associations:p.associations,created:p.created||info.created,summary:A60Core.summarize(info.payload,rows,p.associations)}}
 function validateAssociations(a){if(!a||!Array.isArray(a.folders)||a.folders.length>2000||!Array.isArray(a.items)||a.items.length>100000||a.folders.some(x=>typeof x!=='string'||x.length>4096)||a.items.some(x=>!A4Files.validHash(x?.hash)||typeof x.path!=='string'||x.path.length>8192||typeof x.name!=='string'||x.name.length>1024||typeof x.source!=='string'||x.source.length>4096))throw Error(PublicLocale.t('关联备份无效'));return a}
 globalThis.ficA51Combined={encode:encodeCombined,decode:decodeCombined};
 async function busyCheck(){const p=A4Files.plugin();if(p.backgroundAssociationStatus&&(await p.backgroundAssociationStatus()).active)throw Error(PublicLocale.t('请先暂停后台文件关联'));await globalThis.ficA55FlushTranslationResults();if(globalThis.ficA51TranslationBusy()||editBusy||bulkRunning||queue?.running||scanning)throw Error(PublicLocale.t('请先暂停或完成翻译、导入和编辑任务'))}
 function markBackup(){try{localStorage.setItem(lastKey,new Date().toISOString())}catch{}}
 const oldBackupTask=backupTask;backupTask=async function(fn){try{return await oldBackupTask(fn)}finally{if(!backupBusy)globalThis.ficA51RefreshTranslations()}};
 async function restoreAssociationHints(associations){
  if(!associations)return PublicLocale.t('备份没有关联线索');
  const result=await A4Files.plugin().restoreAssociations({data:associations});
  if(globalThis.FicArchivePlatform?.kind==='web')return PublicLocale.format('已保存 {0} 条可迁移的关联线索。浏览器无法恢复 Android 文件授权。',result.hints);
  return PublicLocale.format('保存 {0} 条关联线索，复用 {1} 个已授权目录，绑定 {2} 个地址。新设备需重新授权并扫描核验。',result.hints,result.foldersRestored,result.linksRestored);
 }
 const baseSettings=renderSettings;
 renderSettings=function(){
  baseSettings();
  const panel=document.createElement('section');
  panel.className='panel';
  panel.innerHTML=PublicLocale.markup('<h2>统一备份与恢复</h2><p>备份包含书库、译文缓存、词典、人工译文及文件关联线索。书库、译文、关联线索分别提交。同键译文保留本机；译文或关联步骤中断后，可选同一份备份补做。备份不包含系统授权、密钥或小说正文。</p><div class="row"><button class="primary" id="a51-export">导出统一备份</button><button id="a51-restore">恢复统一备份</button><button id="a51-translation-only">仅合并其中的译文</button><button id="a60-associations-only">仅恢复关联线索</button><input type="file" accept=".json,application/json" id="a51-backup-file" hidden></div><p id="a51-backup-status" role="status"></p>');
  $('view').prepend(panel);
  const input=$('a51-backup-file');
  let mode='both';
  const status=(message,error=false)=>{
   const node=$('a51-backup-status');
   if(node)node.textContent=message;
   if(error||!node)notify(message,error);
  };
  $('a51-export').onclick=()=>backupTask(async()=>{
   await busyCheck();await saveChain;
   const baseline=await captureBackup(),library=await LocalBackup.encode(baseline),translations=await A3Store.exportData(),associations=await A4Files.plugin().exportAssociations();
   const raw=await encodeCombined(library,translations,associations),checked=await decodeCombined(raw);
   const expected=A60Core.summarize(baseline,A3Store.validateBackup(JSON.stringify(translations)),associations);
   if(JSON.stringify(expected)!==JSON.stringify(checked.summary))throw Error(PublicLocale.t('备份统计回读不一致，未导出'));
   const saved=await FicArchiveAndroid.saveBlob(new Blob([raw],{type:'application/json'}),'FicArchive_A51_full_'+new Date().toISOString().slice(0,10)+'.json');
   markBackup();await anchorVerifiedBackup(baseline,checked.info.sha256).catch(()=>false);
   status((saved.downloadStarted?PublicLocale.t('已校验备份内容并请求下载，请核对下载列表。'):PublicLocale.t('统一备份已保存并回读校验：'))+A60Core.summaryText(checked.summary));
  });
  for(const [id,nextMode] of [['a51-restore','both'],['a51-translation-only','translations'],['a60-associations-only','associations']]){
   $(id).onclick=()=>{mode=nextMode;input.click()};
  }
  input.onchange=()=>{
   const file=input.files[0];input.value='';
   if(!file)return;
   const selectedMode=mode;
   backupTask(async()=>{
    await busyCheck();
    if(file.size>MAX)throw Error(PublicLocale.t('统一备份超过256 MiB'));
    const raw=await file.text();const envelope=JSON.parse(raw);if(envelope?.format==='ficarchive-local-backup'){if(selectedMode!=='both')throw Error(PublicLocale.t('旧版完整备份不含译文、词典或系统文件关联线索'));await LocalBackup.decode(raw);if(confirm(PublicLocale.t('旧版完整备份将恢复书库及设置。该格式不含译文缓存、词典和系统文件关联线索。继续？')))await restoreSnapshot(raw);return}if(envelope?.schema===1&&Array.isArray(envelope.works))throw Error(PublicLocale.t('旧索引备份只能合并，请使用合并备份'));const backup=await decodeCombined(raw);
    if(selectedMode!=='associations'){
     const existing=new Set((await A3Store.list()).map(row=>row.id));
     if(existing.size+backup.rows.filter(row=>!existing.has(row.id)).length>A3Store.MAX_ROWS)throw Error(PublicLocale.t('译文容量不足，未恢复任何数据'));
    }
    const action={both:'恢复书库并合并译文与关联线索，同键译文保留本机',translations:'仅合并译文，同键译文保留本机',associations:'仅恢复关联线索'}[selectedMode];
    if(!confirm(PublicLocale.format("备份时间：{0}\n{1}\n{2}。继续？",(backup.created),(A60Core.summaryText(backup.summary)),(PublicLocale.t(action)))))return;
    await busyCheck();
    if(selectedMode==='associations'){
     status(await restoreAssociationHints(backup.associations));
     return;
    }
    if(selectedMode==='both'&&!await restoreSnapshot(backup.library))return;
    let translations;
    try{
     const result=await A3Store.merge(backup.rows);
     translations=PublicLocale.format('新增译文 {0} 条，保留本机 {1} 条。',result.added,result.skipped);
    }catch(error){
     if(selectedMode==='both')throw Error(PublicLocale.format("书库已恢复。译文未提交，关联步骤尚未执行。请用同一份备份分别补做。{0}",(error.message)));
     throw Error(PublicLocale.format("译文合并未完成。{0}",(error.message)));
    }
    if(selectedMode==='translations'){
     status(translations);
     return;
    }
    try{
     status(PublicLocale.format("书库已恢复。{0}{1}",(translations),(await restoreAssociationHints(backup.associations))));
    }catch(error){
     status(PublicLocale.format("书库已恢复。{0}关联步骤未完成，请用同一份备份选择「仅恢复关联线索」。{1}",(translations),(error.message)),true);
    }
   });
  };
  const exportL3=$('full-export');
  if(exportL3)exportL3.onclick=()=>backupTask(async()=>{await busyCheck();await downloadSnapshot(await makeFullBackup());markBackup();backupStatus(PublicLocale.t('完整 L3 备份已保存并回读校验'))});
 };
 const combinedSettings=renderSettings;renderSettings=function(){combinedSettings();const panel=document.createElement('section');panel.className='panel';panel.innerHTML=PublicLocale.markup('<h3>统一备份 · 安全合并与检查</h3><p class="muted tiny">合并另一设备的统一备份，不以时间戳覆盖本机。没有可核验共同版本时，冲突停止；有共同版本时逐项确认。待处理队列和扫描断点保留本机。译文同键冲突保留本机，关联仅恢复线索。</p><label>另一设备的统一备份<input type="file" accept=".json,application/json" data-a60-remote></label><details><summary>可选共同父备份</summary><input type="file" accept=".json,application/json" data-a60-base></details><div class="row"><button data-a60-preview>检查备份 / 预览安全合并</button></div><div data-a60-preview-out role="status"></div>');$('view').prepend(panel);
 const host=panel.querySelector('[data-a60-preview-out]');let epoch=0;for(const input of panel.querySelectorAll('input'))input.onchange=()=>{epoch++;host.replaceChildren();};
 panel.querySelector('[data-a60-preview]').onclick=()=>backupTask(async()=>{await busyCheck();const token=++epoch;host.replaceChildren();const file=panel.querySelector('[data-a60-remote]').files[0],base=panel.querySelector('[data-a60-base]').files[0];if(!file||file.size>MAX||base?.size>MAX)throw Error(PublicLocale.t('请选择有效的统一备份（最多256 MiB）'));const raw=await file.text(),envelope=JSON.parse(raw);if(envelope?.format==='ficarchive-local-backup'){await LocalBackup.decode(raw);if(base)throw Error(PublicLocale.t('旧版完整备份的共同父版本请在高级选项中选择 L3 格式'));if(!confirm(PublicLocale.t('旧版完整备份只合并书库及设置。该格式不含译文缓存、词典和系统文件关联线索。继续核对？')))return;const compat=$('full-merge')?.closest('details');if(compat)compat.open=true;const baseField=$('manual-base');if(baseField?.files?.length)throw Error(PublicLocale.t('请先清除高级选项中的旧格式共同父备份'));await mergeManualSnapshot(raw);return}if(envelope?.schema===1&&Array.isArray(envelope.works)){if(base)throw Error(PublicLocale.t('旧索引备份不支持共同父版本'));await restoreLocalMerge(file);return}const remote=await decodeCombined(raw);await saveChain;const baseline=await captureBackup(),rows=await A3Store.list(),tr=A60Core.translationPlan(rows,remote.rows);if(rows.length+tr.added>A3Store.MAX_ROWS)throw Error(PublicLocale.t('合并超过译文容量，未写入'));const plan=base?await LocalSync.threeWay(baseline,remote.library,(await decodeCombined(await base.text())).library):LocalSync.plan(baseline,remote.info.payload);const note=document.createElement('p');note.textContent=PublicLocale.format("备份时间：{0}；{1}。新增译文 {2}，相同 {3}，译文冲突 {4}（保留本机）。远端待处理/扫描断点 {5}/{6} 不覆盖本机。",(remote.created),(A60Core.summaryText(remote.summary)),(tr.added),(tr.identical),(tr.conflicting),(plan.remotePending),(plan.remoteCheckpoints));host.append(note);
 const selects=new Map();for(const c of plan.conflicts.slice(0,100)){const d=document.createElement('details'),sum=document.createElement('summary');sum.textContent=c.key+'：'+c.reason;d.append(sum);if(plan.resolve&&plan.conflicts.length<=100){for(const [name,value] of [['本机',c.local],['远端',c.remote]]){const pre=document.createElement('pre');pre.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;max-height:200px;overflow:auto';pre.textContent=name+'：'+JSON.stringify(value);d.append(pre)}const sel=document.createElement('select');sel.append(new Option(PublicLocale.t('请选择'),''),new Option(PublicLocale.t('保留本机'),'local'));if(c.allowed.includes('remote'))sel.append(new Option(PublicLocale.t('采用远端'),'remote'));d.append(sel);selects.set(c.id,sel)}host.append(d)}
 if(plan.conflicts.length&&(!plan.resolve||plan.conflicts.length>100)){const p=document.createElement('p');p.textContent=PublicLocale.format("存在 {0} 项冲突，未写入。可选可核验的共同父备份，或先处理冲突。",(plan.conflicts.length));host.append(p);return;}
 const apply=document.createElement('button');apply.className='primary';apply.textContent=PublicLocale.t('确认安全合并');host.append(apply);apply.onclick=()=>backupTask(async()=>{if(token!==epoch||!host.isConnected)throw Error(PublicLocale.t('预览已过期'));await busyCheck();const nextRows=await A3Store.list();if(JSON.stringify(nextRows)!==JSON.stringify(rows))throw Error(PublicLocale.t('译文已变化，请重新预览'));const resolved=plan.resolve?plan.resolve(new Map([...selects].filter(([,s])=>s.value).map(([id,s])=>[id,s.value]))):plan;if(!resolved.result||resolved.conflicts.length)throw Error(PublicLocale.t('冲突尚未解决，未写入'));A61Core.checkMerge(state,resolved.result.records);if(!confirm(PublicLocale.t('确认合并？书库写入前保留本机安全快照，译文不覆盖同键；关联仅合并可恢复线索。')))return;assertEditAvailable();editBusy=true;try{await saveChain;const safety=await LocalBackup.encode(baseline);const parents=base?[...new Set([(await LocalBackup.decode(safety)).sha256,remote.info.sha256])]:[];await replaceFromBackup(resolved.result,baseline,safety,parents);state=await readDB();await refreshPending();navigate('settings');
 let translations;
 try{translations=await A3Store.merge(remote.rows)}
 catch(error){notify(PublicLocale.format("书库已合并。译文未提交，关联步骤尚未执行。请用同一份备份分别补做。{0}",(error.message)),true);return}
 const translationNote='新增译文 '+translations.added+' 条，保留本机 '+translations.skipped+' 条。';
 try{notify(PublicLocale.format("书库已合并。{0}{1}",(translationNote),(await restoreAssociationHints(remote.associations))))}
 catch(error){notify(PublicLocale.format("书库已合并。{0}关联步骤未完成，请用同一份备份选择「仅恢复关联线索」。{1}",(translationNote),(error.message)),true)}}finally{editBusy=false}});});};
 const baseHealth=renderHealth;renderHealth=async function(){await baseHealth();if(page!=='health')return;const rows=await A3Store.list().catch(()=>null);if(page!=='health')return;const p=document.createElement('p');let time='尚未记录成功导出';try{time=localStorage.getItem(lastKey)||time}catch{}p.textContent=PublicLocale.format("FicArchive · 译文/词典记录 {0} · 最近成功备份 {1}",(rows?.length??'未知'),(PublicLocale.t(time)));$('view').append(p);if(globalThis.FicArchivePlatform?.kind==='web')return;const panel=document.createElement('section');panel.className='panel';panel.innerHTML=PublicLocale.markup('<div class="row"><button class="primary" data-a60-health>检查全部书库</button><button data-a60-probe>检查文件访问</button><button data-a60-power>后台运行权限检查</button></div><div class="a58-scan-stats" data-a60-metrics></div><p data-a60-health-status role="status"></p>');$('view').prepend(panel);const host=panel.querySelector('[data-a60-metrics]'),status=panel.querySelector('[data-a60-health-status]');const show=async(probe=false)=>{try{const works=state.works.filter(w=>!w.hidden&&!w.demo),hashes=[...new Set(works.flatMap(w=>w.versions.map(v=>v.hash)).filter(A4Files.validHash))];const r=await A3Store.list();let links=null,folders=null,associationError='';try{const native=A4Files.plugin();links=await native.associationSummary({hashes,probe});if(probe)folders=await native.folderList().catch(()=>null);}catch(error){associationError='关联状态暂不可用：'+error.message+'。';}const metrics=A60Core.health(state.works,r,links);host.replaceChildren();for(const [label,value,route] of [['缺少译文',metrics.missingTranslations,'translationCenter'],['疑似原样译文',metrics.suspects,'translationCenter'],['疑似重复组',metrics.duplicates,'duplicates'],['元数据待核对',metrics.missingMetadata,'missing'],['未关联版本',metrics.missingLinks,'import'],['暂不可访问',probe?metrics.unavailable:null,'import'],['上次扫描警告目录',folders?folders.folders.filter(f=>f.lastScan?.includes('目录可能不完整')).length:null,'import']]){const b=document.createElement('button');b.type='button';const strong=document.createElement('strong'),small=document.createElement('small');strong.textContent=value??PublicLocale.t('未检查');small.textContent=label;b.append(strong,small);b.onclick=()=>navigate(route);host.append(b)}status.textContent=PublicLocale.format("已检查 {0} 部未隐藏作品。{1} 疑似原样译文可能是专名。",(works.length),(associationError||(probe?'仅探测文件基本信息，暂不可访问不代表已删除。':'仅检查已保存的关联记录，不判断实际可读性。')));}catch(e){status.textContent=e.message}};panel.querySelector('[data-a60-health]').onclick=()=>show();panel.querySelector('[data-a60-probe]').onclick=()=>{if(confirm(PublicLocale.t('检查云盘/本地文件是否可访问？可能产生少量网络流量。不会读取小说全文或删除关联。')))void show(true)};panel.querySelector('[data-a60-power]').onclick=async()=>{try{const plugin=globalThis.Capacitor?.Plugins?.FicArchiveTranslationBatch;if(!plugin?.powerState)throw Error(PublicLocale.t('原生权限接口未连接'));const r=await plugin.powerState();if(confirm(PublicLocale.format("系统后台限制：{0}；电池优化：{1}；通知：{2}。厂商后台策略需在系统设置中核对。打开应用设置？",(r.restricted?'已限制':'未报告限制'),(r.optimized?'开启':'已豁免'),(r.notifications?'允许':'未允许'))))await plugin.openAppSettings()}catch(e){status.textContent=e.message}};};
})();

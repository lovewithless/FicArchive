/* Owner: Work. Parser/frontend changes are submitted as integration patches.
   Calls parser/domain and save({work}); only count success after durable writes. */
function rememberFile(hash,blob){sessionFiles.set(hash,blob);let sum=[...sessionFiles.values()].reduce((n,b)=>n+b.size,0);while(sessionFiles.size>24||sum>96*1024*1024){let k=sessionFiles.keys().next().value;sum-=sessionFiles.get(k).size;sessionFiles.delete(k)}}
let ingestChain = Promise.resolve();

function ingest(blob, path, hint, lookup=null) {
  const task = ingestChain.then(() => ingestOne(blob, path, hint, lookup));
  ingestChain = task.catch(() => {});
  return task;
}

async function ingestOne(blob, path, hint, lookup=null) {
  if (blob.size > MAX_FILE) throw Error(PublicLocale.t('单本文件超过原型 64 MiB 安全限制'));
  const hash = await sha(blob);
  if(A61Core.isDeleted(state,hash))throw Object.assign(Error(PublicLocale.t('已删除版本，默认跳过；可从最近删除恢复')),{code:'DELETED_VERSION'});
  const duplicate = lookup?lookup.byHash(hash):FicArchiveDomain.findVersionByHash(state.works, hash);
  if (duplicate) {
    const {work, version} = duplicate;
    const previous = version.locations;
    version.locations = uniq([...arr(version.locations), path]);
    try {
      await save({work});
    } catch (error) {
      version.locations = previous;
      error.isPersistence = true;
      throw error;
    }
    rememberFile(hash, blob);
    return 'duplicate';
  }

  const version = await parseBook(blob, path, hint, hash);
  if (queue?.running) queue.parsed = (queue.parsed || 0) + 1;
  const result = await commitParsedVersion(version,lookup);
  rememberFile(version.hash, blob);
  return result;
}

async function commitParsedVersion(version,lookup=null) {
  if(A61Core.isDeleted(state,version.hash))return 'deleted';
  const matches = lookup?lookup.matching(version):FicArchiveDomain.matchingWorks(state.works, version);
  let work = matches.length === 1 ? matches[0] : null;
  const newWork = !work;
  if (!work) {
    const canonicalId = version.aoId && 'ao3-' + version.aoId;
    const occupied = canonicalId && (lookup?lookup.byId(canonicalId):state.works.find(item => item.id === canonicalId));
    const reserved = A61Core.reservesWorkId(state,canonicalId);
    const reason = version.identityConflict ? 'identity-conflict' :
      matches.length > 1 ? 'ambiguous-work' : occupied ? 'occupied-id' :
      reserved ? 'archived-work-id' : null;
    work = {
      id: canonicalId && !reason ? canonicalId : uuid(),
      versions: [],
      added: Date.now(),
      status: '未读',
      translation: '未知',
      ending: '未知',
      customTags: []
    };
    if (reason) {
      work.associationReview = {
        reason,
        originalId: version.aoId || '',
        candidateIds: uniq([...matches.map(item => item.id), ...(occupied ? [occupied.id] : [])])
      };
    }
  }
  const next={...work,versions:[...work.versions,version]};
  try{await save({work:next})}catch(error){error.isPersistence=true;throw error}
  if(newWork)state.works.push(next);else work.versions=next.versions;
  lookup?.register(newWork?next:work,version);
  return 'success';
}

/* Local import staging uses metadata only. Never place pending versions in state.works. */
let pendingSyncRunning=false, pendingEntries=[], pendingError='', pendingBlocked=false;
async function refreshPending(redraw=true){pendingEntries=await pendingList();if(redraw&&page==='import')renderImport();return pendingEntries}
function makePending(version,path){
  const allowed='formatNotice bodyHash bodyHashMethod bodyCount bodyCountUnit bodyCountEvidence bodyCountLanguage parserVersion fileAuthors roleEvidence roleHintConflict sourceWords seriesEntries authorAccounts translators originalAuthorKnown identityConflict languageRaw originalLanguage wordUnit title authors authorUrl url currentUrl aoId currentId language summary rating fandoms relationships characters warnings tags tagSource additionalTags series category words updated published kind chapters declaredChapters total complete sourceComplete fileComplete chapterEvidence chapterMismatch format filename path hash size locations source added'.split(' ');
  const cleanVersion=Object.fromEntries(allowed.filter(k=>Object.hasOwn(version,k)).map(k=>[k,structuredClone(version[k])]));
  cleanVersion.path=path;cleanVersion.locations=[path];cleanVersion.source='local';
  if(!/^[a-f0-9]{64}$/.test(cleanVersion.hash||''))throw Error(PublicLocale.t('文件指纹无效'));
  return {id:JSON.stringify([cleanVersion.hash,path]),version:cleanVersion,path,created:Date.now()};
}
async function commitPending(entry,lookup=null){
  const version=structuredClone(entry.version), path=entry.path;
  if(A61Core.isDeleted(state,version.hash))return 'deleted';
  const duplicate=lookup?lookup.byHash(version.hash):FicArchiveDomain.findVersionByHash(state.works,version.hash);
  if(duplicate){
    const {work,version:existing}=duplicate;
    const previous=existing.locations;
    const next=uniq([...arr(previous),path]);
    if(JSON.stringify(next)!==JSON.stringify(arr(previous))){existing.locations=next;try{await save({work})}catch(error){existing.locations=previous;throw error}}
    return 'duplicate';
  }
  return commitParsedVersion(version,lookup);
}
async function reimportDeletedFile(blob,path,hash,lookup,confirmedHashes,savedWorkIds){
  if(!(globalThis.A612UI?await A612UI.confirmReimport(path,queue):confirm(PublicLocale.format("此文件曾从书库删除：\n{0}\n是否重新导入？将使用新版解析器重新读取作者、简介、标签、语言、章节等信息，不恢复旧的提取结果。取消将跳过此文件。保留原文件与译文缓存。",(path)))))throw Object.assign(Error(PublicLocale.t('用户选择跳过已删除文件')),{code:'DELETED_VERSION'});
  if(storageMode!=='local'||pendingBlocked||pendingEntries.length||editBusy||bulkRunning||pendingSyncRunning)throw Error(PublicLocale.t('请先完成其他保存或待同步任务，再重新导入'));
  const version=await parseBook(blob,path,'unknown',hash); // explicit fresh parse, not old hint or tombstone metadata
  if(version.hash!==hash)throw Error(PublicLocale.t('重新解析指纹不一致'));
  if(storageMode!=='local'||pendingBlocked||pendingEntries.length||editBusy||bulkRunning||pendingSyncRunning)throw Error(PublicLocale.t('请先完成其他保存或待同步任务，再重新导入'));
  if(queue?.running)queue.parsed++;
  editBusy=true;
  try{
    const next=structuredClone(state),id=A61Core.reimport(next,version);
    const records=stateRecords(next).filter(r=>r.collection==='settings'||r.collection==='works'&&r.id===id);
    const run=()=>persistRecords(records,false,false),task=saveChain.then(run,run);saveChain=task.catch(()=>{});
    await task;state=next;
    if(lookup)Object.assign(lookup,FicArchiveDomain.createImportLookup(state.works));
    rememberFile(hash,blob);confirmedHashes?.add(hash);savedWorkIds?.add(id);
    return 'success';
  }catch(e){e.isPersistence=true;throw e}finally{editBusy=false}
}
async function stageLocalImport(blob,path,hint,lookup=null,confirmedHashes=null,savedWorkIds=null,manualReimport=false){
  if(blob.size>MAX_FILE)throw Error(PublicLocale.t('单本文件超过 64 MiB 安全限制'));
  const hash=(typeof A4Files!=='undefined'?A4Files.verifiedFingerprint?.(blob):null)||await sha(blob), id=JSON.stringify([hash,path]);
  if(A61Core.isDeleted(state,hash)){if(manualReimport)return reimportDeletedFile(blob,path,hash,lookup,confirmedHashes,savedWorkIds);throw Object.assign(Error(PublicLocale.t('已删除版本，默认跳过；可手动选择文件重新导入')),{code:'DELETED_VERSION'});}
  let entry=pendingEntries.find(x=>x.id===id);
  if(!entry){
    const known=lookup?lookup.byHash(hash):FicArchiveDomain.findVersionByHash(state.works,hash);
    if(known&&['cloud','local'].includes(storageMode)&&!pendingBlocked&&arr(known.version.locations).includes(path)){rememberFile(hash,blob);confirmedHashes?.add(hash);return 'duplicate'}
    const version=await parseBook(blob,path,hint,hash);
    if(queue?.running)queue.parsed++;
    // Persist before attempting network; on failure do not claim staging success.
    entry=makePending(version,path);await pendingWrite(entry);pendingEntries.push(entry);
  }
  rememberFile(hash,blob);
  if(pendingBlocked||!['cloud','local'].includes(storageMode))return 'pending';
  try{
    const result=await commitPending(entry,lookup);
    await pendingWrite(entry,true);
    pendingEntries=pendingEntries.filter(x=>x.id!==id);
    confirmedHashes?.add(hash);
    if(result==='success'&&savedWorkIds){
      const saved=lookup?lookup.byHash(hash):FicArchiveDomain.findVersionByHash(state.works,hash);
      if(saved?.work)savedWorkIds.add(saved.work.id);
    }
    return result;
  }
  catch(error){pendingBlocked=true;pendingError='写入未确认：'+error.message+'。待同步元数据仍保留，请刷新恢复连接后重试。';return 'pending'}
}
async function syncPending(){
  if(pendingSyncRunning||queue?.running||(typeof scanning!=='undefined'&&scanning)|| (typeof editBusy!=='undefined'&&editBusy)|| (typeof bulkRunning!=='undefined'&&bulkRunning))return;
  if(pendingBlocked||!['cloud','local'].includes(storageMode)){notify(PublicLocale.t('请刷新网页恢复连接后同步。待同步记录已保存在本机。'),true);return}
  pendingSyncRunning=true;pendingBlocked=false;pendingError='';let ok=0;
  try{await refreshPending();const lookup=FicArchiveDomain.createImportLookup(state.works);for(const entry of [...pendingEntries]){await commitPending(entry,lookup);await pendingWrite(entry,true);pendingEntries=pendingEntries.filter(x=>x.id!==entry.id);ok++;if(page==='import'&&(ok===1||ok%50===0))notify(PublicLocale.format("正在同步 {0} 条；剩余 {1} 条",(ok),(pendingEntries.length)))}}
  catch(error){pendingBlocked=true;pendingError='同步暂停：'+error.message+'。请刷新并重试，已确认保存的记录不会重复入库。'}
  finally{pendingSyncRunning=false;await refreshPending().catch(()=>{});notify(PublicLocale.phrase`本次确认 ${ok} 条，剩余 ${pendingEntries.length} 条。${pendingError}`,!!pendingError)}
}
const baseImportRender=typeof renderImport==='function'?renderImport:null;
if(baseImportRender)renderImport=function(){baseImportRender();if(!pendingEntries.length&&!pendingError&&!pendingBlocked)return;const panel=document.createElement('div');panel.className='panel';panel.innerHTML=PublicLocale.markup`<h3>本机待同步队列（${pendingEntries.length}）</h3><p class="muted">已解析但尚未确认入库的元数据单独保存于此浏览器。不会计入正式书库；关闭后可恢复，不含原文件。清除浏览器数据会丢失此队列。</p>${pendingError?`<p class="notice">${E(pendingError)}</p>`:''}<div class="row"><button id="pendingSync" ${pendingSyncRunning||queue?.running||pendingBlocked||!pendingEntries.length||!['cloud','local'].includes(storageMode)?'disabled':''}>${pendingSyncRunning?'同步中':'同步待处理记录'}</button><button id="pendingReconnect" ${pendingSyncRunning||queue?.running?'disabled':''}>刷新连接</button><button id="pendingExport" ${pendingEntries.length?'':'disabled'}>导出待同步元数据</button></div>${queue?PublicLocale.markup`<p>本批待同步：${queue.pending||0}（不计入成功或失败）</p>`:''}${pendingEntries.slice(0,60).map(x=>PublicLocale.markup`<details class="listrow"><summary>${E(x.version.title||x.path)} · 待同步</summary><p>${E(arr(x.version.authors).join('、'))}</p><p>${E(x.version.summary||'暂无简介')}</p><p>${E(arr(x.version.tags).join(' · '))}</p><p class="muted">${E(x.path)}</p></details>`).join('')}${pendingEntries.length>60?PublicLocale.markup('<p>此处预览前60条；同步及导出处理全部记录。</p>'):''}`;$('view').prepend(panel);$('pendingSync').onclick=syncPending;$('pendingReconnect').onclick=()=>location.reload();$('pendingExport').onclick=()=>downloadBlob(new Blob([JSON.stringify({schema:1,type:'pending-imports',entries:pendingEntries},null,2)],{type:'application/json'}),'FicArchive_pending_imports.json')};
let lastSelection=[];
async function saveImportProgress(){if(!['local','cloud'].includes(storageMode)||pendingBlocked)return;state.jobs||=[];let record={id:queue.id,type:'import',updated:Date.now(),total:queue.total,done:queue.done,saved:queue.ok,savedWorkIds:[...queue.savedWorkIds],...(queue.a64Before?{newWorkIds:[...queue.savedWorkIds].filter(id=>!queue.a64Before.has(id))}:{}),duplicates:queue.dup,failed:queue.fail,skipped:queue.skipped||0,skips:queue.skips||[],parsed:queue.parsed,pending:queue.pending,errors:queue.errors,state:cancelled?'paused':queue.running?'running':'complete'};let i=state.jobs.findIndex(x=>x.id===record.id);let old=state.jobs[i];if(i>=0)state.jobs[i]=record;else state.jobs.push(record);try{await save({record:{collection:'jobs',id:record.id,value:record}})}catch(e){if(i>=0)state.jobs[i]=old;else state.jobs=state.jobs.filter(x=>x!==record);throw e}}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function importFiles(list){await globalThis.ficArchiveReady;if(queue?.running||pendingSyncRunning||editBusy||bulkRunning||(typeof scanning!=='undefined'&&scanning))return notify(PublicLocale.t('请先完成当前操作'),true);globalThis.ficA712ImportOrigin='batch';let hint=importKind,tasks=[],errors=[];scanning=true;try{await refreshPending(false);lastSelection=list;for(let {file,path} of list){if(/\.(epub|html?|htm|txt|docx|fb2|pdf|mobi|azw3|rtf|mhtml|mht)$/i.test(path))tasks.push({file,path});else if(/\.zip$/i.test(path)){try{let z=await new Zip(file).init();for(let entry of z.entries)if(/\.(epub|html?|htm|txt|docx|fb2|pdf|mobi|azw3|rtf|mhtml|mht)$/i.test(entry.name))tasks.push({z,entry,path:path+'/'+entry.name})}catch(e){errors.push(path+': '+e.message)}}}}finally{scanning=false}queue={id:uuid(),a64Before:new Set(state.works.map(w=>w.id)),confirmedHashes:new Set(),savedWorkIds:new Set(),selected:list.length,parsed:0,total:tasks.length+errors.length,done:errors.length,ok:0,dup:0,pending:0,fail:errors.length,skipped:0,skips:[],errors,running:true,current:''};paused=false;cancelled=false;const lookup=FicArchiveDomain.createImportLookup(state.works);page='import';render();for(let task of tasks){while(paused&&!cancelled)await sleep(150);if(cancelled)break;queue.current=task.path;paintImportProgress();try{let blob=task.file||await task.z.read(task.entry);let r=await stageLocalImport(blob,task.path,hint,lookup,queue.confirmedHashes,queue.savedWorkIds,true);queue[r==='duplicate'?'dup':r==='pending'?'pending':r==='deleted'?'skipped':'ok']++}catch(e){if(['NON_NOVEL','DELETED_VERSION'].includes(e.code)){queue.skipped++;queue.skips.push(task.path+': '+e.message)}else{queue.fail++;queue.errors.push(task.path+': '+e.message)}if(e.name==='QuotaExceededError'||e.name==='InvalidStateError'){cancelled=true;queue.current='本机存储异常，尚未保存的文件需要重新选择'}}queue.done++;if(queue.done%10===0||queue.done===queue.total){try{await saveImportProgress()}catch(e){cancelled=true;pendingBlocked=true;pendingError='导入记录写入未确认：'+e.message}}paintImportProgress();await sleep(0)}queue.running=false;await saveImportProgress().catch(()=>{});queue.current=cancelled?'已取消；未解析文件需要重新选择':'处理完成；待同步数据不计入正式入库';render();notify(PublicLocale.phrase`本批成功 ${queue.ok}，重复 ${queue.dup}，待同步 ${queue.pending}，已跳过 ${queue.skipped||0}，失败 ${queue.fail}。`)}

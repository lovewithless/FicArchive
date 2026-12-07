/* L2 local-only confirmed state transactions. No server, no original-file writes. */
async function localStateEdit(plan,{blockDeleted=false}={}){
  assertEditAvailable();if(editBusy||bulkRunning)throw Error(PublicLocale.t('正在保存，请稍后'));
  editBusy=true;
  try{
    const next=structuredClone(state);
    const result=plan(next);
    const records=stateRecords(next);
    const run=()=>persistRecords(records,true,blockDeleted);
    const task=saveChain.then(run,run);saveChain=task.catch(()=>{});
    await task;state=next;return result;
  }finally{editBusy=false}
}
function validateLocalMerge(input){
  if(!input||input.schema!==1||!Array.isArray(input.works))throw Error(PublicLocale.t('不是有效的书库备份文件'));
  const obj=structuredClone(input),object=x=>x&&typeof x==='object'&&!Array.isArray(x);
  const ids=new Set(),hashes=new Set();
  for(const w of obj.works){
    if(!object(w)||typeof w.id!=='string'||!w.id||ids.has(w.id)||!Array.isArray(w.versions)||!w.versions.length)throw Error(PublicLocale.t('备份含无效或重复作品 ID'));ids.add(w.id);
    for(const v of w.versions){if(!object(v)||typeof v.title!=='string'||typeof v.hash!=='string'||!v.hash||hashes.has(v.hash))throw Error(PublicLocale.t('备份含无效或重复文件指纹'));hashes.add(v.hash)}
  }
  if(obj.authors!==undefined&&(!object(obj.authors)||Object.values(obj.authors).some(x=>!object(x))))throw Error(PublicLocale.t('备份作者数据无效'));
  for(const c of ['sources','shelves'])if(obj[c]!==undefined&&(!Array.isArray(obj[c])||obj[c].some(x=>!object(x)||typeof x.name!=='string'||(c==='sources'&&typeof x.url!=='string'))))throw Error(PublicLocale.t('备份来源或书架数据无效'));
  return obj;
}
function planLocalMerge(next,obj){
  if(obj.works.some(w=>w.versions.some(v=>A61Core.isDeleted(next,v.hash))))throw Error(PublicLocale.t('旧备份含最近删除的版本，请先确认恢复'));
  // This is a conservative additive import, not full disaster recovery or sync.
  const counts={works:0,versions:0,authors:0,sources:0,shelves:0,skipped:0};
  const byId=new Map(next.works.map(w=>[w.id,w]));
  // Avoid linking imported records to the wrong existing source. Safe remapping is L3/L4.
  for(const item of obj.sources||[]){const sameId=item.id&&next.sources.find(x=>x.id===item.id),sameUrl=next.sources.find(x=>x.url===item.url);if((sameId&&sameId.url!==item.url)||(sameUrl&&item.id&&sameUrl.id!==item.id))throw Error(PublicLocale.format("备份来源 ID 与本机来源冲突，请先核对：{0}",(item.name)))}
  const workIdMap=new Map();
  const byHash=new Map(),byAO=new Map();
  const add=(map,k,w)=>{if(k){if(!map.has(k))map.set(k,new Set());map.get(k).add(w)}};
  function index(w){for(const v of w.versions){add(byHash,v.hash,w);if(!v.identityConflict)add(byAO,v.aoId,w)}}
  next.works.forEach(index);
  for(const incoming of obj.works){
    const hits=new Set();for(const v of incoming.versions){for(const w of byHash.get(v.hash)||[])hits.add(w);if(!v.identityConflict)for(const w of byAO.get(v.aoId)||[])hits.add(w)}
    const idHit=byId.get(incoming.id);if(idHit)hits.add(idHit);
    if(hits.size>1)throw Error(PublicLocale.format("备份存在跨作品关联冲突，请先人工核对：{0}",(incoming.id)));
    const existing=[...hits][0];
    if(existing){
      workIdMap.set(incoming.id,existing.id);
      const ao1=new Set(existing.versions.map(v=>v.aoId).filter(Boolean)),ao2=new Set(incoming.versions.map(v=>v.aoId).filter(Boolean));
      if(ao1.size&&ao2.size&&[...ao2].some(x=>!ao1.has(x)))throw Error(PublicLocale.format("备份存在原作 ID 冲突：{0}",(incoming.id)));
      const evidence=incoming.versions.some(v=>byHash.get(v.hash)?.has(existing)||(!v.identityConflict&&v.aoId&&byAO.get(v.aoId)?.has(existing)));
      if(!evidence)throw Error(PublicLocale.format("相同内部 ID 缺少文件或原作匹配证据：{0}",(incoming.id)));
      for(const v of incoming.versions){if(byHash.has(v.hash)){counts.skipped++;continue}existing.versions.push(v);counts.versions++}index(existing);
    }else{workIdMap.set(incoming.id,incoming.id);next.works.push(incoming);byId.set(incoming.id,incoming);index(incoming);counts.works++;counts.versions+=incoming.versions.length}
  }
  for(const [id,value]of Object.entries(obj.authors||{}))if(!Object.hasOwn(next.authors,id)){const record={...value};if(Array.isArray(record.representativeIds))record.representativeIds=[...new Set(record.representativeIds.map(k=>workIdMap.get(k)||k).filter(k=>byId.has(k)))];Object.defineProperty(next.authors,id,{value:record,enumerable:true,writable:true,configurable:true});counts.authors++}
  for(const c of ['sources','shelves'])for(const item of obj[c]||[]){if(next[c].some(x=>(item.id&&x.id===item.id)||(c==='sources'?x.url===item.url:x.name===item.name))){counts.skipped++;continue}item.id||=uuid();next[c].push(item);counts[c]++}
  return counts;
}
async function restoreLocalMerge(file){
  if(file.size>100*1024*1024)throw Error(PublicLocale.t('备份超过 100 MiB 安全限制'));
  const obj=validateLocalMerge(JSON.parse(await file.text()));
  if(!confirm(PublicLocale.t('合并索引备份？已有作品的私人备注、状态与相同文件记录优先保留。旧索引不恢复设置、待处理队列、扫描断点、译文缓存、词典或系统文件关联线索。关联冲突将取消整批。不会修改小说原文件。')))return;
  const counts=await localStateEdit(next=>planLocalMerge(next,obj),{blockDeleted:true});
  sessionFiles.clear();navigate('all');notify(PublicLocale.phrase`备份已合并：新增作品 ${counts.works}，新增文件版本 ${counts.versions}，新增作者 ${counts.authors}，来源 ${counts.sources}，书架 ${counts.shelves}。原有私人标记保留。`);
}

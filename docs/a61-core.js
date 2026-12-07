/* A6.1 pure maintenance rules. Only book records are changed, not files or translations. */
const A61Core=(()=>{
 const clone=x=>structuredClone(x), valid=h=>typeof h==='string'&&/^[a-f0-9]{64}$/.test(h), unknown=x=>!x||/^(unknown(?: author)?|未知|作者未知)$/i.test(String(x)), same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 function trash(s){return Array.isArray(s.settings?.a61Trash)?s.settings.a61Trash:[]}
 function isDeleted(s,h){return valid(h)&&trash(s).some(e=>e.versions.some(v=>v.hash===h))}
 function reservesWorkId(s,id){return !!id&&trash(s).some(e=>e.work.id===id)}
 function validateTrash(settings,activeHashes){
  if(settings?.a61Trash===undefined)return;
  if(!Array.isArray(settings.a61Trash))throw Error(PublicLocale.t('最近删除记录格式无效'));
  const ids=new Set(),hashes=new Set();
  for(const entry of settings.a61Trash){
   if(!entry||typeof entry.id!=='string'||!entry.id||ids.has(entry.id)||!Number.isFinite(entry.deletedAt)||
    !entry.work||typeof entry.work.id!=='string'||!entry.work.id||!Array.isArray(entry.versions)||!entry.versions.length)throw Error(PublicLocale.t('最近删除记录格式无效'));
   ids.add(entry.id);
   for(const v of entry.versions){
    if(!valid(v?.hash)||typeof v.title!=='string'||!v.title||hashes.has(v.hash)||activeHashes.has(v.hash))throw Error(PublicLocale.t('最近删除包含无效或重复文件指纹'));
    hashes.add(v.hash);
   }
  }
 }
 function remove(s,ids,hash=null){const targets=s.works.filter(w=>ids.includes(w.id));if(targets.length!==new Set(ids).size||!targets.length)throw Error(PublicLocale.t('作品已变化，请重新选择'));let entries=[];for(const w of targets){const versions=w.versions.filter(v=>!hash||v.hash===hash);if(!versions.length||versions.some(v=>!valid(v.hash)||v.demo))throw Error(PublicLocale.t('版本指纹无效'));const remaining=w.versions.filter(v=>!versions.includes(v));entries.push({id:uuid(),deletedAt:Date.now(),work:clone({...w,versions:[]}),versions:clone(versions)});if(remaining.length){w.versions=remaining;if(versions.some(v=>v.hash===w.preferredHash))delete w.preferredHash}else s.works=s.works.filter(x=>x.id!==w.id)}s.settings.a61Trash=[...trash(s),...entries];return entries.length}
 function restore(s,id){const e=trash(s).find(x=>x.id===id);if(!e)throw Error(PublicLocale.t('删除记录不存在'));const hashes=new Set(s.works.flatMap(w=>w.versions.map(v=>v.hash)));if(e.versions.some(v=>hashes.has(v.hash)))throw Error(PublicLocale.t('已有相同文件，不能重复恢复；请核对现有作品'));let w=s.works.find(w=>w.id===e.work.id);if(w){let ids=new Set(w.versions.map(v=>v.aoId).filter(Boolean));if(ids.size&&e.versions.some(v=>v.aoId&&!ids.has(v.aoId)))throw Error(PublicLocale.t('目标作品身份已变化，不能直接恢复'));w.versions.push(...clone(e.versions))}else s.works.push({...clone(e.work),versions:clone(e.versions)});s.settings.a61Trash=trash(s).filter(x=>x.id!==id);return e.work.id}
 function restoreMany(s,ids){const restored=[],failed=[];for(const id of [...new Set(ids)]){try{restore(s,id);restored.push(id)}catch(e){failed.push({id,reason:e.message})}}return {restored,failed}}
 function reimport(s,parsed){
  if(!valid(parsed?.hash)||parsed.demo||parsed.identityConflict)throw Error(PublicLocale.t('重新解析的身份不可靠，保留最近删除记录'));
  const hits=trash(s).filter(e=>e.versions.some(v=>v.hash===parsed.hash));
  if(hits.length!==1||hits[0].versions.filter(v=>v.hash===parsed.hash).length!==1)throw Error(PublicLocale.t('删除记录已变化或存在冲突，请重新核对'));
  if(s.works.some(w=>w.versions.some(v=>v.hash===parsed.hash)))throw Error(PublicLocale.t('已有相同文件，不能重复入库'));
  const e=hits[0],old=e.versions.find(v=>v.hash===parsed.hash);
  if(old.aoId&&parsed.aoId&&old.aoId!==parsed.aoId||old.currentId&&parsed.currentId&&old.currentId!==parsed.currentId)throw Error(PublicLocale.t('原作身份不一致，保留最近删除记录'));
  const matches=FicArchiveDomain.matchingWorks(s.works,parsed),sameId=s.works.find(w=>w.id===e.work.id);
  if(matches.length>1||sameId&&(matches.some(w=>w!==sameId)||sameId.versions.some(v=>
   v.identityConflict||v.aoId&&parsed.aoId&&v.aoId!==parsed.aoId)))throw Error(PublicLocale.t('存在多个候选或原作品身份已变化，请核对后再导入'));
  const fresh=clone(parsed); // never copy old extracted role/author/word count
  fresh.locations=[...new Set([...(old.locations||[]),...(fresh.locations||[])])];
  if(Array.isArray(old.driveLocations))fresh.driveLocations=clone(old.driveLocations);
  if(old.kindManual){fresh.kind=old.kind;fresh.kindManual=true;if(old.kind!=='original')fresh.originalAuthorKnown=false;}
  if(old.languageOverride)fresh.languageOverride=old.languageOverride;
  let w=sameId;
  if(!w){
   w={...clone(e.work),versions:[]};
   if(w.preferredHash!==fresh.hash)delete w.preferredHash;
   delete w.associationReview;
   if(matches.length)w.associationReview={reason:'a61-reimport-review',originalId:parsed.aoId||'',candidateIds:matches.map(candidate=>candidate.id)};
   s.works.push(w);
  }
  w.versions.push(fresh);
  s.settings.a61Trash=trash(s).flatMap(x=>{if(x.id!==e.id)return [x];const remaining=x.versions.filter(v=>v.hash!==fresh.hash);return remaining.length?[{...x,versions:remaining}]:[]});
  return w.id;
 }
 function repair(v,p,options={}){if(!valid(v.hash)||v.hash!==p.hash)throw Error(PublicLocale.t('原文件 SHA-256 不一致'));if(v.identityConflict||p.identityConflict)return {blocked:true,patch:{},review:[{field:'identity',reason:'身份冲突，需人工核对'}]};if(v.aoId&&p.aoId&&v.aoId!==p.aoId||v.currentId&&p.currentId&&v.currentId!==p.currentId)return {blocked:true,patch:{},review:[{field:'identity',reason:'AO3 ID 不一致，保留旧记录'}]};
  const prepared={...v},changes={};const trusted=p.roleEvidence==='recognized-foreign-export'&&p.kind==='original'&&p.originalAuthorKnown===true&&p.aoId;
  if(trusted&&!v.kindManual&&(!v.kind||v.kind==='unknown'||v.kind==='translation'||v.kind==='proofread')){for(const k of ['kind','originalLanguage','aoId','url','currentId','currentUrl'])if(p[k]!==undefined&&p[k]!==''&& !same(v[k],p[k]))changes[k]=p[k]}
  if(trusted&&(!v.kindManual||v.kind==='original')){if(!v.aoId)Object.assign(changes,{aoId:p.aoId,url:p.url});if(!v.currentId&&p.currentId)Object.assign(changes,{currentId:p.currentId,currentUrl:p.currentUrl});if(!v.authors?.length||v.authors.every(unknown))changes.authors=p.authors;if(same(v.authors,p.authors)||changes.authors){if(v.originalAuthorKnown!==true)changes.originalAuthorKnown=true;if(!v.authorAccounts?.length&&p.authorAccounts?.length)changes.authorAccounts=p.authorAccounts;if(!v.authorUrl&&p.authorUrl)changes.authorUrl=p.authorUrl}}
  // New AO3-specific format headers are independently verified by the bounded parser. Only fill missing identity here.
  const formatHeader=['PDF','MOBI','AZW3'].includes(v.format)&&p.format===v.format&&p.parserVersion===11&&p.ao3HeaderVerified===true&&/^\d+$/.test(p.aoId||'')&&p.currentId===p.aoId&&p.url==='https://archiveofourown.org/works/'+p.aoId;
  if(formatHeader&&!v.kindManual&&!['translation','proofread'].includes(v.kind)){for(const k of ['aoId','url','currentId','currentUrl'])if(!v[k]&&p[k])changes[k]=p[k];if(!v.authors?.length||v.authors.every(unknown))changes.authors=p.authors;}
  Object.assign(prepared,changes);if(prepared.kindManual&&prepared.kind!==p.kind)p={...p,kind:prepared.kind,originalLanguage:prepared.originalLanguage,originalAuthorKnown:prepared.kind==='original'?p.originalAuthorKnown:false};
  // Parser upgrade fills missing fields. Differing known metadata remains for review.
  const plan=FicArchiveDomain.planMetadataRepair(prepared,p);if(plan.blocked)return plan;const patch={...changes,...plan.patch};if(p.tagSource==='explicit'&&Array.isArray(p.additionalTags)&&p.hash===v.hash){if(v.tagSource!=='explicit'||JSON.stringify(v.additionalTags)!==JSON.stringify(p.additionalTags)){patch.tagSource='explicit';patch.additionalTags=p.additionalTags.slice();const combined=[...new Set([...(Array.isArray(v.tags)?v.tags:[]),...p.additionalTags])];if(!same(v.tags,combined))patch.tags=combined;}}else if(p.tagSource==='mixed'&&!v.tagSource&&p.hash===v.hash)patch.tagSource='mixed';const formatReplacements=[];
  // Opt-in single-file preview only. Batch repair keeps its previous conservative semantics.
  if(formatHeader&&options.refreshFormat===true&&(Number(v.parserVersion||0)<11||v.ao3HeaderVerified!==true)&&!v.kindManual&&!v.languageOverride){
   for(const k of ['title','summary','rating','authors','fandoms','relationships','characters','warnings','category','tags','additionalTags','tagSource','words','published','updated','formatNotice']){
    const candidate=p[k];if(candidate==null||candidate===''||Array.isArray(candidate)&&!candidate.length||same(v[k],candidate))continue;
    if(v[k]!=null&&v[k]!==''&&(!Array.isArray(v[k])||v[k].length))formatReplacements.push({field:k,previous:v[k],candidate});
    patch[k]=clone(candidate);
   }
   patch.ao3HeaderVerified=true;
  }
  if(Object.keys(patch).length){patch.parserVersion=p.parserVersion;patch.roleEvidence=p.roleEvidence;patch.fileAuthors=p.fileAuthors;patch.roleHintConflict=p.roleHintConflict;patch.a61Previous={...(v.a61Previous||{}),...Object.fromEntries(Object.keys(patch).filter(k=>k!=='a61Previous'&&!Object.hasOwn(v.a61Previous||{},k)).map(k=>[k,v[k]??null]))}}return {...plan,patch,formatReplacements};
 }
 function issue(w){let m=FicArchiveDomain.workMeta(w);return !m.authors?.length||m.authors.every(unknown)||!m.summary||!m.rating||!m.tags?.length||!m.url||!Number.isFinite(m.chapters)||FicArchiveDomain.originalLanguage(w)==='unknown'||w.versions.some(v=>!Number.isFinite(v.words)&&!Number.isFinite(v.bodyCount)||v.kind==='translation'&&v.language==='en'&&!v.originalAuthorKnown)}
 function checkMerge(s,records){const current=new Set(trash(s).flatMap(e=>e.versions.map(v=>v.hash)));const prefs=records.find(r=>r.collection==='settings')?.value;const kept=new Set(trash({settings:prefs}).flatMap(e=>e.versions.map(v=>v.hash)));for(const h of current)if(!kept.has(h))throw Error(PublicLocale.t('合并会丢失本机最近删除记录，已取消；请先核对备份'));for(const r of records.filter(r=>r.collection==='works'))for(const v of r.value.versions)if(current.has(v.hash)||kept.has(v.hash))throw Error(PublicLocale.t('合并会恢复已删除版本，请先通过最近删除明确恢复'));}
 return {trash,isDeleted,reservesWorkId,validateTrash,remove,restore,restoreMany,reimport,repair,issue,checkMerge};
})();

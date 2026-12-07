/* A6.0 read-only health metrics and backup preview. No I/O or paid requests. */
const A60Core=(()=>{
 const summarize=(payload,rows,associations)=>{const lib=LocalBackup.summary(payload),count=k=>rows.filter(r=>r.kind===k).length;return {...lib,translations:rows.length,deepseek:count('deepseek'),manual:count('manual'),terms:count('term'),folders:associations?.folders?.length||0,links:associations?.items?.length||0}};
 const summaryText=s=>PublicLocale.format('{0} 部作品 / {1} 版本 / {2} 作者记录 / {3} 待处理；译文记录 {4}（在线机器译文 {5}，人工 {6}，术语 {7}）；目录线索 {8} / 文件关联线索 {9}',
  s.works,s.versions,s.authors,s.pending,s.translations,s.deepseek,s.manual,s.terms,s.folders,s.links);
 function health(works,rows,links){const T=A2TranslationCore,D=FicArchiveDomain,visible=works.filter(w=>!w.hidden&&!w.demo),jobs=T.jobs(visible,D.workMeta),audit=T.audit(jobs,rows,new Map(),T.dictionary(rows,T.termTexts(works,D.workMeta)));return {missingTranslations:audit.missing.length,suspects:audit.suspect.length,duplicates:D.duplicateCandidates(visible).length,missingMetadata:visible.filter(w=>D.missingFields(w).length).length,missingLinks:links?links.missing.length:null,unavailable:links?.unavailable?.length??null,versions:visible.reduce((n,w)=>n+w.versions.length,0)}}
 function translationPlan(local,remote){const map=new Map(local.map(x=>[x.id,x]));let added=0,identical=0,conflicting=0;for(const row of remote){const old=map.get(row.id);if(!old)added++;else if(old.value===row.value)identical++;else conflicting++;}return{added,identical,conflicting};}
 return {summarize,summaryText,health,translationPlan};
})();
/* Owner: parser/frontend conversation. Pure functions; no network or storage. */
(()=>{
const {arr,uniq,norm,authorKey,split}=FicArchiveShared;
// Read-only, synchronous render scope. Never retain cached data across a write or await.
let readScope=null;
function withReadSnapshot(fn){if(readScope)return fn();readScope=new Map;try{return fn()}finally{readScope=null}}
function memo(name,key,compute){if(!readScope)return compute();let c=readScope.get(name);if(!c){c=new Map;readScope.set(name,c)}if(!c.has(key))c.set(key,compute());return c.get(key)}
const numeric=n=>Number.isFinite(n)&&n>=0?n:-1;
// Use the original calendar day even if a source timestamp has an offset.
function calendarDate(value){
 if(typeof value!=='string')return '';
 const raw=value.trim();
 const match=/^(\d{4}-\d{2}-\d{2})(?:T.*)?$/.exec(raw);
 if(!match||match[1].startsWith('0000')||!Number.isFinite(Date.parse(raw)))return '';
 const day=new Date(match[1]+'T00:00:00Z');
 return day.toISOString().slice(0,10)===match[1]?match[1]:'';
}
function originalWorkDate(work,key,meta=workMeta(work)){
 if(key!=='published'&&key!=='updated')return '';
 if(Object.hasOwn(work.override||{},key))return calendarDate(work.override[key]);
 if(!arr(work.versions).some(version=>version.kind==='original'))return '';
 return calendarDate(meta[key]);
}
const date=s=>/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(String(s||''))&&Number.isFinite(Date.parse(s))?Date.parse(s):-1;
const langKey=s=>{let k=String(s||'').trim().toLowerCase().replace(/_/g,'-');return ['zh-cn','zh-hans','zh-sg'].includes(k)?'zh-cn':['zh-tw','zh-hant','zh-hk','zh-mo'].includes(k)?'zh-tw':k||'unknown'};
// A human correction is separate from the extracted code and never changes identity.
const validLanguageCode=s=>typeof s==='string'&&(/^[a-z]{2,3}(?:-[a-z0-9]{1,8})*$/i.test(s.trim().replace(/_/g,'-'))||s.trim().toLowerCase()==='unknown');
function effectiveLanguage(v){return langKey(validLanguageCode(v?.languageOverride)?v.languageOverride:v?.language)}
function languageSelection(value){return uniq((Array.isArray(value)?value:String(value||'').split(/[,;\n]+/)).filter(x=>typeof x==='string'&&x.trim()).map(x=>langKey(x.trim())))}
function versionMatchesScope(v,f,ls=languageSelection(f.language)){return (!ls.length||ls.includes(effectiveLanguage(v)))&&(!f.format||v.format===f.format)&&(!f.source||(f.source==='unlinked'?!arr(v.driveLocations).length:arr(v.driveLocations).some(l=>l.sourceId===f.source)))}
function versionScopeMatches(vs,f,ls=languageSelection(f.language)){const matches=vs.filter(v=>versionMatchesScope(v,f,ls));return f.languageMode==='all'&&ls.length?ls.every(l=>matches.some(v=>effectiveLanguage(v)===l)):matches.length>0}
const compareVersions=(a,b)=>numeric(b.chapters)-numeric(a.chapters)||Number(b.fileComplete===true)-Number(a.fileComplete===true)||date(b.updated)-date(a.updated)||String(a.hash||'').localeCompare(String(b.hash||''));
// Length display never borrows a translation's declared count as the original word count.
function countLanguageMatches(a,b){a=langKey(a);b=langKey(b);return a===b||(/^zh(?:-|$)/.test(a)&&/^zh(?:-|$)/.test(b))}
function versionLength(v){let lang=effectiveLanguage(v),raw=langKey(v.language),changed=lang!==raw,declared=Number.isSafeInteger(v.words)&&v.words>=0,countLang=validLanguageCode(v.bodyCountLanguage)?v.bodyCountLanguage:raw,observed=Number.isSafeInteger(v.bodyCount)&&v.bodyCount>0&&v.bodyCountEvidence==='recognized-chapter-text'&&countLanguageMatches(countLang,lang);let chinese=/^zh(?:-|$)/.test(lang),unit=chinese?'han':'words';if(changed&&!countLanguageMatches(raw,lang)){if(observed&&lang!=='unknown'&&v.bodyCountUnit===unit)return {value:v.bodyCount,unit:chinese?'汉字':'词',evidence:'正文估算（修正语言）'};return {value:null,unit:'',evidence:'语言已人工修正，原统计待重新核对'}}if(chinese&&observed&&v.bodyCountUnit==='han')return {value:v.bodyCount,unit:'汉字',evidence:'正文估算'};if(declared&&v.kind==='original'&&!chinese&&lang!=='unknown'&&!/未核实/.test(v.wordUnit||''))return {value:v.words,unit:'词',evidence:'文件标注'};if(observed&&v.bodyCountUnit==='words'&&!chinese&&lang!=='unknown')return {value:v.bodyCount,unit:'词',evidence:'正文估算'};if(declared)return {value:v.words,unit:'',evidence:'文件标注，单位或所属版本未核实'};return {value:null,unit:chinese?'汉字':'',evidence:'未知'}}

function workLengths(w){let original=arr(w.versions).filter(v=>v.kind==='original').sort(compareVersions)[0];let main=original?versionLength(original):{value:null,unit:'',evidence:'未收录可确认的原版'};if(!original){let l=originalLanguage(w),c=arr(w.versions).filter(v=>v.aoId&&!v.identityConflict&&Number.isSafeInteger(v.sourceWords)&&v.sourceWords>=0&&langKey(v.originalLanguage)===l);let ids=uniq(c.map(v=>v.aoId)),counts=[...new Set(c.map(v=>v.sourceWords))];if(l!=='unknown'&&!/^zh(?:-|$)/.test(l)&&ids.length===1&&counts.length===1)main={value:counts[0],unit:'词',evidence:'译本明确标注的原作词数'};}if(original&&!isChinese(original)&&Object.hasOwn(w.override||{},'words')){let n=w.override.words;main=Number.isSafeInteger(n)&&n>=0?{value:n,unit:main.unit==='词'?'词':'',evidence:'人工标注'}:{value:null,unit:'',evidence:'未知'}}return {original:main,versions:groupVersions(w).map(g=>g[0]).filter(v=>v.kind!=='original').map(v=>({language:effectiveLanguage(v),kind:v.kind,length:versionLength(v)}))}}
// New explicit length modes use only comparable counts; legacy saved filters remain readable.
function comparableLength(w,mode,filters={}){let unit=mode.endsWith('-han')?'汉字':'词';if(mode.startsWith('original-')){let m=workLengths(w).original;return m.unit===unit?m.value:null}const selection=languageSelection(filters.language),vs=arr(w.versions).filter(v=>versionMatchesScope(v,filters,selection));let groups=groupVersions({versions:vs});let values=groups.map(g=>versionLength(g[0])).filter(m=>m.unit===unit&&m.value!=null).map(m=>m.value);return values.length?Math.max(...values):null}
const explicitLengthMode=k=>['original-words','original-han','version-han','version-words'].includes(k);
function groupVersions(w){return memo('groupVersions',w,()=>groupVersionsRaw(w))}
function groupVersionsRaw(w){const groups=new Map;for(const v of arr(w.versions)){const k=effectiveLanguage(v)+'|'+(v.kind||'unknown');if(!groups.has(k))groups.set(k,[]);groups.get(k).push(v)}return [...groups.values()].map(vs=>vs.sort(compareVersions))}
// R6 display: Chinese translation, proofread and unknown-type Chinese copies share one visible group.
// Keep authoritative groupVersions and original raw types intact for historical and advanced management.
function displayVersionGroups(w){const map=new Map();for(const v of arr(w.versions)){const lang=effectiveLanguage(v),kind=isChinese(v)&&v.kind!=='original'?'chinese-edition':(v.kind||'unknown'),key=lang+'|'+kind;if(!map.has(key))map.set(key,[]);map.get(key).push(v)}return [...map.values()].map(vs=>vs.sort((a,b)=>Number(b.hash===w.preferredHash)-Number(a.hash===w.preferredHash)||compareVersions(a,b))).sort((a,b)=>Number(b[0]?.hash===w.preferredHash)-Number(a[0]?.hash===w.preferredHash));}
function originalLanguage(w){return memo('originalLanguage',w,()=>originalLanguageRaw(w))}
function originalLanguageRaw(w){const explicit=w.override?.originalLanguage;if(explicit!==undefined)return langKey(explicit);const confirmed=uniq(arr(w.versions).filter(v=>v.kind==='original'&&!v.identityConflict).map(effectiveLanguage).filter(x=>x!=='unknown'));if(confirmed.length)return confirmed.length===1?confirmed[0]:'unknown';const ls=uniq(arr(w.versions).map(v=>v.originalLanguage).filter(Boolean).map(langKey).filter(x=>x!=='unknown'));return ls.length===1?ls[0]:'unknown'}
function originalAuthorVersions(w){return arr(w.versions).filter(v=>v.originalAuthorKnown===true||(v.kind==='original'&&v.originalAuthorKnown!==false)).sort(compareVersions)}
function workMeta(w){return memo('workMeta',w,()=>workMetaRaw(w))}
function workMetaRaw(w){const vs=arr(w.versions).slice().sort(compareVersions);let v=vs.find(x=>x.kind==='original')||vs[0]||{};let authors=originalAuthorVersions(w).find(x=>arr(x.authors).length);let result={...v,language:effectiveLanguage(v)==='unknown'?'':effectiveLanguage(v),authors:authors?arr(authors.authors).slice():v.originalAuthorKnown===false?[]:arr(v.authors).slice(),originalAuthorKnown:authors?true:v.originalAuthorKnown,authorUrl:authors?.authorUrl||(!authors&&v.originalAuthorKnown!==false?v.authorUrl:'')||'',originalLanguage:originalLanguage(w),authorAccounts:w.override?.authors?[]:arr(authors?.authorAccounts||v.authorAccounts),};/* Fill only missing fields using an independently identified original of the same work and language. */const compatible=vs.filter(x=>x!==v&&x.kind==='original'&&!x.identityConflict&&v.aoId&&x.aoId===v.aoId&&effectiveLanguage(x)===effectiveLanguage(v));for(const k of ['summary','rating','fandoms','relationships','characters','warnings','tags','category']){if(result[k]==null||result[k]===''||Array.isArray(result[k])&&!result[k].length){if(k==='tags'&&result.tagSource==='explicit')continue;const found=compatible.find(x=>Array.isArray(x[k])?x[k].length:!!x[k]);if(found){result[k]=found[k];if(k==='tags'){delete result.additionalTags;delete result.tagSource;if(found.tagSource)result.tagSource=found.tagSource;if(Array.isArray(found.additionalTags))result.additionalTags=found.additionalTags}}}}Object.assign(result,w.override||{});if(Array.isArray(w.seriesOverride)){result.seriesEntries=validatedSeriesEntries(w.seriesOverride);result.series=uniq(result.seriesEntries.map(e=>e.name))}return result}
// Account IDs are only accepted when extracted from a trusted AO3 author link.
// A6.1.2: author identities are derived from the whole library, never rewrite raw names.
let authorIdentity=null;
function authorEntriesRaw(w){let m=workMeta(w);return arr(m.authors).filter(authorKey).map(name=>{let hits=uniq(arr(m.authorAccounts).filter(x=>norm(x.name)===norm(name)).map(x=>authorKey(x.account)).filter(Boolean));let account=hits.length===1?hits[0]:'';const chosen=w.override?.authors?.length===1&&w.privateAuthorName===name&&typeof w.privateAuthorKey==='string'&&/^(ao3:|name:).+/.test(w.privateAuthorKey)?w.privateAuthorKey:'';return {key:chosen|| (account?'ao3:'+account:'name:'+authorKey(name)),name,account:chosen.startsWith('ao3:')?chosen.slice(4):account,url:account?'https://archiveofourown.org/users/'+encodeURIComponent(account):''}})}
function buildAuthorIdentity(works,links=[]){
 const raw=new Map, evidence=new Map, keys=new Set, labels=new Map;
 const add=(k,a)=>{if(!k||!a)return;if(!evidence.has(k))evidence.set(k,new Set);evidence.get(k).add(a)};
 for(const w of arr(works)){const entries=authorEntriesRaw(w);raw.set(w,entries);for(const a of entries){keys.add(a.key);const nk='name:'+authorKey(a.name);keys.add(nk);if(!labels.has(a.key))labels.set(a.key,new Set);labels.get(a.key).add(a.name);if(a.account&&!w.privateAuthorKey){add(nk,a.key);add('name:'+a.account,a.key);const match=a.name.match(/^(.+?)\s*\(([^()]+)\)$/);if(match&&authorKey(match[2])===a.account)add('name:'+authorKey(match[1]),a.key);}}}
 const parent=new Map;const root=k=>{let seen=new Set;while(parent.has(k)&&!seen.has(k)){seen.add(k);k=parent.get(k)}return k};
 for(const [k,v] of evidence)if(v.size===1)parent.set(k,[...v][0]);
 for(const link of arr(links)){if(!link||typeof link.from!=='string'||typeof link.to!=='string'||!keys.has(link.from)||!keys.has(link.to))continue;const a=root(link.from),b=root(link.to);if(a===b)continue;if(a.startsWith('ao3:')&&b.startsWith('ao3:')){if(link.explicitAccounts===true)parent.set(a,b);continue}if(a.startsWith('ao3:'))parent.set(b,a);else parent.set(a,b)}
 const aliases=new Map, names=new Map;for(const k of keys){const r=root(k);if(!aliases.has(r))aliases.set(r,new Set);aliases.get(r).add(k);if(!names.has(r))names.set(r,new Set);for(const n of labels.get(k)||[])names.get(r).add(n);}
 return {raw,root,aliases,names,keys};
}
function configureAuthors(works,links){
 const results=memo('configuredAuthors',works,()=>new Map());
 if(!results.has(links))results.set(links,buildAuthorIdentity(works,links));
 authorIdentity=results.get(links);
 return authorIdentity;
}
function resolveAuthorKey(key){return authorIdentity?.root(key)||key}
function authorEntries(w){return memo('authorEntries',w,()=>{const list=authorIdentity?.raw.get(w)||authorEntriesRaw(w);return list.map(a=>{let key=resolveAuthorKey(a.key),account=key.startsWith('ao3:')?key.slice(4):'';return {...a,key,account,url:account?'https://archiveofourown.org/users/'+encodeURIComponent(account):'',aliases:[...(authorIdentity?.names.get(key)||[])]}})})}
function authorMatches(w,key){const target=resolveAuthorKey(key);return authorEntries(w).some(a=>a.key===target||(!String(key).startsWith('ao3:')&&!String(key).startsWith('name:')&&(authorKey(a.name)===authorKey(key)||a.aliases?.some(n=>authorKey(n)===authorKey(key))))) }
function authorDirectory(works){return memo('authorDirectory',works,()=>authorDirectoryRaw(works))}
function authorDirectoryRaw(works){let map=new Map,seen=new Map;for(let w of arr(works).filter(w=>!w.hidden)){for(let a of authorEntries(w)){let g=map.get(a.key);if(!g){g={key:a.key,account:a.account,url:a.url,names:[],works:[],aliases:[...(authorIdentity?.aliases.get(a.key)||[])]};map.set(a.key,g);seen.set(a.key,{ids:new Set,names:new Set})}let hit=seen.get(a.key);if(!hit.names.has(a.name)){hit.names.add(a.name);g.names.push(a.name)}if(!hit.ids.has(w.id)){hit.ids.add(w.id);g.works.push(w)}}}return [...map.values()].map(g=>{const preferred=g.works.flatMap(w=>authorIdentity?.raw.get(w)||authorEntriesRaw(w)).find(a=>a.key===g.key)?.name;if(preferred&&g.names.includes(preferred))g.names=[preferred,...g.names.filter(n=>n!==preferred)];return g}).sort((a,b)=>b.works.length-a.works.length||a.names[0].localeCompare(b.names[0]))}
function authorRecord(group,groups,records){const counts=memo('authorAliasCounts',groups,()=>{let out=new Map;for(let g of groups)for(let k of uniq(g.names.map(authorKey)))out.set(k,(out.get(k)||0)+1);return out});const keys=uniq([group.key,...arr(group.aliases),...group.names.map(authorKey).filter(k=>counts.get(k)===1)]);const hits=keys.filter(k=>Object.hasOwn(records,k)).map(k=>records[k]);const canonical=records[group.key]||{},covered=new Set(arr(canonical.a612IdentityKeys)),newKeys=keys.filter(k=>k!==group.key&&!covered.has(k)&&Object.hasOwn(records,k)),newRecords=newKeys.map(k=>records[k]);const result={...Object.assign({},...hits.slice().reverse()),...canonical};if(hits.length){result.note=Object.hasOwn(canonical,'note')?uniq([canonical.note,...newRecords.map(x=>x.note)].filter(Boolean)).join('\n'):uniq(hits.map(x=>x.note).filter(Boolean)).join('\n');result.representativeIds=Object.hasOwn(canonical,'representativeIds')?uniq([...arr(canonical.representativeIds),...newRecords.flatMap(x=>arr(x.representativeIds))]):uniq(hits.flatMap(x=>arr(x.representativeIds)));result.favorite=Object.hasOwn(canonical,'favorite')?!!canonical.favorite||newRecords.some(x=>x.favorite):hits.some(x=>x.favorite)}return result}
// A manual series override is a full work-level list, independent of extracted file metadata.
// Keep stable AO3 IDs and private IDs separate from ambiguous name-only matches.
function seriesKey(e){return /^\d+$/.test(e.id||'')?'ao3-series:'+e.id:/^[a-z0-9-]{8,100}$/i.test(e.privateId||'')?'private-series:'+e.privateId:'name:'+norm(e.name)}
function validatedSeriesEntries(entries){return arr(entries).filter(e=>e&&typeof e.name==='string'&&e.name.trim()).map(e=>({name:e.name.trim(),id:/^\d+$/.test(e.id||'')?String(e.id):'',privateId:/^[a-z0-9-]{8,100}$/i.test(e.privateId||'')?e.privateId:'',position:typeof e.position==='number'&&Number.isFinite(e.position)&&e.position>=0?e.position:null,evidence:'manual'}))}
function validateSeriesOverride(entries){if(!Array.isArray(entries))throw Error('系列必须为列表');let keys=new Set;for(let e of entries){if(!e||typeof e.name!=='string'||!e.name.trim()||e.name.trim().length>500)throw Error('请输入有效的系列名称（最多500字符）');if(e.id&&!/^\d+$/.test(e.id)||e.privateId&&!/^[a-z0-9-]{8,100}$/i.test(e.privateId)||e.id&&e.privateId)throw Error('系列标识无效');if(e.position!==null&&(typeof e.position!=='number'||!Number.isFinite(e.position)||e.position<0||e.position>Number.MAX_SAFE_INTEGER))throw Error('阅读顺序须为非负数字或留空');let k=seriesKey(e);if(keys.has(k))throw Error('同一系列不能重复添加，请保留一条并核对顺序');keys.add(k)}return validatedSeriesEntries(entries)}
function metadataSeriesEntries(m,ignoreEntries=false){let entries=arr(ignoreEntries?[]:m.seriesEntries).filter(x=>x&&typeof x.name==='string'&&x.name);const out=new Map();for(const e of [...entries,...arr(m.series).filter(n=>!entries.some(e=>norm(e.name)===norm(n))).map(name=>({name,id:'',position:null,url:''}))]){const k=seriesKey(e),old=out.get(k);if(!old)out.set(k,{...e});else if(old.position==null&&e.position!=null&&!old.conflict)out.set(k,{...old,position:e.position});else if(old.position!=null&&e.position!=null&&old.position!==e.position)out.set(k,{...old,position:null,conflict:true})}return [...out.values()]}
function extractedSeriesEntries(w){let vs=arr(w.versions).slice().sort(compareVersions),v=vs.find(x=>x.kind==='original')||vs[0]||{};return metadataSeriesEntries(v)}
function seriesEntries(w){return memo('seriesEntries',w,()=>seriesEntriesRaw(w))}
function seriesEntriesRaw(w){if(Array.isArray(w.seriesOverride))return validatedSeriesEntries(w.seriesOverride);return metadataSeriesEntries(workMeta(w),Object.hasOwn(w.override||{},'series'))}
function seriesDirectory(works){return memo('seriesDirectory',works,()=>seriesDirectoryRaw(works))}
function seriesDirectoryRaw(works){let map=new Map,seen=new Map;for(let w of arr(works).filter(w=>!w.hidden)){for(let e of seriesEntries(w)){let key=seriesKey(e),g=map.get(key)||{key,name:e.name,id:e.id||'',privateId:e.privateId||'',url:/^\d+$/.test(e.id||'')?'https://archiveofourown.org/series/'+e.id:'',items:[]};let n=typeof e.position==='number'&&Number.isFinite(e.position)&&e.position>=0?e.position:null;if(!seen.has(key))seen.set(key,new Map);let ids=seen.get(key),existing=ids.get(w.id);if(!existing){let item={work:w,position:n,manual:Array.isArray(w.seriesOverride),...(e.conflict?{conflict:true}:{})};g.items.push(item);ids.set(w.id,item)}else if(existing.position!==n){existing.position=null;existing.conflict=true}map.set(key,g)}}return [...map.values()].map(g=>{let counts=new Map;for(let item of g.items)if(item.position!=null)counts.set(item.position,(counts.get(item.position)||0)+1);return {...g,items:g.items.map(item=>({...item,sharedPosition:item.position!=null&&counts.get(item.position)>1})).sort((a,b)=>(a.position??Infinity)-(b.position??Infinity)||String(workMeta(a.work).title||'').localeCompare(String(workMeta(b.work).title||''))||String(a.work.id).localeCompare(String(b.work.id)))}}).sort((a,b)=>b.items.length-a.items.length||a.name.localeCompare(b.name)||a.key.localeCompare(b.key))}
// Review IDs are stable for the exact set of work records; a changed group is reviewed again.
function reviewKey(ws){return JSON.stringify(arr(ws).map(w=>String(w.id)).sort())}
// These keys are also used by saved shelves. Keep the source tags intact.
const directoryText = value => String(value || '').normalize('NFKC').trim().replace(/\s+/g,' ');
const directoryKey = value => norm(directoryText(value).replace(/[‐‑‒–—―−]/gu,'-').replace(/\s*-\s*/g,'-'));
const hpFamily = /^(?:harry potter(?=$|[ :(-])|fantastic beasts(?: and where to find them)?(?=$|[ :(-])|hogwarts (?:legacy|mystery)(?=$|[ :(-])|wizarding world(?=$|[ :(-])|(?:(?:drarry|dramione|tomarry|wolfstar)(?:-fandom)?|(?:the )?marauders-fandom)$|哈利[·・‧ ]?波特|神奇动物|霍格沃茨(?:之遗|遗产|之谜))/u;
const ff7Family = /^(?:compilation of )?final fantasy (?:vii|7)(?=$|[ :(-])/u;
function fandomGroup(value) {
 const label = directoryText(value);
 const key = directoryKey(label);
 if (hpFamily.test(key)) return {key:'harry potter',label:'哈利·波特',search:'Harry Potter 哈利波特 哈利·波特 '+label};
 if (ff7Family.test(key)) return {key:'final fantasy vii',label:'Final Fantasy VII',search:'Final Fantasy VII FF7 '+label};
 return {key:norm(label),label,search:label};
}

const drarry = {key:'draco malfoy/harry potter',label:'Draco/Harry',search:'Draco Malfoy Harry Potter Drarry 哈德 德哈'};
const pairNames = new Map([
 ['draco malfoy',['draco','draco malfoy','德拉科','德拉科马尔福','德拉科馬爾福','跩哥','跩哥馬份','跩哥马份']],
 ['harry potter',['harry','harry potter','哈利','哈利波特']]
].flatMap(([name,aliases]) => aliases.map(alias => [alias,name])));
const pairNameKey = name => norm(name.replace(/\s*\(harry potter\)$/iu,'').replace(/[·・‧]/gu,'').replace(/([\p{Script=Han}]) (?=[\p{Script=Han}])/gu,'$1'));
const sideRole = /^(?:(?:minor|side|secondary|past|former|background|brief|implied|referenced|mentioned|previous)(?=$|[ :/(\]\)-])|(?:副\s*(?:CP|配对)|次要|背景|过去|前任|提及|暗示))/iu;
const mainRole = /^(?:main(?:[ -](?:pairing|relationship|ship|cp))?|primary(?:[ -](?:pairing|relationship|ship|cp))?|主\s*(?:CP|配对|关系))(?=$|[ :(\]\)-])/iu;
function pairingLabel(value) {
 const source = directoryText(value);
 const normalized = directoryKey(source.replace(/^[([]/u,''));
 // Affixes are hints about the role, independent of the spelling of the pair.
 const suffix = source.match(/\s*(?:\(([^()]*)\)|\[([^\[\]]*)\]|[–—-]\s*([^-–—]*))$/u);
 const suffixRole = directoryText(suffix?.[1] || suffix?.[2] || suffix?.[3]);
 const side = sideRole.test(normalized) || sideRole.test(suffixRole);
 const main = mainRole.test(normalized) || mainRole.test(suffixRole);
 let tag = sideRole.test(suffixRole) || mainRole.test(suffixRole) ? source.slice(0,suffix.index).trim() : source;
 tag = tag.replace(/^(?:[(\[])?(?:minor|side|secondary|past|former|background|brief|implied|referenced|mentioned|previous|main|primary|副\s*CP|副配对|次要|背景|过去|前任|提及|暗示|主\s*CP|主配对|主关系)(?:[ -](?:pairing|relationship|ship|cp))?(?:[)\]])?(?:\s*[:–—-]\s*|\s+)/iu,'');
 if (/^(?:drarry|harrydraco|dracoharry|哈德|德哈)$/iu.test(tag)) return {...drarry,search:drarry.search+' '+source,side,main};
 const members = tag.split('/').map(directoryText);
 if (members.length < 2 || members.some(name => !name || /^[([]|^(?:others?|background|none|no pairing|n\/a)$/iu.test(name)) || /&/.test(tag)) return null;
 const participants = members.map(label => ({label,key:norm(label)})).sort((a,b) => a.key.localeCompare(b.key));
 const aliases = members.map(pairNameKey).map(name => pairNames.get(name));
 if (members.length === 2 && aliases.includes('draco malfoy') && aliases.includes('harry potter')) {
  return {...drarry,search:drarry.search+' '+source,side,main};
 }
 return {key:participants.map(x => x.key).join('/'),label:participants.map(x => x.label).join('/'),search:source,side,main};
}
const undecidedPair = {key:':unconfirmed',label:'待确认主 CP',search:'待确认主 CP'};
function pairingDecision(work) {
 return memo('pairingDecision',work,() => {
  const m = workMeta(work);
  const recorded = arr(m.relationships).map(pairingLabel).filter(Boolean);
  const explicit = arr(m.tags).map(tag => mainRole.test(directoryText(tag)) ? pairingLabel(tag) : null).filter(Boolean);
  const options = new Map();
  for (const pair of [...recorded,...explicit]) if (!options.has(pair.key)) options.set(pair.key,pair);
  const manual = typeof work.mainPairOverride === 'string' ? pairingLabel(work.mainPairOverride) : null;
  if (manual) options.set(manual.key,manual);
  if (work.mainPairOverride === null || manual) return {pair:manual,options:[...options.values()],pending:false};
  const candidates = new Map(), preferred = new Map(), sideKeys = new Set();
  for (const pair of recorded) if (pair.side) sideKeys.add(pair.key);
  for (const pair of [...recorded,...explicit]) {
   if (pair.side) continue;
   if (pair.main) preferred.set(pair.key,pair);
   if (!sideKeys.has(pair.key)) candidates.set(pair.key,pair);
  }
  const pool = preferred.size ? preferred : candidates;
  return {pair:pool.size === 1 ? pool.values().next().value : null,options:[...options.values()],pending:pool.size > 1};
 });
}
function primaryPair(work) { return pairingDecision(work).pair; }
// A7.1.3: explicit bulk confirmation may use only actual relationship candidates.
// Side-role variants veto the same normalized identity; tag-only, unknown and invented pairings are excluded.
function pendingPairOptions(work) {
 if(!work||work.hidden||!pairingDecision(work).pending)return [];
 const valid=new Map(),side=new Set();
 for(const raw of arr(workMeta(work).relationships)){
  const p=pairingLabel(raw);if(!p)continue;if(p.side){side.add(p.key);continue;}
  if(p.label.split('/').some(x=>/^(?:[?？]+|unknown|未知|不明)$/iu.test(x.trim())))continue;
  try{const label=manualPairLabel(p.label);if(pairingFilterKey(label)===p.key)valid.set(p.key,{key:p.key,label})}catch{}
 }
 for(const k of side)valid.delete(k);
 return [...valid.values()].sort((a,b)=>a.key.localeCompare(b.key));
}

function browseFacetKey(kind,value) {
 if (kind === 'fandomGroup') return fandomGroup(value).key;
 if (kind === 'mainPair') return pairingLabel(value)?.key || value;
 return value;
}
function browseEntries(work, kind) {
 if (kind === 'mainPair') {
  const {pair,pending} = pairingDecision(work);
  return pair ? [pair] : pending ? [undecidedPair] : [];
 }
 return arr(workMeta(work).fandoms).map(fandomGroup).filter(entry => entry.key);
}
function browseDirectory(works, kind) {
 return withReadSnapshot(() => {
  const byKind = memo('browseDirectory',works,() => new Map());
  if (!byKind.has(kind)) byKind.set(kind,buildBrowseDirectory(works,kind));
  return byKind.get(kind);
 });
}
function buildBrowseDirectory(works, kind) {
 const groups = new Map();
 for (const work of arr(works)) {
  if (work.hidden) continue;
  const seen = new Set();
  for (const entry of browseEntries(work,kind)) {
   let group = groups.get(entry.key);
   if (!group) {
    group = {key:entry.key,label:entry.label,count:0,search:new Set()};
    groups.set(entry.key,group);
   }
   group.search.add(norm(entry.search));
   if (!seen.has(entry.key)) {
    seen.add(entry.key);
    group.count++;
   }
  }
 }
 return [...groups.values()].map(({search,...group}) => ({...group,search:[...search].join(' ')}))
  .sort((a,b) => b.count-a.count || a.label.localeCompare(b.label));
}
function facetValues(w,kind){let m=workMeta(w);switch(kind){case 'mainPair':case 'fandomGroup':return uniq(browseEntries(w,kind).map(entry=>entry.key));case 'authors':return arr(m.authors).filter(authorKey);case 'pair':return arr(m.relationships);case 'fandom':return arr(m.fandoms);case 'characters':return arr(m.characters);case 'warnings':return arr(m.warnings);case 'category':return arr(m.category);case 'tags':return arr(m.tags);case 'customTags':return arr(w.customTags);case 'reading':return [w.status||'未读'];case 'translationInventory':return [translationInventory(w)];case 'endingType':return [w.ending||'未知'];case 'localSource':return arr(w.versions).some(v=>!arr(v.driveLocations).length||arr(v.locations).some(p=>!arr(v.driveLocations).some(l=>l.path===p)))?['本地或未关联来源（不代表文件仍可用）']:[];case 'source':return uniq(arr(w.versions).flatMap(v=>arr(v.driveLocations).map(l=>l.sourceId)));case 'originalLanguages':return [originalLanguage(w)];case 'series':return uniq(seriesEntries(w).map(e=>e.name));case 'seriesKey':return uniq(seriesEntries(w).map(seriesKey));case 'languages':return uniq(arr(w.versions).map(effectiveLanguage));case 'formats':return uniq(arr(w.versions).map(v=>v.format));default:return []}}
function facets(works,kind){let byKind=memo('facets',works,()=>new Map);if(!byKind.has(kind))byKind.set(kind,facetsRaw(works,kind));return byKind.get(kind)}
function facetsRaw(works,kind){let map=new Map;for(const w of arr(works).filter(w=>!w.hidden))for(const v of uniq(facetValues(w,kind)))map.set(v,(map.get(v)||0)+1);return [...map].sort((a,b)=>b[1]-a[1]||String(a[0]).localeCompare(String(b[0])))}
// Aliases are private, exact, non-transitive groups. Do not rewrite original tags.
function tagLines(value,mode='legacy'){return uniq(mode==='lines'?String(value||'').split(/\r?\n/).map(x=>x.trim()):split(value))}
function aliasIndex(groups){const idx=new Map;for(const g of arr(groups)){const keys=uniq([g?.name,...arr(g?.tags)].map(norm));for(const key of keys){if(!idx.has(key))idx.set(key,new Set);for(const t of keys)idx.get(key).add(t)}}return idx}
function validateAliases(groups){let seen=new Set;for(const g of arr(groups)){if(!norm(g?.name)||!arr(g?.tags).some(t=>norm(t)&&norm(t)!==norm(g.name)))throw Error('每组需要名称及至少一个不同的原始标签');for(const k of uniq([g.name,...g.tags].map(norm))){if(seen.has(k))throw Error('别名或标签已属于另一组：'+k);seen.add(k)}}return true}
const allTags=(w,m)=>uniq([...arr(m.tags),...arr(m.fandoms),...arr(m.relationships),...arr(m.characters),...arr(m.warnings),...arr(w.customTags)]).map(norm);
function expandedTags(tags,idx){let out=new Set(tags);for(const t of tags)for(const a of idx.get(t)||[])out.add(a);return out}
function missingFields(w){return memo('missingFields',w,()=>missingFieldsRaw(w))}
function missingFieldsRaw(w){let m=workMeta(w),vs=arr(w.versions),out=[];if(!m.title?.trim())out.push('title');if(!arr(m.authors).length)out.push('author');if(!m.summary?.trim())out.push('summary');if(!arr(m.tags).length)out.push('tags');if(!m.url)out.push('url');if(originalLanguage(w)==='unknown')out.push('language');if(!Number.isFinite(m.chapters))out.push('chapters');if(m.complete==null)out.push('complete');if(w.associationReview||vs.some(v=>v.identityConflict))out.push('association');return out}
function verifiedBackup(v){return arr(v.driveLocations).some(l=>l.available===true&&l.fileId&&l.sourceId&&Number.isFinite(l.checked)&&l.checked>0)}
function hasHistory(w){return groupVersions(w).some(g=>g.length>1)}
// R6: inventory is separate from personal translation progress.
function translationInventory(w){const vs=arr(w.versions), originals=vs.filter(v=>v.kind==='original'&&!v.identityConflict), foreign=originals.some(v=>effectiveLanguage(v)!=='unknown'&&!isChinese(v)), chinese=vs.some(v=>isChinese(v)&&v.kind!=='original');if(w.associationReview||vs.some(v=>v.identityConflict)||uniq(vs.map(v=>v.aoId)).length>1)return '待核对';if(originals.some(isChinese)&&!foreign)return '中文原作';if(chinese){if(foreign)return '已翻译';if(/^zh(?:-|$)/.test(originalLanguage(w))&&!vs.some(v=>isChinese(v)&&['translation','proofread'].includes(v.kind)))return '待核对';return '仅有中文版';}if(originals.some(isChinese))return '中文原作';return foreign?'尚无中文译本':'待核对';}
function inventoryMenuCounts(works){const categories=Object.create(null);for(const w of arr(works)){if(w.hidden)continue;const label=translationInventory(w);categories[label]=(categories[label]||0)+1;}return {categories};}
// R6.1: reading queue uses the existing portable reading status, not a second flag.
function wantRead(w){return !w.hidden&&w.status==='想读';}
function wantReadRank(w){const n=w?.wantReadRank;return Number.isSafeInteger(n)&&n>0?n:0;}
function wantReadOrder(works){return arr(works).filter(wantRead).sort((a,b)=>(wantReadRank(a)||0)-(wantReadRank(b)||0)||(a.added||0)-(b.added||0)||String(a.id).localeCompare(String(b.id)));}
function setWantReadSelection(works,ids,enabled){const chosen=new Set(ids);let next=arr(works).reduce((n,w)=>Math.max(n,wantReadRank(w)),Date.now()),changed=0;for(const w of arr(works)){if(!chosen.has(w.id)||w.hidden)continue;if(enabled){if((w.status||'未读')!=='未读')continue;w.status='想读';w.wantReadRank=++next;changed++;}else if(w.status==='想读'){w.status='未读';w.wantReadRank=null;changed++;}}return changed;}
function moveWantRead(works,id,delta){const list=wantReadOrder(works),i=list.findIndex(w=>w.id===id),j=i+delta;if(i<0||![-1,1].includes(delta)||j<0||j>=list.length)return false;[list[i],list[j]]=[list[j],list[i]];list.forEach((w,k)=>w.wantReadRank=k+1);return true;}
function chineseEditionEvidence(v){if(v.kindManual||v.kind!=='unknown'||v.identityConflict||!isChinese(v))return '';const names=[v.filename,v.path,...arr(v.locations)].filter(Boolean).join(' / ');return /(?:中文(?:版|译本|初译|翻译)|简体中文|繁体中文|英中校订|西中校订|中译|译本|校订版|已翻译|已校订|(?:^|[\/])翻译\d*\.zip(?:[\/]|$)|(?:^|[\/])翻译\d*(?:[\/]|$))/u.test(names)?'中文语言＋译本文件名或目录':'';}
function pairingFilterKey(value){return pairingLabel(value)?.key||'';}
function allPairDirectory(works){const map=new Map();for(const w of arr(works)){if(w.hidden)continue;const pairs=new Map();for(const p of arr(workMeta(w).relationships).map(pairingLabel).filter(Boolean))pairs.set(p.key,p);const main=primaryPair(w);if(main)pairs.set(main.key,main);for(const p of pairs.values()){const old=map.get(p.key)||{key:p.key,label:p.label,count:0};old.count++;map.set(p.key,old)}}return [...map.values()].sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label));}
function chapterDisplay(m){if(m.chapters==null)return '章节未知';if(m.chapterMismatch||Number.isFinite(m.total)&&m.chapters>m.total)return '实收 '+m.chapters+' 章（待核对）';return m.chapters+'/'+(m.total??'?')+' 章';}
function isChinese(v){return /^zh(?:-|$)/.test(effectiveLanguage(v))}
function completeProofread(w){return arr(w.versions).some(v=>(v.publicProofreadVerified===true||w.translation==='校订完成')&&isChinese(v)&&v.kind==='proofread'&&v.fileComplete===true&&v.complete===true&&!v.chapterMismatch)}
function filterWorks(works,options={}){return withReadSnapshot(()=>filterWorksRaw(works,options))}
function scopedSearchMatch(w,m,f,idx){
 const scope=f.qScope,q=norm(f.q),exact=String(f.qExact||'');
 if(scope==='author'){if(exact)return authorMatches(w,exact);return authorEntries(w).some(a=>norm([a.name,a.account,a.key,...arr(a.aliases),...[a.name,...arr(a.aliases)].map(v=>globalThis.ficMaintenanceCached?.(v,scope))].join(' ')).includes(q));}
 const values=scope==='title'?[m.title,w.override?.chineseTitle,...arr(w.versions).map(v=>v.title)]:scope==='summary'?[m.summary]:scope==='note'?[w.note]:scope==='tags'?[...arr(m.tags),...arr(m.fandoms),...arr(m.relationships),...arr(m.characters),...arr(m.warnings),...arr(w.customTags),...expandedTags(allTags(w,m),idx)]:scope==='pair'?arr(m.relationships):scope==='character'?arr(m.characters):scope==='fandom'?arr(m.fandoms):scope==='series'?seriesEntries(w).map(e=>e.name):[];
 if(exact)return values.some(v=>norm(v)===norm(exact));
 return values.some(v=>norm(v).includes(q)||norm(globalThis.ficMaintenanceCached?.(v,scope)).includes(q));
}
function filterWorksRaw(works,{filters:f={},page='all',selectedAuthor='',selectedFacet=null,authors={},tagAliases=[],countOnly=false,searchExtra=null}={}){
 const scoped=!!f.qScope&&f.qScope!=='all';
 const idx=aliasIndex(tagAliases),inc=tagLines(f.inc,f.tagInputMode).map(norm),exc=tagLines(f.exc,f.tagInputMode).map(norm),q=norm(f.q),meta=new Map,authorNotes=new Map;
 const originalSelection=languageSelection(f.original),availableSelection=languageSelection(f.language),sort=f.sort||(page==='recent'?'viewed':'added');
 const explicitWords=explicitLengthMode(f.wordUnit),lengths=!countOnly&&sort==='words'&&explicitWords?new Map():null;
 const [facetKind,facetValue,facetScope] = selectedFacet || [];
 if(f.trans||['priorityTranslation','translationState','translationProgress'].includes(facetKind))return countOnly?0:[];
 const includeHidden=page==='results'&&facetKind==='customTags'&&facetScope==='includeHidden';
 const facetKey = facetKind==='languages'||facetKind==='originalLanguages'?langKey(facetValue):browseFacetKey(facetKind,facetValue);
 if(q&&!scoped){const groups=authorDirectory(works);for(const g of groups)authorNotes.set(g.key,authorRecord(g,groups,authors).note)}
 const out=arr(works).filter(w=>{
  if(!includeHidden&&(page==='hidden'?!w.hidden:w.hidden))return false;if(page==='recent'&&!w.lastViewed)return false;if(page==='favorites'&&!w.favorite)return false;if(page==='removed'&&!['已删除','作者已注销'].includes(w.originalStatus))return false;if(page==='missing'&&!missingFields(w).length)return false;
  if(f.status&&(w.status||'未读')!==f.status||f.ending&&(w.ending||'未知')!==f.ending||f.favorite&&!w.favorite||f.loved&&!w.loved||f.reread&&!w.reread)return false;
  let m=workMeta(w),vs=arr(w.versions);meta.set(w,m);
  if(selectedAuthor&&!authorMatches(w,selectedAuthor))return false;
  if(selectedFacet){const vals=facetValues(w,facetKind);if(facetKind==='customTags'?!vals.some(t=>norm(t)===norm(facetKey)):!vals.includes(facetKey))return false}
  if(f.rating&&m.rating!==f.rating)return false;if(originalSelection.length&&!originalSelection.includes(originalLanguage(w)))return false;
  if((availableSelection.length||f.format||f.source)&&!versionScopeMatches(vs,f,availableSelection))return false;
  if(f.inventory&&translationInventory(w)!==f.inventory)return false;if(f.mainPair){const key=pairingFilterKey(f.mainPair)||f.mainPair;if(f.pairScope==='all'){const candidates=arr(m.relationships).map(pairingLabel).filter(Boolean);if(!candidates.some(p=>p.key===key)&&primaryPair(w)?.key!==key)return false;}else if(primaryPair(w)?.key!==key)return false;}if(f.complete&&String(m.complete??'unknown')!==f.complete)return false;
  // Word counts describe the displayed source metadata; do not compare unknown or incompatible units.
  let length;
  if(explicitWords){length=comparableLength(w,f.wordUnit,f);if(length==null||f.min&&length<+f.min||f.max&&length>+f.max)return false}else{
  if(f.wordUnit&&(!m.language||langKey(m.language)==='unknown'||(isChinese(m)?'zh':'words')!==f.wordUnit))return false;if((f.min||f.max)&&originalSelection.length&&!originalSelection.includes(langKey(m.language)))return false;
  if(f.min&&(!Number.isFinite(m.words)||m.words<+f.min))return false;if(f.max&&(!Number.isFinite(m.words)||m.words>+f.max))return false;}
  if(q||inc.length||exc.length){const tags=q&&!scoped||inc.length||exc.length?expandedTags(allTags(w,m),idx):null;
  if(q&&scoped){if(!scopedSearchMatch(w,m,f,idx))return false;}else if(q&&!norm([m.title,w.override?.chineseTitle,...vs.map(v=>v.title),...arr(m.authors),...authorEntries(w).flatMap(a=>a.aliases||[]),...arr(m.translators),...vs.flatMap(v=>arr(v.translators)),m.summary,...tags,...seriesEntries(w).map(e=>e.name),w.note,...authorEntries(w).flatMap(a=>[a.account,authorNotes.get(a.key)])].join(' ')).includes(q)&&!(searchExtra&&norm(searchExtra(w,m)).includes(q)))return false;
  if(inc.length&&(f.mode==='any'?!inc.some(t=>tags.has(t)):!inc.every(t=>tags.has(t))))return false;if(exc.some(t=>tags.has(t)))return false;}
  if(f.chinese&&vs.some(isChinese)!==(f.chinese==='yes'))return false;if(f.proofread&&completeProofread(w)!==(f.proofread==='yes'))return false;
  if(f.history&&hasHistory(w)!==(f.history==='yes'))return false;if(f.backup&&vs.some(verifiedBackup)!==(f.backup==='yes'))return false;
  if(f.originalStatus&&(w.originalStatus||'未知')!==f.originalStatus)return false;if(f.missing&&!missingFields(w).includes(f.missing))return false;
  for(let [key,kind] of [['pair','pair'],['fandom','fandom'],['character','characters'],['warning','warnings'],['category','category'],['series','series'],['customTag','customTags']])if(f[key]&&!facetValues(w,kind).some(t=>norm(t)===norm(f[key])))return false;
  if(f.minChapters&&(!Number.isFinite(m.chapters)||m.chapters<+f.minChapters))return false;if(f.maxChapters&&(!Number.isFinite(m.chapters)||m.chapters>+f.maxChapters))return false;
  if(lengths)lengths.set(w,numeric(length));return true
 });
 if(countOnly)return out.length;

 if(facetKind==='reading'&&facetValue==='想读'&&!f.sort)return wantReadOrder(out);
 if(sort==='published'||sort==='updated'){
  const dates=new Map(out.map(work=>[work,originalWorkDate(work,sort,meta.get(work))]));
  return out.sort((a,b)=>{
   const first=dates.get(a),second=dates.get(b);
   if(!first&&second)return 1;
   if(first&&!second)return -1;
   const order=f.direction==='asc'?first.localeCompare(second):second.localeCompare(first);
   return order||String(a.id||'').localeCompare(String(b.id||''));
  });
 }
 return out.sort((a,b)=>{let x=meta.get(a),y=meta.get(b);let d=sort==='title'?String(x.title||'').localeCompare(String(y.title||'')):sort==='author'?arr(x.authors).join(',').localeCompare(arr(y.authors).join(',')):sort==='words'?(lengths?lengths.get(b)-lengths.get(a):numeric(y.words)-numeric(x.words)):sort==='chapters'?numeric(y.chapters)-numeric(x.chapters):sort==='viewed'?(b.lastViewed||0)-(a.lastViewed||0):(b.added||0)-(a.added||0);return (f.direction==='asc'&&!['title','author'].includes(sort)||f.direction==='desc'&&['title','author'].includes(sort)?-d:d)||String(a.id||'').localeCompare(String(b.id||''))})
}
function findVersionByHash(works,hash){if(!hash)return null;for(const work of arr(works)){if(work.demo)continue;const version=arr(work.versions).find(v=>!v.demo&&v.hash===hash);if(version)return {work,version,reason:'sha256'}}return null}
function translationLinkRows(works, hashes=null){
 const rows=[];
 for(const work of arr(works)){
  if(work.demo)continue;
  const versions=arr(work.versions).filter(version=>!version.demo);
  const originals=versions.filter(version=>version.kind==='original');
  const knownIds=new Set(versions.map(version=>version.aoId).filter(Boolean));
  const review=!!work.associationReview||knownIds.size>1||versions.some(version=>version.identityConflict);
  for(const version of versions){
   if(hashes&&!hashes.has(version.hash))continue;
   let status;
   if(review)status='review';
   else if(version.kind==='original')status='original';
   else if(version.kind==='translation'||version.kind==='proofread')status=originals.length?'linked':'unlinked';
   else status='unknown';
   rows.push({work,version,originals,status});
  }
 }
 return rows.sort((a,b)=>(b.version.added||b.work.added||0)-(a.version.added||a.work.added||0));
}
// Read-only whole-library translation candidate index. Never infer identity from language alone.
function translationCandidates(works,reviews={}){
 const byId=new Map(), byAuthor=new Map(),byTitleToken=new Map(), results=new Map();
 const cleanTitle=s=>norm(s).replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const fileTitle=s=>cleanTitle(String(s||'').replace(/\.(epub|html?|pdf|mobi|azw3|txt|docx|fb2)$/i,''));
 const keyIds=w=>uniq(arr(w.versions).map(v=>String(v.aoId||'')).filter(x=>/^\d+$/.test(x)));
 const safe=w=>!w.demo&&keyIds(w).length<=1&&!arr(w.versions).some(v=>v.demo||v.identityConflict||v.aoId&&!/^\d+$/.test(String(v.aoId)));
 const names=w=>uniq(arr(workMeta(w).authors).map(authorKey).filter(Boolean));const candidateNames=w=>uniq([...names(w),...arr(w.versions).flatMap(v=>arr(v.authors).map(authorKey))].filter(Boolean));
 const index=(map,key,w)=>{if(!key)return;if(!map.has(key))map.set(key,new Set());map.get(key).add(w)};
 const distinct=(a,b)=>Object.entries(reviews).some(([key,value])=>{if(value!=='distinct')return false;try{let ids=JSON.parse(key);return Array.isArray(ids)&&ids.includes(a.id)&&ids.includes(b.id)}catch{return false}});
 const originals=arr(works).filter(w=>safe(w)&&arr(w.versions).some(v=>v.kind==='original'));
 for(const w of originals){for(const id of keyIds(w))index(byId,id,w);for(const n of names(w))index(byAuthor,n,w);for(const v of arr(w.versions).filter(v=>v.kind==='original'))for(const token of cleanTitle(v.title).split(' ').filter(t=>t.length>=4))index(byTitleToken,token,w)}
 for(const w of arr(works)){
  if(!safe(w)||arr(w.versions).some(v=>v.kind==='original')||!arr(w.versions).some(v=>['translation','proofread','unknown'].includes(v.kind)))continue;
  const ids=keyIds(w), authors=candidateNames(w),fileNames=arr(w.versions).map(v=>' '+fileTitle(v.filename)+' ');const tokens=uniq(fileNames.flatMap(f=>f.trim().split(' ')).filter(t=>t.length>=4));const options=new Set([...ids.flatMap(id=>[...(byId.get(id)||[])]),...authors.flatMap(n=>[...(byAuthor.get(n)||[])]),...tokens.flatMap(t=>[...(byTitleToken.get(t)||[])])]);
  const matches=[];
  for(const candidate of options){if(candidate===w||distinct(w,candidate))continue;const otherIds=keyIds(candidate);if(ids.length&&otherIds.length&&ids[0]!==otherIds[0])continue;
   const exact=ids.length===1&&otherIds.length===1&&ids[0]===otherIds[0];
   const titles=uniq(arr(candidate.versions).filter(v=>v.kind==='original').map(v=>cleanTitle(v.title))).filter(t=>t.length>=3);
   const sameAuthor=authors.some(n=>names(candidate).includes(n));
   const ownTitles=uniq(arr(w.versions).map(v=>cleanTitle(v.title)));
   const files=fileNames;
   const sameTitle=sameAuthor&&titles.some(t=>ownTitles.includes(t));
   const filename=sameAuthor&&titles.some(t=>t.length>=6&&files.some(f=>f.includes(' '+t+' ')));
   const embedded=names(candidate).some(n=>cleanTitle(n).length>=3&&files.some(f=>f.includes(' '+cleanTitle(n)+' ')))&&titles.some(t=>t.length>=6&&files.some(f=>f.includes(' '+t+' ')));if(exact||sameTitle||filename||embedded)matches.push({work:candidate,evidence:exact?'相同 AO3 原作 ID':sameTitle?'书名与作者相同':filename?'文件名包含原作书名，作者相同':'文件名包含原作书名与作者',verified:!!exact});
  }
  matches.sort((a,b)=>Number(b.verified)-Number(a.verified)||a.work.id.localeCompare(b.work.id));
  if(matches.length)results.set(w.id,matches);
 }
 return results;
}
// Match reliable AO3 identity first. Exact recognized body + title + author + language is a secondary cross-format identity, never a title-only merge.
function crossFormatKey(v){if(v.identityConflict||v.demo||!v.bodyHash||!v.title||v.originalAuthorKnown===false||!arr(v.authors).length||effectiveLanguage(v)==='unknown'||!Number.isSafeInteger(v.bodyCount)||v.bodyCount<100)return '';return JSON.stringify([v.bodyHashMethod||'legacy',v.bodyHash,norm(v.title),uniq(arr(v.authors).map(authorKey)).sort(),effectiveLanguage(v)]);}
function matchSafe(w,v){if(w.demo||w.versions.some(x=>x.identityConflict))return false;const ids=uniq(w.versions.map(x=>x.aoId).filter(Boolean));return ids.length<=1&&(!v.aoId||!ids.length||ids[0]===v.aoId);}
function matchingWorks(works, version) {
 if(version.identityConflict||version.demo)return [];
 const safe=arr(works).filter(w=>matchSafe(w,version));const exact=version.aoId?safe.filter(w=>w.versions.some(v=>!v.demo&&v.aoId===version.aoId)):[];if(exact.length)return exact;
 const key=crossFormatKey(version);return key?safe.filter(w=>w.versions.some(v=>v.format!==version.format&&crossFormatKey(v)===key)):[];
}
function createImportLookup(works){
 const hashes=new Map(), ids=new Map(), ao=new Map(), body=new Map(), ranks=new Map();
 function add(map,key,w){if(!key)return;if(!map.has(key))map.set(key,new Set());map.get(key).add(w)}
 function register(work,version){
  if(!ranks.has(work)){ranks.set(work,ranks.size);if(!ids.has(work.id))ids.set(work.id,work)}
  if(work.demo||!version||version.demo)return;
  if(version.hash&&!hashes.has(version.hash))hashes.set(version.hash,{work,version,reason:'sha256'});
  if(!version.identityConflict){add(ao,version.aoId,work);add(body,crossFormatKey(version),work)}
 }
 for(const work of arr(works)){register(work);for(const version of arr(work.versions))register(work,version)}
 return {byHash:hash=>hash?hashes.get(hash)||null:null,byId:id=>ids.get(id),matching:version=>{if(version.demo||version.identityConflict)return [];const key=crossFormatKey(version),candidates=new Set([...(ao.get(version.aoId)||[]),...(body.get(key)||[])]);return matchingWorks([...candidates].sort((a,b)=>ranks.get(a)-ranks.get(b)),version)},register};
}
function findWorkForVersion(works, version) {
  const matches = matchingWorks(works, version);
  return matches.length === 1 ? matches[0] : null;
}
// Same title and author is a review candidate, never a write/merge operation.
function duplicateCandidates(works){const keys=new Map;for(const w of arr(works)){if(w.demo)continue;const m=workMeta(w),names=uniq(authorEntries(w).map(a=>a.key)).sort();if(!norm(m.title)||!names.length||m.originalAuthorKnown===false&&!w.override?.authors)continue;const k=JSON.stringify([norm(m.title),names]);if(!keys.has(k))keys.set(k,[]);keys.get(k).push(w)}return [...keys.values()].filter(ws=>ws.length>1)}
// Report uncertainty without deciding that a historical revision is disposable.
function versionIssues(group){const vs=arr(group).slice().sort(compareVersions),out=[];for(let i=0;i<vs.length;i++){let v=vs[i];if(v.chapterMismatch)out.push({kind:'chapter-mismatch',hash:v.hash});if(i>0){let top=vs[0];if(v.chapters===top.chapters){const comparable=v.bodyHash&&top.bodyHash&&(v.bodyHashMethod||'legacy')===(top.bodyHashMethod||'legacy');if(comparable&&v.bodyHash!==top.bodyHash)out.push({kind:'same-count-different-content',hash:v.hash});if(!comparable)out.push({kind:'same-count-unverified-content',hash:v.hash});}if(numeric(v.chapters)<numeric(top.chapters)&&date(v.updated)>date(top.updated)&&date(top.updated)>=0)out.push({kind:'newer-fewer-chapters',hash:v.hash});if(numeric(v.chapters)<0||numeric(top.chapters)<0||v.chapterEvidence==='unknown'||top.chapterEvidence==='unknown')out.push({kind:'chapter-evidence-unknown',hash:v.hash});}}return out}
// P9: private tags belong only to the work; never edit extracted tags or file versions.
function privateTagDirectory(works){let groups=new Map;for(let w of arr(works)){let seen=new Set;for(let tag of arr(w.customTags)){let key=norm(tag);if(!key||seen.has(key))continue;seen.add(key);if(!groups.has(key))groups.set(key,{key,name:tag,total:0,hidden:0,ids:[]});let g=groups.get(key);g.total++;g.hidden+=Number(!!w.hidden);g.ids.push(w.id)}}return [...groups.values()].sort((a,b)=>b.total-a.total||a.name.localeCompare(b.name))}
function validatedPrivateTags(values){if(!Array.isArray(values)||values.some(t=>typeof t!=='string'||!t.trim()||t.length>500||/[\r\n]/.test(t)))throw Error('自定义 Tag 必须为单行非空文字，最多500字符');let seen=new Set;return values.map(t=>t.trim()).filter(t=>{let k=norm(t);if(seen.has(k))return false;seen.add(k);return true})}
function manualPairLabel(value){
 const pair=typeof value==='string'&&value.length<=240&&!/[\r\n]/.test(value)&&pairingLabel(value);
 if(!pair||pair.side||pair.main)throw Error('请输入配对，如 Draco/Harry。');
 return pair.label;
}
function classificationPatch(work,operation){
 const patch={};
 if(Object.hasOwn(operation,'mainPair')){
  const choice=operation.mainPair===null?null:manualPairLabel(operation.mainPair);
  if(choice!==work.mainPairOverride)patch.mainPairOverride=choice;
 }
 if(operation.language){
  const {scope,code}=operation.language;
  if(!validLanguageCode(code))throw Error('请选择语言或输入有效语言代码。');
  const language=langKey(code),original=scope==='original'||scope==='both';
  const byHash=typeof scope==='string'&&scope.startsWith('file:');
  const hash=byHash?scope.slice(5):'';
  if(!original&&scope!=='unknown-files'&&!byHash)throw Error('请选择修正语言的范围。');
  if(original&&work.override?.originalLanguage!==language)patch.override={...work.override,originalLanguage:language};
  let found=false,changed=false;
  const versions=arr(work.versions).map(v=>{
   const match=byHash&&v.hash===hash;
   if(match)found=true;
   const unknown=effectiveLanguage(v)==='unknown';
   if(!(match||unknown&&(scope==='unknown-files'||scope==='both'&&v.kind==='original'))||v.languageOverride===language)return v;
   changed=true;
   return {...v,languageOverride:language};
  });
  if(byHash&&!found)throw Error('文件记录已变化，请重新打开作品。');
  if(changed)patch.versions=versions;
 }
 return patch;
}
function bulkWorkPatch(w,operation){if(!operation||typeof operation!=='object')throw Error('缺少批量操作');let patch=classificationPatch(w,operation);if(operation.author){const name=String(operation.author.name||'').trim(),key=String(operation.author.key||'');if(!name||name.length>300||key&&!/^(ao3:|name:).+/.test(key))throw Error('无效作者');if(JSON.stringify(w.override?.authors)!==JSON.stringify([name])||String(w.privateAuthorKey||'')!==key){patch.override={...(patch.override||w.override||{}),authors:[name]};patch.privateAuthorKey=key;patch.privateAuthorName=name;}}const fields={status:['未读','想读','在读','已读','弃文'],ending:['未知','HE','BE','开放式','苦甜结局'],originalStatus:['未知','仍可访问','已删除','作者已注销','已锁定','暂时无法访问']};for(let [k,allowed] of Object.entries(fields))if(Object.hasOwn(operation,k)){if(!allowed.includes(operation[k]))throw Error('无效状态：'+k);if(w[k]!==operation[k])patch[k]=operation[k]}for(let k of ['favorite','loved','reread','hidden'])if(Object.hasOwn(operation,k)){if(typeof operation[k]!=='boolean')throw Error('无效标记：'+k);if(Boolean(w[k])!==operation[k])patch[k]=operation[k]}
 if(operation.tags){let {mode,values,from,to}=operation.tags,old=arr(w.customTags),next=old.slice();if(mode==='add'){for(let t of validatedPrivateTags(values))if(!next.some(x=>norm(x)===norm(t)))next.push(t)}else if(mode==='remove'){let ks=new Set(validatedPrivateTags(values).map(norm));next=next.filter(t=>!ks.has(norm(t)))}else if(mode==='rename'){let [source]=validatedPrivateTags([from]),[target]=validatedPrivateTags([to]),k=norm(source),dest=norm(target);if(old.some(t=>norm(t)===k)){let placed=false;next=[];for(let t of old){let tk=norm(t);if(tk===k||tk===dest){if(!placed){next.push(target);placed=true}}else next.push(t)}}}else throw Error('未知自定义 Tag 操作');if(JSON.stringify(next)!==JSON.stringify(old))patch.customTags=next}
 return patch}
// P10: propose a conservative metadata-only patch for the exact same original bytes.
// Existing nonempty fields, identity keys, bodyHash, sources and all work-level overrides are not replaced.
const repairMissing=x=>x==null||typeof x==='string'&&!x.trim()||Array.isArray(x)&&!x.length;
const repairEqual=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function planMetadataRepair(v,parsed){
 if(!v||!parsed||v.demo||!(/^[a-f0-9]{64}$/.test(v.hash||''))||v.hash!==parsed.hash)throw Error('文件指纹不一致或无可靠原始指纹');
 if(v.format&&parsed.format&&v.format!==parsed.format)throw Error('文件格式与原记录不一致');
 const patch={},review=[],blocked=[];
 for(let k of ['aoId','currentId','kind'])if(!repairMissing(v[k])&&v[k]!=='unknown'&&!repairMissing(parsed[k])&&parsed[k]!=='unknown'&&v[k]!==parsed[k])blocked.push(k);
 if(v.identityConflict||parsed.identityConflict)blocked.push('identityConflict');
 if(blocked.length)return {patch,review:[{field:'identity',reason:'原作或版本身份存在冲突；不自动补齐，请人工核对',fields:blocked}],blocked:true};
 const add=(k,valid=x=>!repairMissing(x))=>{let x=parsed[k];if(!valid(x))return;if(repairMissing(v[k]))patch[k]=Array.isArray(x)?JSON.parse(JSON.stringify(x)):x;else if(!repairEqual(v[k],x))review.push({field:k,reason:'新旧提取值不同，保留已有值',previous:v[k],candidate:x})};
 const str=x=>typeof x==='string'&&!!x.trim(),list=x=>Array.isArray(x)&&x.length>0&&x.every(str),num=x=>Number.isSafeInteger(x)&&x>=0;
 for(let k of ['title','summary','rating','published','updated','formatNotice'])add(k,str);
 for(let k of ['fandoms','relationships','characters','warnings','tags','category','translators'])add(k,list);
 // Series name and ordered entries are one unit; do not silently mix two different sources.
 if(repairMissing(v.series)&&repairMissing(v.seriesEntries)){add('series',list);add('seriesEntries',x=>Array.isArray(x)&&x.length>0&&x.every(e=>e&&str(e.name)))}else if(!repairEqual(v.series,parsed.series)&&!repairMissing(parsed.series))review.push({field:'series',reason:'系列已存在，请在系列修正页核对',candidate:parsed.series});
 if(parsed.originalAuthorKnown===true&&list(parsed.authors)){
  if(repairMissing(v.authors)||repairEqual(v.authors,parsed.authors)){add('authors',list);if(v.originalAuthorKnown==null||(!v.authors?.length&&v.originalAuthorKnown===false))patch.originalAuthorKnown=true;add('authorUrl',str);add('authorAccounts',x=>Array.isArray(x)&&x.length>0&&x.every(a=>a&&str(a.name)&&str(a.account)))}else review.push({field:'authors',reason:'作者已有不同记录，保留旧值',previous:v.authors,candidate:parsed.authors});
 }
 let langConflict=validLanguageCode(v.language)&&langKey(v.language)!=='unknown'&&validLanguageCode(parsed.language)&&langKey(parsed.language)!=='unknown'&&langKey(v.language)!==langKey(parsed.language);if(langConflict)review.push({field:'language',reason:'原始语言提取值不同，保留已有语言与相关标注',candidate:parsed.language});else for(let k of ['language','languageRaw','originalLanguage'])add(k,x=>str(x)&&x!=='unknown');
 // URLs may only be filled when the stored identity already proves the link; never set identity keys.
 for(let [k,id] of [['url','aoId'],['currentUrl','currentId']])if(str(parsed[k])){if(str(v[id])&&v[id]===parsed[id]&&parsed[k]==='https://archiveofourown.org/works/'+v[id])add(k,str);else if(repairMissing(v[k]))review.push({field:k,reason:'新发现链接需人工核对；不改变作品关联',candidate:parsed[k]})}
 for(let k of ['aoId','currentId','bodyHash'])if(!repairMissing(parsed[k])&&!repairEqual(v[k],parsed[k]))review.push({field:k,reason:'身份或去重依据仅供核对，不自动改写',candidate:k==='bodyHash'?'存在新正文指纹':parsed[k]});
 if(!langConflict&&v.aoId&&v.aoId===parsed.aoId&&!parsed.identityConflict)add('sourceWords',num);
 if(!langConflict&&repairMissing(v.words)&&num(parsed.words)){patch.words=parsed.words;if(repairMissing(v.wordUnit)&&str(parsed.wordUnit))patch.wordUnit=parsed.wordUnit}else if(num(parsed.words)&&v.words!==parsed.words)review.push({field:'words',reason:'已有标注词数不同，保留旧值',candidate:parsed.words});
 // Chapter metrics share a consistency boundary. Conflicting known values block the entire group.
 let chapterKeys=['chapters','declaredChapters','total','complete','sourceComplete','fileComplete'];
 let conflict=chapterKeys.filter(k=>v[k]!=null&&parsed[k]!=null&&v[k]!==parsed[k]);
 if(conflict.length)review.push({field:'chapters',reason:'已有章节或完结记录与新解析不同，保留整组旧值',fields:conflict});else{
  for(let k of chapterKeys)add(k,k==='complete'||k==='sourceComplete'||k==='fileComplete'?x=>typeof x==='boolean':num);
  if(patch.chapters!=null&&parsed.chapterEvidence==='structure')patch.chapterEvidence='structure';
  let combined={...v,...patch};if((patch.chapters!=null||patch.declaredChapters!=null)&&num(combined.chapters)&&num(combined.declaredChapters))patch.chapterMismatch=combined.chapters!==combined.declaredChapters;
 }
 let effective=effectiveLanguage({...v,...patch}),countLang=parsed.bodyCountLanguage||parsed.language,unit=/^zh(?:-|$)/.test(effective)?'han':'words';
 if(effective!=='unknown'&&countLanguageMatches(countLang,effective)&&Number.isSafeInteger(parsed.bodyCount)&&parsed.bodyCount>0&&parsed.bodyCountUnit===unit&&parsed.bodyCountEvidence==='recognized-chapter-text'){
  let metrics={bodyCount:parsed.bodyCount,bodyCountUnit:unit,bodyCountEvidence:parsed.bodyCountEvidence,bodyCountLanguage:countLang};if(Object.entries(metrics).some(([k,x])=>v[k]!==x))Object.assign(patch,metrics);
 }else if(parsed.bodyCount!=null)review.push({field:'bodyCount',reason:'正文统计口径不一致，保持旧记录'});
 return {patch,review,blocked:false};
}
globalThis.FicArchiveDomain=Object.freeze({calendarDate,originalWorkDate,wantRead,wantReadRank,wantReadOrder,setWantReadSelection,moveWantRead,inventoryMenuCounts,displayVersionGroups,translationInventory,chineseEditionEvidence,pairingFilterKey,allPairDirectory,chapterDisplay,browseDirectory,browseFacetKey,pairingDecision,primaryPair,pendingPairOptions,manualPairLabel,classificationPatch,fandomGroup,planMetadataRepair,privateTagDirectory,bulkWorkPatch,contractVersion:1,createImportLookup,withReadSnapshot,comparableLength,versionLength,workLengths,workMeta,groupVersions,facets,filterWorks,findVersionByHash,findWorkForVersion,matchingWorks,duplicateCandidates,versionIssues,originalLanguage,langKey,effectiveLanguage,languageSelection,validLanguageCode,versionScopeMatches,translationLinkRows,translationCandidates,authorEntries,authorMatches,authorDirectory,authorRecord,configureAuthors,resolveAuthorKey,buildAuthorIdentity,crossFormatKey,seriesEntries,extractedSeriesEntries,seriesKey,validateSeriesOverride,seriesDirectory,reviewKey,tagLines,validateAliases,missingFields,verifiedBackup,hasHistory,completeProofread});
})();

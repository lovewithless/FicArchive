/* Separate database: no changes to FicArchive_Local_L1 or the L3 format. */
const A3Store=(()=>{
 const NAME='FicArchive_Translation_A3',MAX_ROWS=200000,MAX_BYTES=96*1024*1024;
 let dbp;
 function open(){if(!dbp)dbp=new Promise((res,rej)=>{const q=indexedDB.open(NAME,1);q.onupgradeneeded=()=>{q.result.createObjectStore('entries',{keyPath:'id'});q.result.createObjectStore('usage',{keyPath:'id'})};q.onsuccess=()=>{const db=q.result;db.onversionchange=()=>{db.close();dbp=null};res(db)};q.onerror=()=>rej(Error(PublicLocale.t('翻译数据库无法打开')));q.onblocked=()=>rej(Error(PublicLocale.t('翻译数据库被其他窗口占用')))}).catch(e=>{dbp=null;throw e});return dbp}
 const req=q=>new Promise((r,j)=>{q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)});
 async function tx(name,mode,fn,options){const db=await open(),t=db.transaction(name,mode,options),done=new Promise((r,j)=>{t.oncomplete=r;t.onabort=t.onerror=()=>j(t.error||Error(PublicLocale.t('翻译数据库写入失败')))});done.catch(()=>{});try{const out=await fn(t.objectStore(name));await done;return out}catch(e){try{t.abort()}catch{}await done.catch(()=>{});throw e}}
 const kinds=['local','deepl-free','deepseek','term','manual','source'];
 const isKind=k=>kinds.includes(k)||(typeof k==='string'&&/^local:(af|ar|be|bg|bn|ca|cs|cy|da|de|el|eo|es|et|fa|fi|fr|ga|gl|gu|he|hi|hr|ht|hu|id|is|it|ja|ka|kn|ko|lt|lv|mk|mr|ms|mt|nl|no|pl|pt|ro|ru|sk|sl|sq|sv|sw|ta|te|th|tl|tr|uk|ur|vi)$/.test(k));
 const id=(kind,text)=>kind+'\u0000'+text;
 function valid(kind,text,value){if(kind==='source'&&!(value==='en'||isKind('local:'+value)))return false;return isKind(kind)&&typeof text==='string'&&text.length>0&&text.length<=(kind==='term'?500:6000)&&typeof value==='string'&&value.trim().length>0&&value.length<=(kind==='term'?1000:24000)}
 function record(kind,text,value){if(!valid(kind,text,value))throw Error(PublicLocale.t('翻译记录格式或长度无效'));return{id:id(kind,text),kind,text,value}}
 async function get(kind,text){return (await tx('entries','readonly',s=>req(s.get(id(kind,text)))))?.value??null}
 async function put(kind,text,value){const row=record(kind,text,value);return tx('entries','readwrite',async s=>{if(!await req(s.get(row.id))&&await req(s.count())>=MAX_ROWS)throw Error(PublicLocale.t('翻译缓存已满，请先备份；不要删除有效译文'));await req(s.put(row))})}
 const list=()=>tx('entries','readonly',s=>req(s.getAll()));
 const remove=(kind,text)=>tx('entries','readwrite',s=>req(s.delete(id(kind,text))));
 async function clearMachine(){return tx('entries','readwrite',async s=>{for(const x of await req(s.getAll()))if(!['term','manual','source'].includes(x.kind))await req(s.delete(x.id))})}
 async function clearLegacy(){return tx('entries','readwrite',async s=>{let count=0;for(const x of await req(s.getAll()))if(x.kind==='local'||x.kind.startsWith('local:')||x.kind==='deepl-free'){await req(s.delete(x.id));count++}return count})}
 async function reserve(n,limit){if(!Number.isSafeInteger(n)||n<1||!Number.isSafeInteger(limit)||limit<1||limit>100000)throw Error(PublicLocale.t('在线预算无效'));const month=new Date().toISOString().slice(0,7);return tx('usage','readwrite',async s=>{const old=await req(s.get(month)),used=old?.used||0;if(used+n>limit)throw Error(PublicLocale.t('达到本机本月在线字符预算'));await req(s.put({id:month,used:used+n}));return used+n})}
 async function usage(){return (await tx('usage','readonly',s=>req(s.get(new Date().toISOString().slice(0,7)))))?.used||0}
 async function exportData(){return{schema:'FicArchiveTranslationA3',version:1,entries:(await list()).map(({kind,text,value})=>({kind,text,value}))}}
 function validateBackup(raw){if(typeof raw!=='string'||raw.length>MAX_BYTES||new TextEncoder().encode(raw).length>MAX_BYTES)throw Error(PublicLocale.t('翻译备份超过96 MiB'));const x=JSON.parse(raw);if(x?.schema!=='FicArchiveTranslationA3'||x.version!==1||!Array.isArray(x.entries)||x.entries.length>MAX_ROWS)throw Error(PublicLocale.t('不是受支持的 A3 翻译备份'));const seen=new Set();return x.entries.map(r=>{const row=record(r?.kind,r?.text,r?.value);if(seen.has(row.id))throw Error(PublicLocale.t('备份含重复条目'));seen.add(row.id);return row})}
 async function merge(rows,options){
   return tx('entries','readwrite',async store=>{
     let added=0,skipped=0,count=await req(store.count());
     const inserted=options?.durability==='strict'?[]:null;
     for(const row of rows){
       const checked=record(row.kind,row.text,row.value);
       if(await req(store.get(checked.id))){skipped++;continue}
       if(++count>MAX_ROWS)throw Error(PublicLocale.t('合并超过缓存容量，未写入'));
       await req(store.add(checked));
       inserted?.push(checked);
       added++;
     }
     return inserted?{added,skipped,inserted}:{added,skipped};
   },options);
 }
 return{get,put,list,remove,clearMachine,clearLegacy,reserve,usage,exportData,validateBackup,merge,valid,MAX_BYTES,MAX_ROWS};
})();

/* Native SAF bridge. No file URI supplied by JS; SHA-256 identity, never filename matching. */
const A4Files=(()=>{
 const MAX=64*1024*1024, CHUNK=192*1024;
 const verifiedBlobs=new WeakMap(); // Only populated after byte-for-byte SHA-256 verification of an immutable Blob.
 const validHash=h=>typeof h==='string'&&/^[a-f0-9]{64}$/.test(h);
 const supported=n=>typeof n==='string'&&/\.(epub|html?|txt|docx|fb2|pdf|mobi|azw3)$/i.test(n);
 function plugin(){if(globalThis.FicArchivePlatform?.kind==='web')return FicArchivePlatform.files;const p=globalThis.Capacitor?.Plugins?.FicArchiveLocalLibrary;if(!p)throw Error(PublicLocale.t('安卓本地文件接口未连接，请使用编译后的 A4 应用'));return p}
 function validate(s){if(!s||typeof s.handle!=='string'||!validHash(s.hash)||!Number.isSafeInteger(s.size)||s.size<1||s.size>MAX)throw Error(PublicLocale.t('原生文件读取信息无效'));return s}
 async function read(p,s,fingerprint){validate(s);const parts=[];for(let offset=0;offset<s.size;offset+=CHUNK){const r=await p.readChunk({handle:s.handle,offset});const raw=atob(r.data);if(raw.length!==Math.min(CHUNK,s.size-offset))throw Error(PublicLocale.t('文件读取块大小不符'));const bytes=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);parts.push(bytes)}const blob=new Blob(parts);if(await fingerprint(blob)!==s.hash)throw Error(PublicLocale.t('文件读取 SHA-256 不匹配'));verifiedBlobs.set(blob,s.hash);return blob}
 async function process(entry,{p=plugin(),find,importNew,add,fingerprint,full=false,isDeleted=()=>false,manualReimport=false,onPhase=()=>{}}){
  if(!supported(entry?.name)||typeof entry.id!=='string')throw Error(PublicLocale.t('不支持的文件'));let s;
  try{
   onPhase('核验文件指纹');if(!full&&validHash(entry.cachedHash)&&!(manualReimport&&importNew&&isDeleted(entry.cachedHash))){
     if(isDeleted(entry.cachedHash)){const cached=await p.cachedHash({id:entry.id});if(cached.hash===entry.cachedHash)return {result:'skipped',reused:true};}
     if(find(entry.cachedHash)){const saved=await p.bindCached({id:entry.id,hash:entry.cachedHash});if(saved.bound)return {result:'linked',reused:true};}
     else if(!importNew){const cached=await p.cachedHash({id:entry.id});if(cached.hash===entry.cachedHash)return {result:'unmatched',reused:true};}
   }
   onPhase('读取文件并核验 SHA-256');s=await p.inspect({id:entry.id});validate(s);if(isDeleted(s.hash)&&!(manualReimport&&importNew))return 'skipped';if(find(s.hash)&&!isDeleted(s.hash)){await p.bind({handle:s.handle,hash:s.hash});return 'linked'}if(!importNew)return 'unmatched';onPhase('传输文件内容');const blob=await read(p,s,fingerprint);onPhase('解析书名、简介、标签及正文统计并保存');const result=await add(blob,entry.path,s.hash);onPhase('保存文件关联');if(result==='pending')return 'pending';if(result==='deleted')return 'skipped';if(!find(s.hash))throw Error(PublicLocale.t('尚未确认正式入库，不建立文件关联'));try{await p.bind({handle:s.handle,hash:s.hash})}catch(e){return {result:'saved-unlinked',reason:e.message||'本地关联保存失败'}}return 'imported'}finally{if(s?.handle)await p.release({handle:s.handle}).catch(()=>{})}
 }
 return {plugin,validHash,supported,validate,read,process,verifiedFingerprint:blob=>verifiedBlobs.get(blob)};
})();

/* A1: no remote program or translation service. Only the native file export and browser launch bridge. */
const FicArchiveAndroid=(()=>{
 const CHUNK=192*1024,MAX=256*1024*1024;
 const plugin=()=>{const p=globalThis.Capacitor?.Plugins?.FicArchiveFiles;if(!p)throw Error(PublicLocale.t('安卓文件接口未连接（此页面不是已安装的 A1 应用）'));return p};
 let busy=false;
 function safeName(name){return String(name||'FicArchive_export').replace(/[\\/\x00-\x1f\x7f]/g,'_').slice(0,180)||'FicArchive_export'}
 async function saveBlob(blob,name){
  if(busy)throw Error(PublicLocale.t('请先完成当前文件保存'));
  if(!(blob instanceof Blob)||blob.size>MAX)throw Error(PublicLocale.t('文件超过 A1 导出安全限制（256 MiB）'));
  if(globalThis.FicArchivePlatform?.kind==='web')return FicArchivePlatform.saveBlob(blob,safeName(name));
  const p=plugin();busy=true;let id;
  try{
   const b=await p.begin({name:safeName(name),mime:blob.type.split(';')[0]||'application/octet-stream',size:blob.size});id=b.id;
   for(let offset=0;offset<blob.size;offset+=CHUNK){const bytes=new Uint8Array(await blob.slice(offset,offset+CHUNK).arrayBuffer());let raw='';for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));await p.append({id,offset,data:btoa(raw)})}
   const result=await p.save({id});if(result.cancelled)throw Error(PublicLocale.t('已取消文件保存'));if(!result.verified)throw Error(PublicLocale.t('文件未通过回读校验，请检查后重新导出'));return result;
  }finally{try{if(id)await p.abort({id})}catch{}busy=false}
 }
 async function openExternal(url){const u=new URL(url,location.href);if(u.protocol!=='https:'&&u.protocol!=='http:')throw Error(PublicLocale.t('仅允许打开 HTTP/HTTPS 外部链接'));return plugin().openExternal({url:u.href})}
 return {saveBlob,openExternal,safeName,isBusy:()=>busy};
})();

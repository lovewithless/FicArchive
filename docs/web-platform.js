/* Browser-only capabilities. This file is loaded only by the static web build. */
globalThis.FicArchivePlatform=(()=>{
 const key='web:portable-association-hints';
 const empty=()=>({folders:[],items:[]});
 const normalized=(value)=>value&&Array.isArray(value.folders)&&Array.isArray(value.items)?value:empty();
 async function exportAssociations(){return normalized(await idbRead('meta',key))}
 function restoreAssociations({data}){
  // The common backup decoder validates entries before this function is called.
  return new Promise((resolve,reject)=>{
   const transaction=db.transaction('meta','readwrite'),store=transaction.objectStore('meta');
   const current=store.get(key);
   let result,error;
   current.onsuccess=()=>{
    try{
     const before=normalized(current.result);
     const folders=[...new Set([...before.folders,...data.folders])];
     const entries=new Map(before.items.map(x=>[JSON.stringify([x.hash,x.source,x.path]),x]));
     for(const x of data.items)entries.set(JSON.stringify([x.hash,x.source,x.path]),x);
     if(folders.length>2000||entries.size>100000)throw Error(PublicLocale.t('关联线索已达到安全容量，未写入'));
     store.put({folders,items:[...entries.values()]},key);
     result={hints:data.items.length,foldersRestored:0,linksRestored:0};
    }catch(failure){error=failure;transaction.abort()}
   };
   transaction.oncomplete=()=>resolve(result);
   transaction.onabort=()=>reject(error||transaction.error||Error(PublicLocale.t('未能保存关联线索')));
  });
 }
 function saveBlob(blob,name){
  const url=URL.createObjectURL(blob),link=document.createElement('a');
  link.href=url;link.download=name;link.hidden=true;document.body.append(link);
  try{link.click()}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
  return {downloadStarted:true};
 }
 return {kind:'web',files:Object.freeze({exportAssociations,restoreAssociations}),saveBlob};
})();

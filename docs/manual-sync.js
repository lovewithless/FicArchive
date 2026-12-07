/* L4a: conservative reconciliation of independent complete snapshots.
   No causal ancestry in L3 backups: absence is never a deletion, timestamps
   are never authority, overlapping changed records require explicit resolution. */
const LocalSync=(()=>{
 const canonical=x=>Array.isArray(x)?'['+x.map(canonical).join(',')+']':x&&typeof x==='object'?'{'+Object.keys(x).filter(k=>x[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}':JSON.stringify(x);
 const keyRecord=r=>JSON.stringify([r.collection,r.id]);
 function plan(local,remote){
  LocalBackup.validate(local);LocalBackup.validate(remote);
  const conflicts=[],added={records:0,pending:0,checkpoints:0};const deleted=new Set(local.deleted||[]);const remoteDeleted=new Set(remote.deleted||[]);
  function merge(name,a,b,key){const m=new Map(a.map(x=>[key(x),x]));for(const row of b){const k=key(row);if(!m.has(k)){if(deleted.has(k)){conflicts.push({store:name,key:k,reason:'本机已有持久删除标记，禁止旧备份复活记录'});continue}m.set(k,row);added[name]++}else if(canonical(m.get(k))!==canonical(row))conflicts.push({store:name,key:k,reason:'同一记录内容不同，缺少可确认的共同版本'});}return [...m.values()]}
  const result={generation:local.generation,records:merge('records',local.records,remote.records,keyRecord),pending:local.pending,checkpoints:local.checkpoints};
  const live=new Set(result.records.map(keyRecord));for(const k of remoteDeleted)if(!live.has(k))deleted.add(k);if(deleted.size)result.deleted=[...deleted].sort();
  // Detect the same content assigned to different work IDs. Never choose a winner.
  const owners=new Map(),workIds=new Map();for(const r of result.records.filter(r=>r.collection==='works')){for(const f of r.value.versions){const owner=owners.get(f.hash);if(owner&&owner!==r.id)conflicts.push({store:'records',key:JSON.stringify([owner,r.id]),reason:'相同文件指纹位于不同作品，请先核对作品关联'});owners.set(f.hash,r.id);const ao=String(f.aoId||r.value.aoId||'');if(ao){const old=workIds.get(ao);if(old&&old!==r.id)conflicts.push({store:'records',key:JSON.stringify([old,r.id]),reason:'相同 AO3 ID 位于不同作品，请先核对作品关联'});workIds.set(ao,r.id)}}}
  if(!conflicts.length)LocalBackup.validate(result);
  return {added,deletionChanged:canonical(local.deleted||[])!==canonical(result.deleted||[]),conflicts,remotePending:remote.pending.length,remoteCheckpoints:remote.checkpoints.length,result:conflicts.length?null:structuredClone(result)};
 }
 // Only a checked direct common parent allows field reconciliation. No clock ordering.
 async function threeWay(local,remoteText,baseText){
  LocalBackup.validate(local);
  const remote=await LocalBackup.decode(remoteText),base=await LocalBackup.decode(baseText);
  const localId=(await LocalBackup.decode(await LocalBackup.encode(local))).sha256;
  const isChild=(p,id)=>id===base.sha256||p.parents?.includes(base.sha256);
  if(!isChild(local,localId)||!isChild(remote.payload,remote.sha256))throw Error(PublicLocale.t('所选共同版本不是双方可核验的直接父快照；请改用保守合并或选择正确备份'));
  return mergeAtBase(local,remote,base);
 }
 function mergeAtBase(local,remote,base,choices=null){
  const map=p=>new Map(p.records.map(r=>[keyRecord(r),r]));
  const B=map(base.payload),L=map(local),R=map(remote.payload),records=[],conflicts=[];
  const added={records:0,pending:0,checkpoints:0};let modified=0;const localDeleted=new Set(local.deleted||[]),remoteDeleted=new Set(remote.payload.deleted||[]);
  const eq=(a,b)=>canonical(a)===canonical(b),conflict=(key,reason)=>conflicts.push({store:'records',key,reason});
  const used=new Set();
  function mergeTagNames(base,local,remote){
   if(eq(local,remote)||eq(remote,base))return {value:local};
   if(eq(local,base))return {value:remote};
   const toMap=values=>{
    if(values===undefined)return new Map();
    if(!Array.isArray(values)||values.some(t=>typeof t!=='string'||!FicArchiveShared.norm(t)))return null;
    const map=new Map(values.map(t=>[FicArchiveShared.norm(t),t]));
    return map.size===values.length?map:null;
   };
   const b=toMap(base),l=toMap(local),r=toMap(remote);
   if(!b||!l||!r)return null;
   for(const [key,label] of b)if(l.get(key)!==label||r.get(key)!==label)return null;
   const merged=new Map(l);
   for(const [key,label] of r){
    if(merged.has(key)&&merged.get(key)!==label)return null;
    merged.set(key,label);
   }
   return {value:[...merged.values()]};
  }

  function choose(key,field,reason,l,r,b,allowed=['local','remote']){
   const id=JSON.stringify([key,field]); const decision=choices?.get(id);
   if(decision!==undefined){if(!allowed.includes(decision))throw Error(PublicLocale.t('无效冲突选择'));used.add(id);return decision==='remote'?r:l;}
   conflicts.push({store:'records',key,reason,id,field,local:l,remote:r,base:b,allowed});return l;
  }
  for(const k of new Set([...L.keys(),...R.keys(),...B.keys()])){
   const b=B.get(k),l=L.get(k),r=R.get(k);let chosen=l;
   if(!l&&r&&localDeleted.has(k)){chosen=choose(k,null,'本机已删除此记录，采用远端将明确恢复',l,r,b);}
   else if(eq(l,r)||eq(r,b)){/* preserve local including confirmed local deletion */}
   else if(!r){chosen=choose(k,null,'远端删除记录，本阶段不自动删除本机记录',l,r,b,['local']);}
   else if(eq(l,b)){chosen=r;}
   else if(!b||!l){chosen=choose(k,null,'独立新增同一 ID，或本机删除与远端修改冲突',l,r,b);}
   else if(l.collection==='settings'&&l.id==='preferences'){
    const {a66CustomTagNames:baseNames,...baseSettings}=b.value;
    const {a66CustomTagNames:localNames,...localSettings}=l.value;
    const {a66CustomTagNames:remoteNames,...remoteSettings}=r.value;
    const merged=mergeTagNames(baseNames,localNames,remoteNames);
    if(!merged||eq(localNames,baseNames)&&eq(remoteNames,baseNames)){
     chosen=choose(k,null,'设置双方均有修改，请核对自定义 Tag 名称及其他设置',l,r,b);
    }else{
     let value=localSettings;
     if(!eq(localSettings,remoteSettings)&&!eq(remoteSettings,baseSettings)){
      value=eq(localSettings,baseSettings)?remoteSettings:choose(k,'其他设置','双方均修改了其他设置',localSettings,remoteSettings,baseSettings);
     }
     chosen={...l,value:{...value}};
     if(merged.value!==undefined)chosen.value.a66CustomTagNames=merged.value;
    }
   }
   else if(!['works','authors'].includes(l.collection)){chosen=choose(k,null,'此类记录双方均有修改，暂不自动合并',l,r,b);}
   else{
    const fields={};for(const f of new Set([...Object.keys(b.value),...Object.keys(l.value),...Object.keys(r.value)])){
     const bv=b.value[f],lv=l.value[f],rv=r.value[f];let v=lv;
     if(eq(lv,rv)||eq(rv,bv)){}else if(eq(lv,bv))v=rv;else v=choose(k,f,'双方修改同一字段：'+f+'（数组和嵌套对象整体比较）',lv,rv,bv);
     if(v!==undefined)fields[f]=v;
    }
    chosen={...l,value:fields};
   }
   if(chosen){records.push(chosen);if(!l)added.records++;else if(!eq(l,chosen))modified++;}
  }
  const result={generation:local.generation,records,pending:local.pending,checkpoints:local.checkpoints};
  const live=new Set(records.map(keyRecord)),deleted=new Set([...localDeleted,...remoteDeleted]);for(const k of live)deleted.delete(k);for(const k of L.keys())if(!live.has(k))deleted.add(k);if(deleted.size)result.deleted=[...deleted].sort();const deletionChanged=!eq(local.deleted||[],result.deleted||[]);
  if(choices&&used.size!==choices.size)throw Error(PublicLocale.t('冲突选择与预览不一致'));
  if(!conflicts.length){try{LocalBackup.validate(result);const check=plan(result,{...result,records:[]});conflicts.push(...check.conflicts)}catch(e){conflict('合并结果',e.message)}}
  return {added,modified,deletionChanged,conflicts,remotePending:remote.payload.pending.length,remoteCheckpoints:remote.payload.checkpoints.length,result:conflicts.length?null:structuredClone(result),remoteId:remote.sha256,baseId:base.sha256,...(conflicts.length&&conflicts.every(c=>c.id)?{resolve:decisions=>{if(!(decisions instanceof Map)||decisions.size!==conflicts.length||conflicts.some(c=>!decisions.has(c.id)))throw Error(PublicLocale.t('请逐项确认全部冲突'));return mergeAtBase(local,remote,base,decisions)}}:{})};
 }
 // Resolve only integrity-checked snapshots. Missing links or incomparable common
 // ancestors stop the operation; no newest-wins or silent fallback to union.
 async function multiWay(local,remoteText,resolve,{maxNodes=24,maxBytes=128*1024*1024}={}){
  LocalBackup.validate(local);
  const cache=new Map(),visiting=new Set(),done=new Set();let bytes=0;
  const add=async(text,expected)=>{if(typeof text!=='string')throw Error(PublicLocale.format("缺少父快照：{0}",(expected)));bytes+=new TextEncoder().encode(text).length;if(bytes>maxBytes)throw Error(PublicLocale.t('历史快照读取超过安全预算，请缩小同步范围'));const d=await LocalBackup.decode(text);if(expected&&d.sha256!==expected)throw Error(PublicLocale.t('父快照 SHA-256 不匹配'));if(!cache.has(d.sha256)&&cache.size>=maxNodes)throw Error(PublicLocale.t('历史快照数量超过安全预算，请手动选择共同版本'));cache.set(d.sha256,d);return d};
  const l=await add(await LocalBackup.encode(local)),r=await add(remoteText);
  if(l.sha256===r.sha256)return {...mergeAtBase(local,r,l),historyNodes:1};
  // An identical snapshot or known ancestor can be used without resolving its
  // older history; never use a shared hash without checking its actual content.
  const direct=[l.sha256,...(l.payload.parents||[])].filter(h=>[r.sha256,...(r.payload.parents||[])].includes(h));
  if(direct.length===1&&(direct[0]===l.sha256||direct[0]===r.sha256||((l.payload.parents||[]).length===1&&(r.payload.parents||[]).length===1))){const h=direct[0];const b=cache.get(h)||await add(await resolve(h),h);return {...mergeAtBase(local,r,b),historyNodes:cache.size};}
  async function visit(h){if(visiting.has(h))throw Error(PublicLocale.t('快照父链循环'));if(done.has(h))return;visiting.add(h);const d=cache.get(h)||await add(await resolve(h),h);for(const p of d.payload.parents||[])await visit(p);visiting.delete(h);done.add(h)}
  await visit(l.sha256);await visit(r.sha256);
  const ancestors=h=>{const set=new Set(),stack=[h];while(stack.length){const x=stack.pop();if(set.has(x))continue;set.add(x);stack.push(...(cache.get(x).payload.parents||[]))}return set};
  const la=ancestors(l.sha256),ra=ancestors(r.sha256),common=[...la].filter(h=>ra.has(h));
  const older=new Set();for(const h of common)for(const a of ancestors(h))if(a!==h)older.add(a);
  const maximal=common.filter(h=>!older.has(h));if(maximal.length!==1)throw Error(maximal.length?PublicLocale.t('存在多个互不包含的共同版本，暂停自动合并'):PublicLocale.t('没有可核验的共同版本，暂停自动合并'));
  return {...mergeAtBase(local,r,cache.get(maximal[0])),historyNodes:cache.size};
 }
 return {plan,threeWay,multiWay};
})();

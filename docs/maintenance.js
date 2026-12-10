/* Maintenance candidate: local-only lookups and optional native edge-to-edge. */
(()=>{
 const D=FicArchiveDomain, $id=id=>document.getElementById(id);
 const tr=(zh,en,tw=zh,ja=en)=>({en,'zh-TW':tw,ja}[document.documentElement.lang]|| (document.documentElement.lang.startsWith('en')?en:document.documentElement.lang.startsWith('ja')?ja:document.documentElement.lang==='zh-Hant'?tw:zh));
 let dict=null,dictPromise=null;
 function dictionary(){return globalThis.ficA66Dictionary?.()||dict}
 function cached(value,scope,source=dictionary()){
  if(typeof value!=='string')return '';
  return source?.lookup(value,!['title','summary','series'].includes(scope))||value;
 }
 globalThis.ficMaintenanceCached=cached;
 function warm(){return dictPromise??=Promise.resolve().then(()=>globalThis.ficA63TagDictionary?.()).then(d=>{dict=d||dict;return dict}).catch(()=>null).finally(()=>{dictPromise=null})}
 function el(tag,cls,txt){let e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e}
 const nameOf=g=>g.names[0]||g.key;
 function authors(){return authorGroups().map(g=>({scope:'author',key:g.key,label:nameOf(g),detail:[g.key,...g.names,...(g.aliases||[]),`${g.works.length} ${tr('部','works','部','作品')}`].join(' · ')}))}
 function choices(input,host,source,pick){
  let revision=0,rows,index,indexedDictionary;
  function draw(){
   revision++;
   const query=norm(input.value);
   host.replaceChildren();
   if(!query)return;
   const lookup=dictionary();
   rows??=source();
   if(!index||lookup!==indexedDictionary){
    indexedDictionary=lookup;
    index=rows.map(row=>{
     const translated=cached(row.label,row.scope,lookup);
     return {row,translated,label:norm(row.label),search:norm([row.label,row.key,row.detail,translated].join(' '))};
    });
   }
   const ranks=Array.from({length:6},()=>[]);
   for(const entry of index){
    if(!entry.search.includes(query))continue;
    const rank=(entry.label===query?0:entry.row.scope==='author'?2:4)+Number(!entry.label.startsWith(query));
    if(ranks[rank].length<30)ranks[rank].push(entry);
   }
   for(const {row,translated} of ranks.flat().slice(0,30)){
    const button=el('button','maintenance-choice');
    button.type='button';
    const scope=scopes.find(([key])=>key===row.scope);
    button.append(el('span','',row.scope==='author'?row.label:translated),el('small','muted',row.scope==='author'?row.detail:[row.label,scope?tr(...scope.slice(1)):row.scope].join(' · ')));
    button.onclick=()=>{revision++;pick(row);host.replaceChildren()};
    host.append(button);
   }
   if(!host.firstChild)host.append(el('small','muted',tr('没有匹配候选','No matches','沒有符合項目','候補なし')));
  }
  input.addEventListener('input',e=>{
   if(e.isComposing)return;
   draw();
   const token=revision;
   void warm().then(()=>{
    if(input.isConnected&&token===revision&&document.activeElement===input&&dictionary()!==indexedDictionary)draw();
   });
  });
  input.addEventListener('focus',draw);
  input.addEventListener('keydown',e=>{
   if(e.isComposing){if(e.key==='Enter')e.preventDefault();return}
   if(e.key==='Escape'&&host.firstChild){revision++;host.replaceChildren();e.stopPropagation()}
  });
  return {draw,reset(){rows=null;index=null;host.replaceChildren();revision++}};
 }
 function pickAuthor(input,hidden,host,groups){return choices(input,host,()=>groups||authors(),r=>{input.value=r.label;hidden.value=r.key})}
 globalThis.ficMaintenanceAlias=groups=>{
  const old=$id('a612-alias-query');old.hidden=true;
  const rows=groups.map(g=>({scope:'author',key:g.key,label:nameOf(g),detail:[g.key,...g.names,...(g.aliases||[]),`${g.works.length} ${tr('部','works','部','作品')}`].join(' · ')}));
  for(const id of ['a612-alias-from','a612-alias-to']){const select=$id(id);select.hidden=true;const input=el('input','maintenance-author');input.type='search';input.placeholder=tr('搜索作者或账号','Search author or account','搜尋作者或帳號','作者・アカウントを検索');const host=el('div','maintenance-choices');select.before(input,host);choices(input,host,()=>rows,r=>{select.replaceChildren(new Option(r.label,r.key));select.value=r.key;input.value=r.label+' · '+r.key});input.addEventListener('input',()=>{select.value=''})}
 };
 const scopes=[['all','综合搜索','All fields','綜合搜尋','すべて'],['title','书名','Title','書名','タイトル'],['author','作者','Author','作者','作者'],['tags','Tags','Tags','Tags','タグ'],['pair','配对','Relationship','配對','カップリング'],['character','角色','Character','角色','キャラクター'],['fandom','粉丝圈','Fandom','粉絲圈','ジャンル'],['series','系列','Series','系列','シリーズ'],['summary','简介','Summary','簡介','あらすじ'],['note','笔记','Notes','筆記','メモ']];
 function candidates(scope){
  let result=[],seen=new Set();const add=(scope,value)=>{if(typeof value!=='string'||!value.trim())return;let k=scope+'\0'+norm(value);if(seen.has(k))return;seen.add(k);result.push({scope,key:value,label:value,detail:''})};
  if(scope==='author'||scope==='all')result.push(...authors());if(scope==='author'||['summary','note'].includes(scope))return result;
  D.withReadSnapshot(()=>{for(const w of state.works){if(w.hidden&&page!=='hidden')continue;const m=workMeta(w);if(scope==='title'||scope==='all')for(const t of [m.title,w.override?.chineseTitle,...arr(w.versions).map(v=>v.title)])add('title',t);
   if(scope==='tags'||scope==='all')for(const t of [...arr(m.tags),...arr(m.fandoms),...arr(m.relationships),...arr(m.characters),...arr(m.warnings),...arr(w.customTags)])add('tags',t);
   for(const [k,field] of [['pair','relationships'],['character','characters'],['fandom','fandoms']])if(scope===k||scope==='all')for(const t of arr(m[field]))add(k,t);
   if(scope==='series'||scope==='all')for(const e of D.seriesEntries(w))add('series',e.name);
  }});if(scope==='tags'||scope==='all')for(const g of arr(state.settings.tagAliases)){add('tags',g.name);for(const t of arr(g.tags))add('tags',t)}return result;
 }
 function searchUI(){const input=$id('q'),form=$id('filterform');if(!input||!form||$id('qScope'))return;const row=el('div','fic-search-composite'),select=el('select'),exact=el('input'),host=el('div','maintenance-choices maintenance-search-choices');select.id='qScope';select.setAttribute('aria-label',tr('搜索范围','Search scope','搜尋範圍','検索範囲'));for(const [v,...labels] of scopes)select.add(new Option(v==='all'?tr('综合','All','綜合','すべて'):tr(...labels),v));select.value=filters.qScope||'all';exact.type='hidden';exact.id='qExact';exact.value=filters.qExact||'';const search=input.closest('.search');input.before(row);row.append(select,input,exact);search.after(host);let picker=choices(input,host,()=>candidates(select.value),r=>{select.value=r.scope;exact.value=r.key;input.value=r.label;form.requestSubmit()});select.onchange=()=>{exact.value='';picker.reset();if(input.value)picker.draw()};input.addEventListener('input',()=>{exact.value=''});void warm();}
 const oldLib=renderLibrary;renderLibrary=function(...a){const r=oldLib.apply(this,a);searchUI();return r};
 const oldBulk=openBulkEditor;openBulkEditor=function(ids,tagAction=null){const r=oldBulk(ids,tagAction);const form=$id('bulkform');if(!tagAction&&form&&!$id('maintenance-bulk-author')){const wrap=el('div','maintenance-bulk'),label=el('label','',tr('批量修改作者名称（留空不修改）','Replace author name (blank = unchanged)','批次修改作者名稱（留空不修改）','作者名を一括変更（空欄は変更なし）'));const input=el('input'),key=el('input'),host=el('div','maintenance-choices');input.id='maintenance-bulk-author';key.id='maintenance-bulk-key';key.type='hidden';label.htmlFor=input.id;input.placeholder=tr('输入新名称或选择已有作者','New name or existing author','輸入新名稱或選擇作者','新規名または既存作者');wrap.append(label,input,key,host,el('small','muted',tr('仅修改私人展示作者；保留原文件署名与账号。','Private display override only; original file attribution retained.','僅修改私人顯示作者，保留原始署名與帳號。','個人表示のみ変更、原本の署名は保持。')));form.prepend(wrap);pickAuthor(input,key,host);input.addEventListener('input',()=>{key.value=''})}return r};
 // Fixed trusted URLs only, open through existing external browser bridge when installed.
 const links=()=>[['GitHub','https://github.com/lovewithless/FicArchive'],[tr('版本更新与下载','Releases & downloads','版本更新與下載','リリース・ダウンロード'),'https://github.com/lovewithless/FicArchive/releases/latest'],[tr('问题反馈与建议','Issues & feedback','問題回報與建議','不具合・提案'),'https://github.com/lovewithless/FicArchive/issues']];
 function nativePlugin(){return globalThis.Capacitor?.getPlatform?.()==='android'?globalThis.Capacitor?.Plugins?.FicArchiveLocalLibrary:null}
 const storageKey='ficarchive-maintenance-bars-v1';function prefs(){try{return JSON.parse(localStorage.getItem(storageKey))||{}}catch{return {}}}
 async function bars(p){const plugin=nativePlugin();if(!plugin)return;try{await plugin.setImmersiveSkin({enabled:!!p.enabled,iconMode:['auto','white','dark'].includes(p.iconMode)?p.iconMode:'auto'})}catch(e){console.warn('Immersive bars unavailable',e);throw e}}
 globalThis.ficMaintenanceInsets=(top,bottom,left,right,wallWidth,wallHeight,keyboard)=>{const r=document.documentElement;for(const [k,v] of Object.entries({top,bottom,left,right}))r.style.setProperty('--fic-inset-'+k,Math.max(0,Math.min(200,Number(v)||0))+'px');r.classList.toggle('fic-immersive',!!prefs().enabled)};
 function about(){const panel=document.querySelector('#view .a63-about');if(!panel||panel.querySelector('.maintenance-links'))return;const box=el('div','maintenance-links row');for(const [label,url] of links()){const a=el('a','',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.onclick=e=>{if(nativePlugin()){e.preventDefault();void FicArchiveAndroid.openExternal(url).catch(err=>notify(err.message,true))}};box.append(a)}panel.append(box);
 }
 globalThis.ficMaintenanceHasBars=()=>!!nativePlugin();
 globalThis.ficMaintenanceBeautyBars=panel=>{
 if(nativePlugin()){const group=el('div','maintenance-bars');const p=prefs();const checkbox=el('input'),icons=el('select'),save=el('button','',tr('应用系统栏','Apply system bars','套用系統列','システムバーを適用'));checkbox.type='checkbox';checkbox.checked=!!p.enabled;for(const [key,label] of [['auto',tr('自动（按皮肤配色）','Auto (skin colors)','自動（依皮膚配色）','自動（スキン配色）')],['white',tr('白色','White','白色','白')],['dark',tr('深色','Dark','深色','黒')]])icons.add(new Option(label,key));icons.value=p.iconMode||'auto';const l=el('label');l.append(checkbox,document.createTextNode(tr('沉浸式系统栏','Immersive system bars','沉浸式系統列','没入型システムバー')));const l2=el('label');l2.append(document.createTextNode(tr('系统图标颜色','System icon color','系統圖示顏色','システムアイコン色')),icons);save.type='button';save.onclick=async()=>{const prev=prefs(),next={enabled:checkbox.checked,iconMode:icons.value};try{localStorage.setItem(storageKey,JSON.stringify(next));await bars(next);notify(tr('系统栏设置已保存','System bars saved','系統列設定已儲存','設定を保存しました'))}catch(e){localStorage.setItem(storageKey,JSON.stringify(prev));await bars(prev).catch(()=>{});notify(tr('系统栏设置失败','System bars unavailable','系統列設定失敗','設定できません'),true)}};group.append(l,l2,save);panel.append(group)}
 }
 new MutationObserver(about).observe($id('view'),{childList:true});if(nativePlugin())void bars(prefs()).catch(()=>{});
})();

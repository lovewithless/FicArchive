/* A6.6: local-only tag catalogue, editor choices, cached CP labels. */
(()=>{
 const D=FicArchiveDomain,C=A62Core;
 const make=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e};
 const btn=(text,fn,cls='quiet')=>{const b=make('button',cls,text);b.type='button';b.onclick=fn;return b};
 const safe=fn=>async(...args)=>{try{await fn(...args)}catch(e){notify(e.message,true)}};
 const key=t=>norm(t),valid=t=>{t=String(t??'').trim();if(!t||t.length>500||/[\r\n]/.test(t))throw Error(PublicLocale.t('请输入单行非空 Tag 名称（最多500字符）'));return t};
 function keepNames(map,labels){
  for(const t of arr(labels))if(typeof t==='string'&&t.trim()&&!map.has(key(t)))map.set(key(t),t);
 }
 function names(s,used=D.privateTagDirectory(s.works)){
  const map=new Map();keepNames(map,s.settings.a66CustomTagNames);keepNames(map,used.map(g=>g.name));return map;
 }
 function groups(s){
  const directory=D.privateTagDirectory(s.works);
  const used=new Map(directory.map(g=>[g.key,g]));
  return [...names(s,directory)].map(([k,name])=>({...used.get(k),key:k,name,total:used.get(k)?.total||0,hidden:used.get(k)?.hidden||0,ids:used.get(k)?.ids||[]})).sort((a,b)=>b.total-a.total||a.name.localeCompare(b.name));
 }
 globalThis.ficA66TagGroups=groups;
 globalThis.ficA66RetainTags=s=>{s.settings.a66CustomTagNames=[...names(s).values()]};
 // Old work-only labels must survive edits to the last association.
 globalThis.ficA66SaveTaggedWork=async(w,next,catalogue=null)=>{
  catalogue??=names(state);
  keepNames(catalogue,w.customTags);keepNames(catalogue,next.customTags);
  next.customTags=[...new Set(arr(next.customTags).map(t=>catalogue.get(key(t))||t).filter(t=>typeof t==='string'&&t.trim()))];
  const settings={...state.settings,a66CustomTagNames:[...catalogue.values()]};
  const records=[{collection:'works',id:w.id,value:next},{collection:'settings',id:'preferences',value:settings}];
  const run=()=>persistRecords(records);
  const task=saveChain.then(run,run);saveChain=task.catch(()=>{});await task;
  state.settings=settings;
 };
 globalThis.ficA66SavePersonal=async(id,patch)=>{
  assertEditAvailable();if(editBusy||bulkRunning)throw Error(PublicLocale.t('正在保存，请稍后'));editBusy=true;
  try{
   const w=state.works.find(x=>x.id===id);if(!w)throw Error(PublicLocale.t('作品已不存在'));
   const next={...w,...patch,customTags:arr(patch.customTags).map(valid)};
   await ficA66SaveTaggedWork(w,next);Object.assign(w,next);
  }finally{editBusy=false}
 };
 const legacy=renderAliases;
 renderAliases=function(){if(page==='legacyAliases')return legacy();renderTagCatalogue()};
 renderPrivateTags=renderTagCatalogue;
 function renderTagCatalogue(){
  const root=$('view');root.innerHTML=PublicLocale.markup('<div class="panel a66-tag-catalogue"><div class="row"><p class="muted grow">创建自己的分类标签，不修改原始 AO3 Tags。</p><button id="a66-tag-new" class="primary">＋ 新增</button></div><input id="facetq" type="search" placeholder="搜索自定义 Tag"><div id="facetlist"></div></div>');
  $('a66-tag-new').onclick=()=>editTag(null);
  const rows=groups(state),byKey=new Map(rows.map(g=>[g.key,g]));
  bindDirectory('facetlist','facetq',rows,(g,q)=>key(g.name).includes(q),g=>PublicLocale.markup`<div class="listrow row"><button class="quiet grow a66-tag-name" data-facet="customTags" data-catalogue-scope="includeHidden" data-val="${E(g.name)}">${E(g.name)} <small>${g.total} 部${g.hidden?'（隐藏 '+g.hidden+'）':''}</small></button><button data-a66-rename="${E(g.key)}">修改</button><button data-a66-remove="${E(g.key)}">删除</button></div>`,PublicLocale.markup('<p class="empty">暂未创建自定义 Tag</p>'));
  $('facetlist').addEventListener('click',e=>{const b=e.target.closest('[data-a66-rename],[data-a66-remove]');if(!b)return;const g=byKey.get(b.dataset.a66Rename??b.dataset.a66Remove);if(!g)return;if(b.hasAttribute('data-a66-rename'))editTag(g);else void removeTag(g)});
 }
 function editTag(g){dialog(PublicLocale.markup`<div class="row"><h2 class="grow">${g?'修改':'新增'}自定义 Tag</h2><button data-close>取消</button></div><form id="a66-tag-form"><label for="a66-tag-name">自定义名称</label><input id="a66-tag-name" maxlength="500" value="${E(g?.name||'')}"><p class="muted tiny">${g?'影响 '+g.total+' 部作品（含隐藏 '+g.hidden+' 部）。':'只填写名称，无需填写原始标签。'}</p><button class="primary" type="submit">保存</button><p class="edit-error error" role="alert"></p></form>`);$('a66-tag-form').onsubmit=async e=>{e.preventDefault();try{const name=valid($('a66-tag-name').value),k=key(name);const existing=names(state);if(existing.has(k)&&k!==g?.key)throw Error(PublicLocale.t('已有同名自定义 Tag，请直接使用已有标签'));if(g&&name!==g.name&&!await A612UI.confirmAction('将「'+g.name+'」改为「'+name+'」？涉及 '+g.total+' 部作品（含隐藏 '+g.hidden+' 部）。旧别名与智能书架规则不会自动改写，请核对相关筛选。','确认修改'))return;await localStateEdit(s=>{const map=names(s);if(g&&!map.has(g.key))throw Error(PublicLocale.t('标签已变化，请重试'));if(map.has(k)&&k!==g?.key)throw Error(PublicLocale.t('已有同名标签'));if(g){map.delete(g.key);for(const w of s.works)if(arr(w.customTags).some(t=>key(t)===g.key)){const tags=new Map(arr(w.customTags).map(t=>[key(t)===g.key?k:key(t),key(t)===g.key?name:t]));w.customTags=[...tags.values()]}}map.set(k,name);s.settings.a66CustomTagNames=[...map.values()]});$('dialog').close();render();notify(PublicLocale.t('自定义 Tag 已保存'))}catch(err){$('a66-tag-form')?.querySelector('.edit-error')?.replaceChildren(document.createTextNode(err.message))}}}
 const removeTag=safe(async g=>{if(!await A612UI.confirmAction('删除「'+g.name+'」并从 '+g.total+' 部作品（含隐藏 '+g.hidden+' 部）移除？不会删除小说、AO3 标签或旧别名。已保存筛选条件不自动改写。','确认删除'))return;await localStateEdit(s=>{const map=names(s);map.delete(g.key);for(const w of s.works)if(arr(w.customTags).some(t=>key(t)===g.key))w.customTags=arr(w.customTags).filter(t=>key(t)!==g.key);s.settings.a66CustomTagNames=[...map.values()]});render();notify(PublicLocale.t('自定义 Tag 已删除'))});
 // Draft only: adding/removing inside editor does not mutate settings until Save.
 globalThis.ficA66MountTags=()=>{
  const host=$('a66-editor-tags'),target=$('edtags');if(!host||!target)return;
  const chips=make('div','a66-chips'),input=make('input','a66-tag-query'),results=make('div','a65-results');input.type='search';input.maxLength=500;input.placeholder=PublicLocale.t('搜索或新增自定义 Tag…');input.setAttribute('data-a66-transient','');input.autocomplete='off';input.setAttribute('aria-label',PublicLocale.t('搜索或新增自定义 Tag'));host.append(chips,input,results);let draftNames=names(state);
  const selected=()=>D.tagLines(target.value,'lines');
  function set(list){target.value=list.join('\n');draw()}
  function add(text){const name=valid(text),k=key(name),v=draftNames.get(k)||name;draftNames.set(k,v);if(!selected().some(t=>key(t)===k))set([...selected(),v]);input.value='';draw()}
  function draw(){const picked=selected();chips.replaceChildren();for(const t of picked){const chip=make('span','a66-chip',t);const remove=btn('×',()=>set(selected().filter(x=>key(x)!==key(t))));remove.setAttribute('aria-label',PublicLocale.format("移除 {0}",(t)));chip.append(remove);chips.append(chip)}const q=key(input.value);results.replaceChildren();results.hidden=!q&&document.activeElement!==input;if(results.hidden)return;const pickedKeys=new Set(picked.map(key));for(const [k,t] of draftNames){if(results.children.length===30)break;if(k.includes(q)&&!pickedKeys.has(k))results.append(btn(t,()=>add(t)))}if(q&&!draftNames.has(q)){const b=btn(PublicLocale.format("＋ 新增「{0}」",(input.value.trim())),()=>{try{add(input.value)}catch(e){notify(e.message,true)}});results.append(b)}if(!results.children.length)results.append(make('small','muted',PublicLocale.t('没有其他匹配标签')))}
  results.addEventListener('pointerdown',e=>{if(e.target.closest('button'))e.preventDefault()});input.oninput=draw;input.onfocus=draw;input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229){e.preventDefault();if(input.value.trim())try{add(input.value)}catch(err){notify(err.message,true)}}};host.addEventListener('focusout',()=>setTimeout(()=>{if(!host.contains(document.activeElement))results.hidden=true},120));globalThis.ficA67CommitTagDraft=()=>{if(!input.value.trim())return true;const name=valid(input.value);if(!confirm(PublicLocale.format("将「{0}」添加到当前作品？取消可继续编辑搜索内容。",(name))))return false;add(name);return true};globalThis.ficA66ResetTags=()=>{draftNames=names(state);input.value='';draw()};draw();
 };
 // CP display is presentation only. Explicit common-pair names win; cached translations otherwise.
 let pairCache=null;
 function pairSources(){const generation=typeof localGeneration==='number'?localGeneration:null;if(pairCache?.works===state.works&&pairCache.generation===generation)return pairCache.map;const map=new Map();for(const w of state.works){if(w.hidden)continue;for(const t of arr(workMeta(w).relationships)){const k=D.pairingFilterKey(t);if(!k)continue;let set=map.get(k);if(!set)map.set(k,set=new Set());set.add(t)}}pairCache={works:state.works,generation,map};return map}
 function cpName(k,raw,force=false){raw=String(raw||k||'');if(!force&&!globalThis.ficA66TranslationVisible?.($('view')))return raw;const custom=arr(state.settings.commonPairs).find(p=>p.key===k)?.label;if(custom?.trim())return custom;const dict=globalThis.ficA66Dictionary?.();const lookup=t=>dict?.lookup(t,true)||A2TranslationCore.defaults.get(t)||'';const direct=lookup(raw);if(direct)return direct;const parts=raw.split('/');if(parts.length>1){const translated=parts.map(t=>lookup(t.trim())||(t.trim()==='Draco'?lookup('Draco Malfoy'):t.trim()==='Harry'?lookup('Harry Potter'):'')||(/[\u3400-\u9fff]/.test(t)?t.trim():''));if(translated.every(Boolean))return translated.join('/')}
  // Pair identity is already determined by the domain layer. Only reuse cached labels from that exact identity.
  const translations=new Set([...pairSources().get(k)||[]].map(lookup).filter(x=>x&&/[\u3400-\u9fff]/.test(x)));if(translations.size===1)return [...translations][0];return raw}
 globalThis.ficA66CPName=cpName;
 globalThis.ficA66RefreshCP=root=>{for(const el of root?.querySelectorAll('[data-a66-cp]')||[]){const v=cpName(el.dataset.a66Cp,el.dataset.a66Raw);if(el.textContent!==v)el.textContent=v}};
 globalThis.ficA66CPSettings=(stats,draft)=>{
  const raw=new Map(stats.counts.map(x=>[x.key,x.label]));for(const p of arr(state.settings.commonPairs))if(!raw.has(p.key))raw.set(p.key,p.label);for(const k of draft)if(!raw.has(k))raw.set(k,k);const counts=new Map(stats.counts.map(x=>[x.key,x.count]));
  dialog(PublicLocale.markup('<div class="a66-cp-head"><div class="row"><h2 class="grow">CP 统计显示设置</h2><button data-close>取消</button><button id="a612-cp-save" class="primary">保存显示设置</button></div><input id="a612-cp-query" type="search" placeholder="搜索中文或英文主 CP…"></div><div class="a66-cp-body"><div id="a612-cp-options" class="a65-results" hidden></div><p class="muted tiny">只显示已选主 CP · 长按条目可调整顺序</p><div id="a612-cp-selected"></div></div>'));const d=$('dialog');d.classList.add('a66-cp-dialog');d.addEventListener('close',()=>d.classList.remove('a66-cp-dialog'),{once:true});const input=$('a612-cp-query');let index;
  const aliases=new Map();
  for(const group of arr(state.settings.tagAliases))for(const tag of arr(group.tags)){
   const k=key(tag);if(!aliases.has(k))aliases.set(k,[]);aliases.get(k).push(group.name);
  }
  const build=()=>{const dict=globalThis.ficA66Dictionary?.(),rels=pairSources();return [...raw].map(([k,n])=>{const name=cpName(k,n,true),r=[...(rels.get(k)||[])],translated=r.map(t=>dict?.lookup(t,true)||'');return {k,n,name,search:key([k,n,name,...r,...translated,...[n,...r].flatMap(t=>aliases.get(key(t))||[])].join(' '))}})};
  function draw(){const chosen=$('a612-cp-selected'),opts=$('a612-cp-options');if(!chosen||!opts)return;chosen.replaceChildren();opts.replaceChildren();for(const [i,k] of draft.entries()){const row=make('div','row a612-cp-line');row.append(make('span','grow',cpName(k,raw.get(k))),btn(PublicLocale.t('移除'),()=>{draft.splice(i,1);draw()}));chosen.append(row)}ficA65Drag(chosen,'.a612-cp-line',(from,to)=>{draft.splice(to,0,draft.splice(from,1)[0]);draw()});const q=key(input.value);opts.hidden=!q;if(!q)return;const chosenKeys=new Set(draft);index??=build();for(const r of index){if(opts.children.length===30)break;if(chosenKeys.has(r.k)||!r.search.includes(q))continue;const b=btn('',()=>{draft.push(r.k);input.value='';draw()});b.append(make('span','',r.name+' · '+(counts.get(r.k)||0)+' 部'));if(r.name!==r.n)b.append(make('small','muted',r.n));opts.append(b)}if(!opts.children.length)opts.append(make('small','muted',PublicLocale.t('没有可添加的匹配项')))}
  input.oninput=draw;$('a612-cp-save').onclick=safe(async()=>{await localStateEdit(s=>{s.settings.a612StatsCP=[...new Set(draft)]});d.close();render();notify(PublicLocale.t('CP 显示设置已保存'))});draw();void globalThis.ficA63TagDictionary?.().then(()=>{if(input.isConnected){index=null;draw()}}).catch(()=>{});
 };
})();

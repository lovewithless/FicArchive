/* A2: original strings remain in state and data-val. Only text nodes in selected fields change. */
(()=>{
 const T=A2TranslationCore, P=TranslationProviders, key='ficarchive.a53.translation.enabled';
 let enabled=true;try{enabled=localStorage.getItem(key)!=='0'}catch{}
 const checkpointKey="ficarchive.a53.deepseekBatch";
 const limitKey='ficarchive.a54.deepseekCharacterLimit';
 const validLimit=value=>Number.isSafeInteger(value)&&value>=1&&value<=5000000;
 const retryKey='ficarchive.a56.retryCharacterLimit';
 const validRetry=value=>Number.isSafeInteger(value)&&value>=0&&value<=1000000;
 let sessionRetry=null;
 try{const raw=localStorage.getItem(retryKey);if(raw!==null&&validRetry(Number(raw)))sessionRetry=Number(raw)}catch{}
 const defaultRetry=limit=>Math.min(100000,Math.floor(limit/5));
 let keyOperation=false;
 let sessionModel='deepseek-flash',sessionLimit=100000;
 const sessionKeys=new Map(), profilesKey='ficarchive.translation.profiles.v1';
 let selectedProvider='deepseek', profiles={};
 try{const saved=JSON.parse(localStorage.getItem(profilesKey)||'{}');if(P.has(saved.provider))selectedProvider=saved.provider;for(const p of Object.keys(P.names)){const v=saved.profiles?.[p];if(v&&typeof v.model==='string'&&v.model.length<=180)profiles[p]={model:v.model};if(p==='custom'&&typeof v?.base==='string')profiles[p]={...profiles[p],base:v.base};}}catch{}
 function rememberProfile(provider,model,base){profiles[provider]={model,...(provider==='custom'?{base}: {})};selectedProvider=provider;try{localStorage.setItem(profilesKey,JSON.stringify({provider,profiles}))}catch{}}
 const providerLabel=opts=>P.name(opts.provider||'deepseek')+(opts.provider==='custom'?'（'+P.baseURL(opts.base)+'）':'');
 const usesNative=()=>Boolean(nativeBatch);
 let foregroundRequest;
 async function request(jobs,options){
  const request=new AbortController();foregroundRequest=request;
  try{return await T.request(jobs,{...options,signal:request.signal})}finally{foregroundRequest=null}
 }
 try{
   const savedLimit=Number(localStorage.getItem(limitKey));
   if(validLimit(savedLimit))sessionLimit=savedLimit;
 }catch{}
 function rememberLimit(value){
   sessionLimit=value;
   try{localStorage.setItem(limitKey,String(value))}catch{}
 }
 let epoch=0, pending=null, running=false, downloading=false, batching=false, cancelBatch=false, lastStatus='', displayOriginal=false, dialogOriginal=null;
 const capacitor=globalThis.Capacitor;
 const nativeBatch=capacitor?.getPlatform?.()==='android'&&capacitor.isPluginAvailable?.('FicArchiveTranslationBatch')
   ?capacitor.Plugins.FicArchiveTranslationBatch:null;
 let backgroundActive=false, syncTask=null, syncTimer=null;
 const originals=new WeakMap();
 const fields='[data-a2-field],button[data-facet][lang]';
 function restore(root){root.querySelectorAll('[data-a2-translated]').forEach(el=>{if(originals.has(el))el.textContent=originals.get(el);el.removeAttribute('data-a2-translated');el.removeAttribute('title')});globalThis.ficA66RefreshCP?.(root)}
 function message(text){const showProgress=/批量.*(\d|暂停)|正在下载/.test(text);text=PublicLocale.t(text);lastStatus=text;document.querySelectorAll('[data-a2-status]').forEach(el=>el.textContent=text);document.querySelectorAll('.a51-compact-translation [data-a2-status]').forEach(el=>el.hidden=!showProgress)}
 function stop(){epoch++;pending=null;}
 function setEnabled(value){enabled=value;displayOriginal=false;dialogOriginal=null;try{localStorage.setItem(key,value?'1':'0')}catch{};if(!value){stop();restore(document);message(PublicLocale.t('原文显示 · 缓存译文已关闭'))}else schedule(currentRoot());refreshControls()}
 function currentRoot(){const d=$('dialog');return d.open&&d.querySelector('[data-a2-field]')?d:$('view')}
 const isOriginal=root=>root===$('dialog')?(dialogOriginal??displayOriginal):displayOriginal;
 function refreshControls(){document.querySelectorAll('[data-a2-toggle]').forEach(b=>b.textContent=enabled?PublicLocale.t('关闭译文显示'):PublicLocale.t('启用译文显示'));document.querySelectorAll('[data-a2-original]').forEach(b=>b.textContent=!enabled?PublicLocale.t('启用译文'):isOriginal(b.closest('#dialog')||$('view'))?PublicLocale.t('显示译文'):PublicLocale.t('查看原文'));document.querySelectorAll('[data-a2-download]').forEach(b=>b.disabled=downloading)}
 function makeBar(settings=false){const bar=document.createElement('div');bar.className='panel a2-translation';bar.innerHTML=PublicLocale.markup('<p>在线翻译，译文保存在本机，断网可查看。未缓存内容显示原文，不自动付费翻译。Android 支持原生后台任务；浏览器需保持页面打开。</p><div class="row"><button data-a2-toggle type="button"></button><button data-a2-original type="button"></button></div><p class="muted tiny" data-a2-status role="status"></p>');bar.querySelector('[data-a2-toggle]').onclick=()=>setEnabled(!enabled);bar.querySelector('[data-a2-original]').onclick=()=>{displayOriginal=!displayOriginal;stop();if(displayOriginal)restore(document);else if(enabled)schedule(currentRoot());refreshControls()};bar.append(settingsTools());return bar;}

 const sendPrecise=request;
 function settingsTools(){const panel=document.createElement('div');panel.innerHTML=PublicLocale.markup`<hr><h3>API 设置</h3><p>仅发送待翻译书名、简介、标签及必要语言提示；不发送小说全文、作品笔记或账号信息。在线翻译按服务商计费，API Key 可加密保存在本机。切换服务商不会重译已有缓存。</p><label>API 服务商<select data-a3-provider><option value="deepseek">DeepSeek</option><option value="openai">OpenAI</option><option value="gemini">Google Gemini</option><option value="custom">自定义 OpenAI 兼容接口</option></select></label><label data-a3-base-row hidden>Base URL<input data-a3-base type="url" autocomplete="off" maxlength="500" placeholder="https://example.com/v1"><small>仅输入你信任的 HTTPS API 地址，不含密钥、查询参数。密钥仅用于对应地址。</small></label><label>API Key<input type="password" data-a3-key autocomplete="off" maxlength="512" placeholder="输入你的 API Key"></label><div class="row"><button type="button" data-a3-save-key>保存 API Key 到本机</button><button type="button" data-a3-forget>清除 API Key</button></div><p class="muted tiny" data-a3-key-status role="status"></p><label>模型<select data-a3-model><option value="deepseek-flash">DeepSeek Flash（默认）</option><option value="deepseek-v4-pro">DeepSeek Pro</option></select></label><label data-a3-model-row hidden>模型 ID<input data-a3-model-id autocomplete="off" maxlength="180" placeholder="填写服务商提供的模型 ID"><small>请选择支持文本和 JSON 输出的模型。</small></label><p class="muted tiny" data-a3-provider-note></p><label>本次原文字符预算（非账单上限）<input type="number" data-a3-limit min="1" max="5000000" value="100000"><small>修改后离开输入框会自动保存</small></label><fieldset class="a57-mode"><legend>本次翻译方式</legend><label class="a57-inline"><input type="radio" name="a57-mode" value="budget" checked> 按自定义字符预算翻译</label><label class="a57-inline"><input type="radio" name="a57-mode" data-a3-whole value="whole"> 一次翻译全部待译内容</label><small>开始前显示实际字符数，最多500万，不更改常用预算。</small></fieldset><label>自动重试额外字符预算<input type="number" data-a3-retry min="0" max="1000000"><small>默认原文预算的20%（最多10万）；0 禁止付费重试。每任务最多200次额外请求，修改后自动保存。</small></label><p class="muted tiny">原文字符不是账单上限。失败请求仍可能计费；后台自动重试仅在你确认的额外额度内运行。<a href="https://platform.deepseek.com/" data-a3-official target="_blank" rel="noopener">服务商官方平台</a></p><details><summary>先试译一段文字</summary><textarea data-a3-sample rows="4" maxlength="6000" placeholder="粘贴原文"></textarea><button data-a3-try>确认在线试译（不入缓存）</button><p data-a3-output role="status"></p></details><hr><h3>批量翻译</h3><label>原作语言 <select data-a3-language><option value="">全部作品（按字段判断外语）</option></select></label><label>翻译范围 <select data-a3-scope><option value="all">书名、简介及标签</option><option value="tags">仅标签及配对、角色</option><option value="summary">仅简介</option></select></label><div class="row"><button data-a3-page>翻译上次书库当前页</button><button data-a3-all>批量翻译全部可见作品</button><button data-a3-imported>翻译最近一次导入</button><button data-a3-filter>翻译上次书库筛选结果</button><button data-a3-stop>暂停批量任务</button><button data-a3-resume>继续上次翻译任务</button><button data-a3-supplement>仅补译失败项</button><button data-a3-battery>打开系统电池设置</button><p class="muted tiny" data-a3-pending></p><p class="muted tiny" data-a3-power></p><button data-a3-discard>结束并清除任务记录</button><button data-a3-count>查看缓存数量</button></div><hr><h3>翻译完整性检查</h3><p class="muted tiny">免费检查未隐藏作品中的外语字段，包括仅有中文版；疑似原样返回的专名需手动确认，不自动覆盖。</p><div class="row"><button data-a3-audit>免费检查漏译</button><button data-a3-repair disabled>补译遗漏及已选疑似项</button></div><div data-a3-audit-result></div><hr><h3>术语词典与译文缓存</h3><p class="muted tiny">缓存与书库分开保存，可在备份与恢复中一并导出。标签、角色、配对等从有效缓存自动积累词典；书名和简介仍精确匹配。原始内容不修改。</p><label>原文术语<input data-a3-src maxlength="500" placeholder="Slow Burn"></label><label>中文译名<input data-a3-zh maxlength="1000" placeholder="慢热"></label><div class="row"><button data-a3-save>保存术语</button><button data-a3-remove>删除自定义译名</button><button data-a3-list>查看自定义词典</button></div><div data-a3-terms></div><div class="row"><button data-a3-export>导出翻译备份</button><button data-a3-import>合并翻译备份</button><button data-a3-clear>清理旧 ML Kit / DeepL 译文</button><input data-a3-file type="file" accept=".json,application/json" hidden></div>`;
 const q=x=>panel.querySelector('[data-a3-'+x+']');
 const isWeb=globalThis.FicArchivePlatform?.kind==='web';
 if(isWeb){
   const intro=panel.querySelector('p');intro.textContent=PublicLocale.t('仅发送你确认的待翻译元数据。浏览器不保存密钥，在线请求可能按服务商费率计费。');
   q('save-key').hidden=true;q('retry').closest('label').hidden=true;
   const note=document.createElement('p');note.textContent=PublicLocale.t('网页版密钥仅保存在当前页面内存。请使用短期或用户自管网关凭据；服务商必须允许浏览器跨域。');panel.prepend(note);
 }
 q('model').value=profiles.deepseek?.model||sessionModel;
 q('limit').value=sessionLimit;
 q('retry').value=sessionRetry??defaultRetry(sessionLimit);
 q('retry').disabled=!nativeBatch;
 q('retry').onchange=()=>{const n=Number(q('retry').value);if(q('retry').value!==''&&validRetry(n)){sessionRetry=n;try{localStorage.setItem(retryKey,String(n))}catch{}}};
 q('limit').onchange=()=>{
   const value=Number(q('limit').value);
   if(validLimit(value)){rememberLimit(value);if(sessionRetry===null)q('retry').value=defaultRetry(value);}
 };
 const capacitor=globalThis.Capacitor;
 const keyStore=capacitor?.getPlatform?.()==='android' ? capacitor.Plugins?.FicArchiveDeepSeekKey : null;
 let savedOnDevice=false, scopeVersion=0, visibleProvider=selectedProvider, visibleBase=profiles.custom?.base||'';
 q('provider').value=visibleProvider;
 function currentProfile(){const provider=visibleProvider;return {provider,model:provider==='deepseek'?q('model').value:q('model-id').value.trim(),base:provider==='custom'?P.baseURL(visibleBase):undefined}}
 async function currentScope(){return P.credentialScope(visibleProvider,visibleBase)}
 function busyConfig(){return backupBusy||batching||running||downloading||keyOperation||backgroundActive}
 function showKeyStatus(scope){q('key-status').textContent=sessionKeys.has(scope)?PublicLocale.t('本次已记住该接口的临时 Key。'):savedOnDevice?PublicLocale.t('该接口的 API Key 已加密保存在本机。'):PublicLocale.t('尚未保存该接口的 API Key。')}
 async function refreshKey(){const version=++scopeVersion;savedOnDevice=false;q('key-status').textContent='';try{const scope=await currentScope();if(keyStore){const result=await keyStore.getStatus({scope});if(version!==scopeVersion)return;savedOnDevice=!!result.saved}if(version===scopeVersion)showKeyStatus(scope)}catch{if(version===scopeVersion)q('key-status').textContent=visibleProvider==='custom'?PublicLocale.t('请填写有效的 Base URL 后再管理密钥。'):PublicLocale.t('无法检查本机保存的 API Key。')}}
 function refreshProvider(){const provider=visibleProvider;const deep=provider==='deepseek';q('provider').value=provider;q('base-row').hidden=provider!=='custom';q('base').value=visibleBase;q('model').closest('label').hidden=!deep;q('model-row').hidden=deep;q('model').value=profiles.deepseek?.model||sessionModel;q('model-id').value=profiles[provider]?.model||'';q('key').value='';q('retry').disabled=!(nativeBatch&&deep);q('supplement').hidden=!nativeBatch;q('provider-note').textContent=nativeBatch?(deep?PublicLocale.t('DeepSeek 支持后台翻译及经确认的重试预算。'):PublicLocale.t('此接口支持原生后台翻译，失败即停止，不自动重试。')):PublicLocale.t('浏览器翻译需保持页面打开，且依赖服务商 CORS。');q('official').hidden=provider==='custom';q('official').href=({deepseek:'https://platform.deepseek.com/',openai:'https://platform.openai.com/',gemini:'https://aistudio.google.com/'})[provider]||'#';const power=panel.querySelector('.a67-power');if(power)power.hidden=!(nativeBatch&&deep);void refreshKey()}
 q('provider').onchange=()=>{if(busyConfig()){q('provider').value=visibleProvider;return message(PublicLocale.t('请先完成或暂停当前翻译任务'))};visibleProvider=q('provider').value;selectedProvider=visibleProvider;rememberProfile(visibleProvider,profiles[visibleProvider]?.model||(visibleProvider==='deepseek'?sessionModel:''),profiles[visibleProvider]?.base||'');refreshProvider()};
 q('base').onchange=()=>{if(busyConfig()){q('base').value=visibleBase;return message(PublicLocale.t('请先完成或暂停当前翻译任务'))};q('key').value='';visibleBase=q('base').value.trim();try{visibleBase=P.baseURL(visibleBase);rememberProfile('custom',q('model-id').value.trim(),visibleBase);q('base').value=visibleBase}catch{}void refreshKey()};
 for(const field of ['model','model-id'])q(field).onchange=()=>{if(busyConfig()){q(field).value=profiles[visibleProvider]?.model||'';return};try{const x=currentProfile();P.config(x);rememberProfile(x.provider,x.model,x.base)}catch(e){message(e.message)}};
 async function config(){
   const limit=Number(q('limit').value),profile=currentProfile();P.config(profile);
   if(!validLimit(limit))throw Error(PublicLocale.t('请填写有效的本次字符预算'));rememberLimit(limit);
   const scope=await P.credentialScope(profile.provider,profile.base);const entered=q('key').value.trim();
   if(entered){if(!T.validKey(entered,profile.provider))throw Error(PublicLocale.t('请填写有效 API Key'));sessionKeys.set(scope,entered);q('key').value=''}
   const key=sessionKeys.get(scope)||(await keyStore?.loadKey({scope}))?.key;
   if(!T.validKey(key,profile.provider))throw Error(PublicLocale.t('请填写当前接口有效的 API Key'));rememberProfile(profile.provider,profile.model,profile.base);showKeyStatus(scope);
   const background=usesNative(),retryLimit=background&&profile.provider==='deepseek'?Number(q('retry').value):0;
   if(background&&profile.provider==='deepseek'&&(q('retry').value===''||!validRetry(retryLimit)))throw Error(PublicLocale.t('请填写有效的自动重试预算'));
   return {...profile,key,limit,retryLimit,whole:q('whole').checked,confirmed:true,...(background?readPowerPrefs():{})};
 }
 const guarded=fn=>async()=>{try{if(busyConfig())throw Error(PublicLocale.t('请先停止或等待当前翻译任务'));await fn()}catch(e){message(e.message)}};
 const keyAction=fn=>guarded(async()=>{keyOperation=true;try{await fn()}finally{keyOperation=false}});
 q('save-key').disabled=!keyStore;
 q('save-key').onclick=keyAction(async()=>{
   const provider=visibleProvider,scope=await currentScope(),token=q('key').value.trim()||sessionKeys.get(scope);
   if(!T.validKey(token,provider))throw Error(PublicLocale.t('请填写有效的 API Key'));
   if(provider==='custom'&&!confirm(PublicLocale.format("将 API Key 加密保存到本机，仅用于 {0}？",(P.baseURL(visibleBase)))))return;
   await keyStore.saveKey({scope,key:token});sessionKeys.delete(scope);q('key').value='';savedOnDevice=true;showKeyStatus(scope);
 });
 q('forget').onclick=keyAction(async()=>{const scope=await currentScope();if(keyStore)await keyStore.clearKey({scope});sessionKeys.delete(scope);savedOnDevice=false;q('key').value='';showKeyStatus(scope)});
 for(const [code,name] of Object.entries(T.languages)){
   if(code==='zh')continue;
   const option=document.createElement('option');
   option.value=code;
   option.textContent=PublicLocale.languageName(code);
   q('language').append(option);
 }
 const start=(works,options={})=>keyAction(async()=>{
   const configured=await config();
   void runBatch(works,{...options,...configured});
 })();
 const chooseScope=()=>q('scope').value;
 const chooseLanguage=()=>q('language').value;
 const runIds=ids=>{
   if(!Array.isArray(ids))return message(PublicLocale.t('请先在书库选择筛选结果，再打开翻译中心'));
   const chosen=new Set(ids);
   start(state.works.filter(w=>!w.hidden&&chosen.has(w.id)),{scope:chooseScope(),language:chooseLanguage()});
 };
 let audited=false;
 q('audit').onclick=guarded(async()=>{
   await flushBackground();if(backgroundActive)throw Error(PublicLocale.t('请先暂停后台任务'));
   const works=state.works.filter(w=>!w.hidden), jobs=T.jobs(works,workMeta,'all'), failures=await readFailures(), rows=await A3Store.list(), result=T.audit(jobs,rows,failures,T.dictionary(rows,T.termTexts(state.works,workMeta)));
   const host=q('audit-result');host.replaceChildren();const note=document.createElement('p');const missing=[...result.missing,...result.failed];note.textContent=PublicLocale.format("缺少译文 {0} 条；此前失败 {1} 条；疑似原样返回 {2} 条。未缓存部分 {3} 字符。疑似项可能是正确保留的专名，默认不勾选。",(result.missing.length),(result.failed.length),(result.suspect.length),(missing.reduce((n,j)=>n+j.text.length,0)));host.append(note);
   const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent=PublicLocale.t('查看疑似项（选择确实需要重译的原文）');details.append(summary);for(const j of result.suspect){const label=document.createElement('label');label.className='a57-inline';const box=document.createElement('input');box.type='checkbox';box.dataset.repairText=j.text;label.append(box,document.createTextNode(j.text));details.append(label)}host.append(details);
   const list=document.createElement('details'),caption=document.createElement('summary');caption.textContent=PublicLocale.t('查看缺失及失败文本');list.append(caption);for(const j of missing){const row=document.createElement('p');row.className='a57-source';row.textContent=j.text;list.append(row)}host.append(list);audited=true;q('repair').disabled=!missing.length&&!result.suspect.length;
 });
 q('repair').onclick=()=>{if(!audited)return;const selected=[...q('audit-result').querySelectorAll('[data-repair-text]:checked')].map(x=>x.dataset.repairText);start(state.works.filter(w=>!w.hidden),{repair:true,repairTexts:selected,scope:'all'});};
 q('supplement').hidden=!nativeBatch;
 q('battery').hidden=!nativeBatch;
 q('supplement').onclick=()=>start([],{supplement:true});
 q('battery').onclick=async()=>{
   try{await nativeBatch.openAppSettings()}
   catch(error){message(error.message)}
 };
 if(nativeBatch)void nativeBatch.powerState().then(({restricted,optimized})=>{
   if(restricted)q('power').textContent=PublicLocale.t('Android 当前限制此 App 的后台运行。可在系统设置中检查电池和后台活动权限。');
   else if(optimized)q('power').textContent=PublicLocale.t('系统电池优化已开启。若锁屏后任务被停止，可在系统设置中检查后台活动权限。');
 }).catch(()=>{});
 q('page').onclick=()=>runIds(globalThis.ficA51PageScope);
 q('all').onclick=()=>start(state.works.filter(w=>!w.hidden),{scope:chooseScope(),language:chooseLanguage()});
 q('filter').onclick=()=>runIds(globalThis.ficA51Scope);
 q('stop').onclick=async()=>{
   try{
     if(foregroundRequest)foregroundRequest.abort();
     if(batching){
       cancelBatch=true;
       message(PublicLocale.t('已请求暂停'));
     }
     if(nativeBatch&&backgroundActive){
       const {pausing}=await nativeBatch.pause();
       if(pausing)message(PublicLocale.t('将在当前请求完成并保存后暂停'));
       else if(!batching)message(PublicLocale.t('没有正在运行的批量翻译'));
     }else if(batching){
       message(PublicLocale.t('已请求暂停；已缓存译文保留。'));
     }
   }catch(e){message(e.message)}
 };
 q('resume').onclick=()=>{
   try{
     const previous=readCheckpoint();
     if(!Array.isArray(previous?.ids))return message(PublicLocale.t('没有可继续的翻译任务'));
     if(previous.provider&&previous.provider!==visibleProvider)return message(PublicLocale.t('请先选回上次任务的服务商'));
     const ids=new Set(previous.ids);
     start(state.works.filter(w=>!w.hidden&&ids.has(w.id)),{
       resume:true,
       scope:['all','tags','summary'].includes(previous.scope)?previous.scope:'all',
       language:previous.language||'',repair:previous.repair===true,repairTexts:[]
     });
   }catch(e){message(e.message)}
 };
 q('discard').onclick=guarded(async()=>{
   await flushBackground();
   if(backgroundActive)throw Error(PublicLocale.t('请先暂停当前任务'));
   if(confirm(PublicLocale.t('结束上次翻译任务？已缓存译文保留。'))){
     localStorage.removeItem(checkpointKey);
     message(PublicLocale.t('任务记录已清除'));
   }
 });
 q('imported').onclick=()=>{
   if(queue?.running||scanning)return message(PublicLocale.t('请等当前导入结束后再翻译'));
   const last=(state.jobs||[]).reduce((latest,job)=>
     job.type==='import'&&(!latest||job.updated>=latest.updated)?job:latest,null);
   if(!Array.isArray(last?.savedWorkIds))return message(PublicLocale.t('暂无可识别的新导入批次，请在有新文件入库后再用此功能'));
   if(!last.savedWorkIds.length)return message(PublicLocale.t('最近一批没有新保存的作品或文件版本'));
   runIds(last.savedWorkIds);
 };
 q('count').onclick=guarded(async()=>{const rows=await A3Store.list();message(PublicLocale.format("在线机器译文 {0} 条；旧机器译文 {1} 条（不显示）；自定义术语 {2} 条",(rows.filter(r=>r.kind==='deepseek').length),(rows.filter(r=>(r.kind==='local'||r.kind.startsWith('local:')||r.kind==='deepl-free')).length),(rows.filter(r=>r.kind==='term').length)))});
 q('save').onclick=guarded(async()=>{await A3Store.put('term',q('src').value.trim(),q('zh').value.trim());message(PublicLocale.t('术语已保存，下次显示时使用新译名'))});
 q('remove').onclick=guarded(async()=>{await A3Store.remove('term',q('src').value.trim());message(PublicLocale.t('已删除自定义译名'))});
 q('list').onclick=guarded(async()=>{const root=q('terms');root.replaceChildren();for(const r of (await A3Store.list()).filter(r=>r.kind==='term')){const b=document.createElement('button');b.type='button';b.textContent=r.text+' → '+r.value;b.onclick=()=>{q('src').value=r.text;q('zh').value=r.value};root.append(b)}if(!root.childNodes.length)root.textContent=PublicLocale.t('暂无自定义术语')});
 q('export').onclick=guarded(async()=>{await flushBackground();if(backgroundActive)throw Error(PublicLocale.t('请先暂停当前任务'));const raw=JSON.stringify(await A3Store.exportData());if(new TextEncoder().encode(raw).length>A3Store.MAX_BYTES)throw Error(PublicLocale.t('翻译备份超过96 MiB，请使用分批导出方案（不要清理有效缓存）'));const saved=await FicArchiveAndroid.saveBlob(new Blob([raw],{type:'application/json'}),'FicArchive_Translation_A3_'+new Date().toISOString().slice(0,10)+'.json');message(saved.downloadStarted?PublicLocale.t('已请求浏览器下载，请在下载列表核对。'):PublicLocale.t('翻译备份已保存并通过回读校验'))});
 q('import').onclick=guarded(async()=>q('file').click());q('file').onchange=guarded(async()=>{const f=q('file').files[0];q('file').value='';if(!f)return;if(f.size>A3Store.MAX_BYTES)throw Error(PublicLocale.t('翻译备份超过96 MiB'));const rows=A3Store.validateBackup(await f.text());if(!confirm(PublicLocale.format("合并 {0} 条译文/术语？现有同名记录保留，不覆盖。",(rows.length))))return;const r=await A3Store.merge(rows);message(PublicLocale.format("新增 {0} 条，保留本机 {1} 条",(r.added),(r.skipped)))});
 q('clear').onclick=guarded(async()=>{if(!confirm(PublicLocale.t('仅删除旧 ML Kit 和 DeepL 机器译文？在线机器译文、人工译文、词典及书库保留。')))return;message(PublicLocale.format("已删除旧机器译文 {0} 条",(await A3Store.clearLegacy())))});
 q('try').onclick=keyAction(async()=>{const text=q('sample').value.trim();if(!text)return;const options=await config();if(text.length>options.limit)throw Error(PublicLocale.t('试译超过本次预算'));if(!confirm(PublicLocale.format("向 {0} 发送试译原文？本次可能产生费用。",(providerLabel(options)))))return;running=true;try{const r=await request([{text}],options);q('output').textContent=r.translations[0]+PublicLocale.t('\nToken：输入 ')+r.usage.input+PublicLocale.t(' / 输出 ')+r.usage.output}catch(e){q('output').textContent=e.message}finally{running=false;if(pending)void pump()}});
 // A6.0 precise retranslation. Source is taken only from a current library work.
 const precise=globalThis.ficA60Selected;
 if(precise){const work=state.works.find(w=>w.id===precise.workId),m=work&&workMeta(work);const allowed=m&&T.jobs([work],workMeta,'all').some(j=>j.text===precise.text);
 if(allowed){const card=document.createElement('section');card.className='panel';const h=document.createElement('h3'),source=document.createElement('p'),note=document.createElement('p'),result=document.createElement('textarea'),request=document.createElement('button'),save=document.createElement('button'),back=document.createElement('button');h.textContent=PublicLocale.t('单部小说 · 精准补译');source.className='a57-source';source.textContent=precise.kind+'：'+precise.text;note.textContent=PublicLocale.t('只发送这一条文本。旧译文、人工译文及术语先保留；确认新译文后才写入机器缓存。相同原文的其他作品也可能复用。');result.rows=4;result.maxLength=24000;result.placeholder=PublicLocale.t('在线试译结果');request.textContent=PublicLocale.t('确认在线翻译此字段');save.textContent=PublicLocale.t('保存新机器译文');save.disabled=true;back.textContent=PublicLocale.t('返回作品');let preview=null;
 request.onclick=keyAction(async()=>{await flushBackground();if(backgroundActive)throw Error(PublicLocale.t('先暂停后台翻译'));const opts=await config();if(precise.text.length>opts.limit)throw Error(PublicLocale.t('超过当前字符预算'));if(!confirm(PublicLocale.format("只向 {0} 发送此字段 {1} 个原文字符？可能产生费用。",(providerLabel(opts)),(precise.text.length))))return;running=true;save.disabled=true;try{const r=await sendPrecise([{text:precise.text,source:(await A3Store.get('source',precise.text))||'auto'}],opts);preview=r.translations[0];result.value=preview;save.disabled=!preview?.trim();note.textContent=PublicLocale.t('在线结果已返回，尚未覆盖原译文。人工译文和自定义词典始终优先。')}finally{running=false}});
 save.onclick=guarded(async()=>{if(preview===null||!result.value.trim())throw Error(PublicLocale.t('没有可保存的译文'));if(!confirm(PublicLocale.t('保存这条机器译文？不会修改原文、手工译文或自定义术语。')))return;await A3Store.put('deepseek',precise.text,result.value.trim());save.disabled=true;note.textContent=PublicLocale.t('新机器译文已保存；现有人工译名仍优先。');globalThis.ficA51RefreshTranslations?.()});back.onclick=()=>{globalThis.ficA60Selected=null;navigate('all');showWork(work.id)};card.append(h,source,note,request,result,save,back);panel.prepend(card);}}
 // A5.8 compact layout: move existing wired controls; no replacement of task handlers.
 const scopeSelect=document.createElement('select');scopeSelect.setAttribute('aria-label',PublicLocale.t('作品范围'));for(const [value,label] of [['all','全部可见作品'],['imported','最近一次导入'],['page','上次书库当前页'],['filter','上次书库筛选结果']]){const o=document.createElement('option');o.value=value;o.textContent=PublicLocale.t(label);scopeSelect.append(o)}scopeSelect.value='all';const scopeRow=document.createElement('label');scopeRow.className='a58-inline-field';scopeRow.append(document.createTextNode(PublicLocale.t('作品范围')),scopeSelect);const taskRow=q('all').parentElement;taskRow.before(scopeRow);const startBtn=document.createElement('button');startBtn.type='button';startBtn.className='primary';startBtn.textContent=PublicLocale.t('开始批量翻译');startBtn.onclick=()=>{const target=q(scopeSelect.value);if(target.disabled){message(PublicLocale.t('请先完成当前任务'));return}target.click()};taskRow.before(startBtn);for(const name of ['all','imported','page','filter'])q(name).classList.add('a58-hidden-scope');taskRow.classList.add('a58-task-grid');
 for(const name of ['language','scope'])q(name).closest('label').classList.add('a58-inline-field');
 function group(summary,nodes){const d=document.createElement('details');d.className='a58-section';const h=document.createElement('summary');h.textContent=summary;d.append(h);nodes[0].before(d);for(const n of nodes)d.append(n);return d}
 const maintenance=group(PublicLocale.t('任务维护与后台设置'),[q('battery'),q('power'),q('discard'),q('count')]);maintenance.style.gridColumn='1/-1';q('pending').style.gridColumn='1/-1';
 const powerOptions=document.createElement('div');powerOptions.className='a67-power';powerOptions.hidden=!nativeBatch;powerOptions.innerHTML=PublicLocale.markup('<label>后台批量翻译运行模式<select data-a67-power-mode><option value="saving">省电 · 不持有 CPU 唤醒锁</option><option value="balanced">均衡 · 按请求唤醒（推荐）</option><option value="continuous">连续 · 尽量保持唤醒</option></select></label><label class="a57-inline"><input type="checkbox" data-a67-charging> 仅充电时批量翻译</label><label class="a57-inline"><input type="checkbox" data-a67-wifi> 仅 Wi-Fi 批量翻译</label><small>只作用于下一次启动的后台批量任务；系统限制时等待，已有译文继续保存。无需关闭系统电池优化，但锁屏期间不保证持续运行。单字段手动翻译不受此设置限制。</small>');maintenance.append(powerOptions);
 const modeInput=powerOptions.querySelector('[data-a67-power-mode]'),chargeInput=powerOptions.querySelector('[data-a67-charging]'),wifiInput=powerOptions.querySelector('[data-a67-wifi]');const powerKey='ficarchive.a67.power';try{const p=JSON.parse(localStorage.getItem(powerKey)||'{}');modeInput.value=['saving','balanced','continuous'].includes(p.powerMode)?p.powerMode:'balanced';chargeInput.checked=p.chargingOnly===true;wifiInput.checked=p.wifiOnly===true}catch{modeInput.value='balanced'}
 function readPowerPrefs(){return {powerMode:modeInput.value||'balanced',chargingOnly:chargeInput.checked,wifiOnly:wifiInput.checked}}powerOptions.onchange=()=>{try{localStorage.setItem(powerKey,JSON.stringify(readPowerPrefs()))}catch{}};

 const dict=group(PublicLocale.t('术语词典管理'),[q('src').closest('label'),q('zh').closest('label'),q('save').parentElement,q('terms')]);const auto=document.createElement('div');auto.className='a58-section';const stats=document.createElement('p'), search=document.createElement('input'), list=document.createElement('div'), reload=document.createElement('button');search.type='search';search.placeholder=PublicLocale.t('搜索原文或中文译名');search.setAttribute('aria-label',PublicLocale.t('搜索积累词典'));list.className='a58-dictionary-list';reload.type='button';reload.textContent=PublicLocale.t('查看 / 刷新积累词典（免费）');auto.append(stats,reload,search,list);dict.append(auto);let entries=[];const draw=()=>{const needle=search.value.trim().toLowerCase(),matched=entries.filter(x=>(x.text+' '+x.value).toLowerCase().includes(needle));list.replaceChildren();for(const x of matched.slice(0,100)){const b=document.createElement('button');b.type='button';b.textContent=x.text+' → '+x.value+' · '+PublicLocale.t({builtin:'内置',deepseek:'自动积累',manual:'人工译文',term:'自定义'}[x.kind]||x.kind);b.onclick=()=>{q('src').value=x.text;q('zh').value=x.value};list.append(b)}const note=document.createElement('small');note.textContent=PublicLocale.format("匹配 {0} 条，显示前100条；点击可填入自定义术语。",(matched.length));list.append(note)};search.oninput=draw;reload.onclick=guarded(async()=>{const rows=await A3Store.list(),d=T.dictionary(rows,T.termTexts(state.works,workMeta));entries=d.items;stats.textContent=PublicLocale.format("自动积累 {0} 条 · 内置 {1} 条 · 自定义/人工 {2} 条 · 冲突键 {3} 个（不自动复用）。原始缓存保留，随统一备份恢复后重建。",(entries.filter(x=>x.kind==='deepseek').length),(entries.filter(x=>x.kind==='builtin').length),(entries.filter(x=>x.kind==='term'||x.kind==='manual').length),(d.conflicts.size));draw()});dict.addEventListener('toggle',()=>{if(dict.open&&!entries.length)reload.click()});const backup=group(PublicLocale.t('译文缓存与备份'),[q('export').parentElement]);const legacy=group(PublicLocale.t('旧版翻译数据维护'),[q('clear')]);backup.after(legacy);dict.after(backup);panel.classList.add('a58-tools');
 refreshProvider();return panel}
 function readCheckpoint(){
   return JSON.parse(localStorage.getItem(checkpointKey)||'null');
 }

 function nativeMessage({status,pausing}){
   if(!status)return '';
   const {phase,done,total,reused,input,output,error,skipped=0,failedCount=0,retryCalls=0,retryCharacters=0,retryLimit=0}=status;
   const tally=done+' / '+total+' 条';
   const usage=' · 已收到响应 Token 输入 '+input+' / 输出 '+output;
   const recovery=' · 本次失败 '+failedCount+' · 待补译 '+skipped+' · 额外重试 '+retryCalls+' 次 / '+retryCharacters+' / '+retryLimit+' 字符';
   switch(phase){
     case 'complete':return '批量完成 '+tally+usage+recovery;
     case 'partial':return '本次批量处理结束，成功 '+tally+recovery+' · 可点「仅补译失败项」';
     case 'waiting':return '后台批量等待 '+tally+' · '+error+recovery;
     case 'paused':return '批量已暂停 '+tally+' · 可继续上次任务';
     case 'budget':return '达到本次字符预算，已保存 '+tally+recovery+' · 可调整预算继续';
     case 'capacity':return '翻译缓存已满，已保存 '+tally;
     case 'failed':return '批量需处理 '+tally+' · '+error+'。失败请求可能已计费'+recovery;
     case 'interrupted':return '批量已中断 '+tally+' · '+error;
     default:return (pausing?'正在暂停批量翻译 ':'后台批量翻译 ')+tally+' · 复用 '+reused+usage+recovery+(error?' · '+error:'');
   }
 }

 function pollBackground(){
   if(!nativeBatch)return;
   void flushBackground().catch(error=>{
     if(page==='translationCenter')message(error.message||PublicLocale.t('无法读取后台翻译状态'));
   });
 }

 function flushBackground(){
   if(!nativeBatch)return Promise.resolve();
   if(syncTask)return syncTask;
   syncTask=(async()=>{
     clearTimeout(syncTimer);
     const state=await nativeBatch.status();
     backgroundActive=state.active;
     let added=0;
     for(;;){
       const {lastId,rows}=await nativeBatch.results();
       if(!lastId)break;
       let result;
       try{
         result=await A3Store.merge(rows,{durability:'strict'});
       }catch(error){
         if(backgroundActive)await nativeBatch.pause().catch(()=>{});
         throw Error(PublicLocale.format("后台译文仍保存在本机，暂未合并到书库：{0}",(error.message)));
       }
       await nativeBatch.acknowledge({lastId});
       added+=result.added;
     }
     if(!backgroundActive&&['complete','partial'].includes(state.status?.phase)&&readCheckpoint()?.runId===state.status.id){
       localStorage.removeItem(checkpointKey);
     }
     const text=nativeMessage(state);
     const pendingNotice=document.querySelector('[data-a3-pending]');
     if(pendingNotice&&Number.isInteger(state.pending))pendingNotice.textContent=PublicLocale.format("本机待补译清单 {0} 条",(state.pending));
     if(page==='translationCenter'&&text)message(text);
     if(added&&page!=='translationCenter')schedule(currentRoot());
     if(backgroundActive&&!document.hidden)syncTimer=setTimeout(pollBackground,state.status?.phase==='waiting'?10000:3000);
   })().finally(()=>{syncTask=null});
   return syncTask;
 }

 async function launchNative(id,groups,cache,config){
   let chars=0, count=0, stopReason='complete';
   const remainingCapacity=A3Store.MAX_ROWS-cache.length;
   const source=new Map(cache.filter(row=>row.kind==='source').map(row=>[row.text,row.value]));
   const planned=[];
   for(const group of groups){
     const next=group.reduce((size,job)=>size+job.text.length,0);
     if(chars+next>config.limit){
       stopReason='budget';
       break;
     }
     if(count+group.length>remainingCapacity){
       stopReason='capacity';
       break;
     }
     chars+=next;
     count+=group.length;
     planned.push(group.map(job=>({text:job.text,source:source.get(job.text)||job.source||'auto'})));
   }
   if(!planned.length){
     message(stopReason==='capacity'?PublicLocale.t('翻译缓存达到安全上限，请先备份，不要删除有效译文'):PublicLocale.t('下一组超过本次字符预算，可提高预算后继续'));
     return;
   }
   const notificationKey='ficarchive.a55.notificationsRequested';
   if(!localStorage.getItem(notificationKey)){
     await nativeBatch.allowNotifications();
     localStorage.setItem(notificationKey,'1');
   }
   if(cancelBatch)return message(PublicLocale.t('批量已暂停，可继续上次任务'));
   message(PublicLocale.t('正在准备后台任务，请稍候'));
   await nativeBatch.prepare({...config,id,stopReason,systemPrompt:T.systemPrompt});
   try{
     for(let offset=0;offset<planned.length&&!cancelBatch;offset+=8){
       await nativeBatch.append({id,groups:planned.slice(offset,offset+8)});
     }
     if(cancelBatch)return message(PublicLocale.t('批量已暂停，可继续上次任务'));
     await nativeBatch.launch({id});
     if(syncTask)await syncTask.catch(()=>{});
     backgroundActive=true;
     message(PublicLocale.t('后台翻译已启动；锁屏期间是否继续由系统决定，可返回继续任务'));
     pollBackground();
   }finally{
     await nativeBatch.abortDraft({id}).catch(()=>{});
   }
 }

 async function readFailures(){
   const failures=new Map();
   if(!nativeBatch)return failures;
   let afterId=0;
   for(;;){
     const {lastId,items}=await nativeBatch.failures({afterId});
     if(!lastId)return failures;
     if(lastId<=afterId)throw Error(PublicLocale.t('待补译清单读取位置无效'));
     for(const item of items)failures.set(item.text,item);
     afterId=lastId;
   }
 }

 async function runBatch(works,options={}){
   if(backupBusy||batching||running||downloading||backgroundActive)return message(PublicLocale.t('请先等待当前翻译任务结束'));
   if(options.language)works=works.filter(w=>T.normalize(workMeta(w).language)===options.language);
   let jobs=[];
   stop();
   batching=true;
   cancelBatch=false;
   let done=0,spent=0,input=0,output=0;
   try{
     await flushBackground();
     if(backgroundActive)return message(PublicLocale.t('已有批量翻译正在后台运行'));
     const background=usesNative(options);
     if(options.supplement&&!background)throw Error(PublicLocale.t('请在 Android 后台任务中补译失败项，或重新检查全部作品'));
     const failures=background?await readFailures():new Map();
     jobs=options.supplement?[...failures.values()]:T.jobs(works,workMeta,options.scope||'all');
     if(!jobs.length)return message(options.supplement?PublicLocale.t('待补译清单为空'):PublicLocale.t('没有符合条件的外语元数据'));
     let cache=await A3Store.list();
     const terms=T.termTexts(state.works,workMeta);
     const selected=new Set(options.repair?options.repairTexts||[]:[]);
     const replaceable=new Set(T.audit(jobs,cache,failures).suspect.filter(j=>selected.has(j.text)).map(j=>j.text));
     const effective=cache.filter(r=>!(r.kind==='deepseek'&&replaceable.has(r.text)));const uncached=await T.missing(jobs,effective,T.dictionary(effective,terms));
     const missing=options.supplement||options.repair?uncached:uncached.filter(job=>!failures.has(job.text));
     const deferred=uncached.length-missing.length;
     const reused=jobs.length-uncached.length;
     done=reused;
     if(!missing.length){
       message(deferred?PublicLocale.t('已完成 ')+reused+PublicLocale.t(' 条，另有 ')+deferred+PublicLocale.t(' 条待补译。可点「仅补译失败项」'):PublicLocale.t('全部 ')+jobs.length+PublicLocale.t(' 条已有译文或词典，无需联网'));
       if(options.resume)localStorage.removeItem(checkpointKey);
       return;
     }
     const termPlan=T.planTerms(missing,T.dictionary(effective,terms));
     const chars=termPlan.send.reduce((n,j)=>n+j.text.length,0);
     if(options.whole){
       if(!validLimit(chars))throw Error(PublicLocale.t('全部待译字符超过500万，请分次选择范围'));
       options={...options,limit:chars};
       if(sessionRetry===null&&background&&options.provider==='deepseek')options.retryLimit=defaultRetry(chars);
     }
     const selection=options.supplement?PublicLocale.t('仅补译失败清单。'):
       options.repair?PublicLocale.format('补译漏译，包含你选择的 {0} 条疑似原样译文。',replaceable.size):'';
     const consent=PublicLocale.format('涉及 {0} 部作品，共 {1} 条去重文本。复用 {2} 条，待译 {3} 条。合并 {4} 条术语变体，节省 {5} 字符。计划向 {6} 发送 {7} 条待译元数据（{8} 个原文字符），可能计费。本次原文字符上限为 {9}。',
       works.length,jobs.length,reused,missing.length,termPlan.saved,termPlan.characters,providerLabel(options),termPlan.send.length,chars,options.limit);
     const retry=background&&options.provider==='deepseek'
       ?PublicLocale.format('授权最多 {0} 个原文字符、200 次额外请求用于自动重试。0 表示关闭重试。失败请求也可能计费。',options.retryLimit):'';
     const kept=deferred?PublicLocale.format('另有 {0} 条需另行补译。',deferred):'';
     if(!confirm([selection,consent,retry,kept,PublicLocale.t('继续？')].filter(Boolean).join('\n')))return;
     if(!options.supplement&&!options.resume&&localStorage.getItem(checkpointKey)&&!confirm(PublicLocale.t('替换上次任务范围？已有译文保留。')))return;
     const id=crypto.randomUUID();
     if(!options.supplement)localStorage.setItem(checkpointKey,JSON.stringify({
       ids:works.map(w=>w.id),scope:options.scope||'all',language:options.language||'',runId:id,provider:options.provider||'deepseek',model:options.model,...(options.provider==='custom'?{base:options.base}:{}),repair:options.repair===true,repairTexts:[...replaceable]
     }));
     // Only explicitly selected machine values identical to their source can be removed; manual/term and meaningful translations stay intact.
     if(replaceable.size){for(const t of replaceable){const current=await A3Store.get('deepseek',t);if(typeof current==='string'&&current.trim()===t.trim()&&await A3Store.get('manual',t)===null&&await A3Store.get('term',t)===null)await A3Store.remove('deepseek',t);}cache=await A3Store.list();}
     const groups=T.chunks(T.planTerms(await T.missing(missing,cache,T.dictionary(cache,terms)),T.dictionary(cache,terms)).send);
     if(!groups.length)return message(PublicLocale.t('这些文本已有译文，无需联网'));
     if(background){
       await launchNative(id,groups,cache,{
         provider:options.provider,base:options.base,key:options.key,model:options.model,limit:options.limit,retryLimit:options.retryLimit,total:jobs.length-termPlan.saved,reused,deferred,
         powerMode:options.powerMode,chargingOnly:options.chargingOnly,wifiOnly:options.wifiOnly
       });
       return;
     }
     for(const group of groups){
       if(cancelBatch)break;
       const count=group.reduce((n,j)=>n+j.text.length,0);
       if(spent+count>options.limit){
         message(PublicLocale.format("达到本次字符预算，已保存 {0} / {1}，可调整预算继续",(done),(jobs.length)));
         return;
       }
       spent+=count;
       const result=await request(group,options);
       input+=result.usage.input;
       output+=result.usage.output;
       for(let i=0;i<group.length;i++){
         await A3Store.put('deepseek',group[i].text,result.translations[i]);
         done++;
       }
       message(PublicLocale.format("批量翻译 {0} / {1} · 复用 {2} · Token 输入 {3} / 输出 {4}",(done),(jobs.length),(reused),(input),(output)));
     }
     if(!cancelBatch&&done===jobs.length-termPlan.saved)localStorage.removeItem(checkpointKey);
     message((cancelBatch?PublicLocale.t('批量已暂停 '):PublicLocale.t('批量完成 '))+done+' / '+(jobs.length-termPlan.saved)+PublicLocale.t(' · Token 输入 ')+input+PublicLocale.t(' / 输出 ')+output);
   }catch(error){
     message(PublicLocale.format("批量已停止 {0} / {1}：{2}。已缓存结果保留，可继续上次任务",(done),(jobs.length),(error.message)));
   }finally{
     batching=false;
     if(page!=='translationCenter')schedule(currentRoot());
   }
 }

 document.addEventListener('visibilitychange',()=>{
   if(document.hidden)clearTimeout(syncTimer);
   else pollBackground();
 });
 globalThis.ficA55FlushTranslationResults=flushBackground;
 globalThis.ficA55RefreshBackground=pollBackground;

 function attach(root,settings=false){if(settings){if(!root.querySelector('[data-a2-toggle]'))root.prepend(makeBar(true));}else if(!root.querySelector('.a51-compact-translation')){const bar=document.createElement('div');bar.className='a51-compact-translation';bar.innerHTML='<button data-a2-original type="button"></button><span data-a2-status role="status" hidden></span>';bar.querySelector('[data-a2-original]').onclick=()=>{if(!enabled){setEnabled(true);return}if(root===$('dialog')){dialogOriginal=!isOriginal(root);stop();if(dialogOriginal)restore(root);else schedule(root)}else{displayOriginal=!displayOriginal;stop();if(displayOriginal)restore(root);else schedule(root)}refreshControls()};const random=root.querySelector('#random');if(random&&root!==$('dialog'))random.before(bar);else root.prepend(bar);}refreshControls();message(lastStatus||PublicLocale.t('已缓存译文可离线显示；未缓存内容请到翻译中心处理'))}
 function applyCached(root,dict){
  if(!enabled||isOriginal(root)||!root||!dict)return;
  const nodes=[...root.querySelectorAll(fields)].filter(el=>!el.matches('[data-facet="customTags"],[data-a66-cp]')&&!el.closest('[translate="no"]'));
  for(const el of nodes){const text=originals.get(el)??el.textContent,lang=el.getAttribute('lang')||el.closest('[data-a2-lang]')?.dataset.a2Lang||'';if(!T.eligible(lang,text))continue;
   const out=dict.lookup(text,!el.hasAttribute('data-a2-field')&&el.matches('button[data-facet][lang]')&&['warnings','characters','tags','pair','fandom','category'].includes(el.dataset.facet));
   if(out!==null){originals.set(el,text);if(el.textContent!==out)el.textContent=out;el.title=PublicLocale.format("原文：{0}",(text));el.dataset.a2Translated='1'}else if(originals.has(el)){el.textContent=text;el.removeAttribute('title');el.removeAttribute('data-a2-translated')}
  }
  globalThis.ficA66RefreshCP?.(root);return nodes.length;
 }
 globalThis.ficA66TranslationVisible=root=>enabled&&!isOriginal(root||$('view'));
 function schedule(root){stop();globalThis.ficA66RefreshCP?.(root);if(!enabled||isOriginal(root)||!root)return;
  // Apply hydrated cache synchronously before the event loop can paint freshly rebuilt cards.
  // Only the initial cache load is asynchronous; never send a translation request here.
  try{applyCached(root,globalThis.ficA66Dictionary?.())}catch(e){console.warn('cached display',e.message)}
  if(backupBusy||downloading||batching||!root.querySelector(fields))return;pending={root,token:epoch};void pump()}
 async function pump(){if(running)return;running=true;try{while(pending){const {root,token}=pending;pending=null;const valid=()=>token===epoch&&root.isConnected&&enabled&&!isOriginal(root);
  try{if(!valid())continue;const dict=globalThis.ficA63TagDictionary?await globalThis.ficA63TagDictionary():T.dictionary(await A3Store.list(),T.termTexts(state.works,workMeta));if(!valid())continue;const count=applyCached(root,dict);if(valid())message(PublicLocale.format("缓存显示完成 {0} · 未缓存内容保留原文",(count)));}catch(e){if(valid())message(PublicLocale.format("翻译已停止：{0}；未完成内容保留原文，可重试",(e.message)))}
 }}finally{running=false;if(pending)void pump()}}
 const baseLibrary=renderLibrary;renderLibrary=function(){const r=baseLibrary();const root=$('view');attach(root);schedule(root);return r};
 globalThis.ficA51TranslationCenter=function(){stop();$('view').replaceChildren();attach($('view'),true);message(lastStatus||PublicLocale.t('在线翻译 · 译文离线缓存'));pollBackground()};globalThis.ficA51TranslationBusy=()=>running||batching||downloading||backgroundActive;globalThis.ficA51RefreshTranslations=()=>schedule(currentRoot());
 const baseRender=renderNow;renderNow=function(){if(!['all','hidden','results','recent','missing','favorites','added','removed'].includes(page))stop();return baseRender()};
 const baseShow=showWork;showWork=function(id){baseShow(id);const d=$('dialog');if(d.querySelector('[data-a2-field]')){attach(d);schedule(d);const btn=document.createElement('button');btn.type='button';btn.textContent=PublicLocale.t('修正此作品译文');btn.onclick=()=>{if(globalThis.ficA51TranslationBusy())return notify(PublicLocale.t('请先等待翻译完成'),true);globalThis.ficA51EditTranslation(id)};d.querySelector('.a51-compact-translation').append(btn)}};
 $('dialog').addEventListener('close',()=>{dialogOriginal=null;refreshControls();schedule($('view'))});
 // Editing dialogs reuse the same element: cancel in-flight details whenever their content is replaced.
 const baseDialog=dialog;dialog=function(content){stop();dialogOriginal=null;return baseDialog(content)};
})();

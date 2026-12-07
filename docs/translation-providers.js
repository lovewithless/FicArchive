/* Provider-specific transport, no automatic fallback or retries. Shared by Android and browser. */
const TranslationProviders=(()=>{
 const names=Object.freeze({deepseek:'DeepSeek',openai:'OpenAI',gemini:'Google Gemini',custom:'自定义 OpenAI 兼容接口'});
 const models=['deepseek-flash','deepseek-v4-pro'];
 const name=p=>PublicLocale.t(names[p]||'');
 const has=p=>Object.prototype.hasOwnProperty.call(names,p);
 const validKey=(k,p='deepseek')=>typeof k==='string'&&(p==='deepseek'?/^[A-Za-z0-9_-]{8,256}$/:/^[A-Za-z0-9._~+\/=\-]{8,512}$/).test(k);
 function baseURL(raw){
  if(typeof raw!=='string'||raw.length>500||/[\s\\%]/.test(raw))throw Error(PublicLocale.t('请填写不含凭据、参数或片段的 HTTPS Base URL'));
  let u;try{u=new URL(raw)}catch{throw Error(PublicLocale.t('Base URL 无效'))}
  if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||!u.hostname)throw Error(PublicLocale.t('Base URL 仅支持无凭据、无查询参数的 HTTPS 地址'));
  return u.href.replace(/\/+$/,'').replace(/\/chat\/completions$/,'');
 }
 function config({provider='deepseek',model,base}={}){
  if(!has(provider))throw Error(PublicLocale.t('不支持的 API 服务商'));
  if(typeof model!=='string'||model.length>180||! /^[A-Za-z0-9._:/-]+$/.test(model)||model.includes('..'))throw Error(PublicLocale.t('请填写有效的模型 ID'));
  if(provider==='deepseek'&&!models.includes(model))throw Error(PublicLocale.t('请选择 DeepSeek 模型'));
  if(provider==='gemini'&&!/^[A-Za-z0-9._-]+$/.test(model))throw Error(PublicLocale.t('Gemini 模型 ID 不含 models/ 前缀'));
  const url=provider==='deepseek'?'https://api.deepseek.com/chat/completions':provider==='openai'?'https://api.openai.com/v1/chat/completions':provider==='gemini'?'https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent':baseURL(base)+'/chat/completions';
  return {provider,model,url};
 }
 async function credentialScope(provider,base){
  if(!has(provider))throw Error(PublicLocale.t('服务商无效'));
  if(provider!=='custom')return provider;
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(baseURL(base)));
  return 'custom-'+Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
 }
 function requestSpec(options,items,system){
  const {provider,model,url}=config(options),key=options.key;
  if(!validKey(key,provider))throw Error(PublicLocale.t('请填写有效 API Key'));
  const headers={'Content-Type':'application/json'}, user=JSON.stringify({items});
  let data;
  if(provider==='gemini'){
   headers['x-goog-api-key']=key;
   data={systemInstruction:{parts:[{text:system}]},contents:[{role:'user',parts:[{text:user}]}],generationConfig:{responseMimeType:'application/json',maxOutputTokens:8192}};
  }else{
   headers.Authorization='Bearer '+key;
   data={model,messages:[{role:'system',content:system},{role:'user',content:user}],stream:false};
   if(provider==='deepseek')Object.assign(data,{thinking:{type:'disabled'},response_format:{type:'json_object'},max_tokens:8192});
   if(provider==='openai')Object.assign(data,{response_format:{type:'json_object'},max_completion_tokens:8192});
   if(provider==='custom')data.max_tokens=8192; // broad compatibility; prompt requires strict JSON, validate output ourselves
  }
  return {url,method:'POST',headers,data,connectTimeout:20000,readTimeout:120000,disableRedirects:true,responseType:'json'};
 }
 const num=v=>Number.isSafeInteger(v)&&v>=0?v:0;
 function parse(provider,r,count){
  const label=name(provider);
  if(r?.status!==200){
   const status=Number(r?.status);
   const reason=({401:'API Key 认证失败',402:'余额或额度不足',403:'账号或模型无权限',408:'请求超时',
    429:'达到请求或额度限制',400:'不支持的模型或请求参数',404:'接口路径或模型不存在'})[status]||
    (status>=300&&status<400?'已拒绝重定向':'服务商请求失败');
   throw Error(label+' HTTP '+status+' · '+PublicLocale.t(reason)+PublicLocale.t('。未自动重试（可能已计费）'));
  }
  let d,content,v,usage;
  try{
   d=typeof r.data==='string'?JSON.parse(r.data):r.data;
   if(provider==='gemini'){
    const c=d.candidates?.[0];if(c?.finishReason!=='STOP'||!Array.isArray(c.content?.parts))throw Error();
    content=c.content.parts.filter(x=>x.thought!==true&&typeof x.text==='string').map(x=>x.text).join('');
    usage={input:num(d.usageMetadata?.promptTokenCount),output:num(d.usageMetadata?.candidatesTokenCount)+num(d.usageMetadata?.thoughtsTokenCount),cached:num(d.usageMetadata?.cachedContentTokenCount)};
   }else{
    const c=d.choices?.[0];if(c?.finish_reason!=='stop'||typeof c.message?.content!=='string')throw Error();content=c.message.content;
    usage={input:num(d.usage?.prompt_tokens),output:num(d.usage?.completion_tokens),cached:num(d.usage?.prompt_cache_hit_tokens??d.usage?.prompt_tokens_details?.cached_tokens)};
   }
   v=JSON.parse(content).items;
  }catch{throw Error(label+PublicLocale.t(' 返回不完整或格式不正确，未保存本组译文（可能已计费）'))}
  if(!Array.isArray(v)||v.length!==count)throw Error(label+PublicLocale.t(' 返回条目数量不一致'));
  const map=new Map();for(const x of v){if(!Number.isInteger(x?.id)||x.id<0||x.id>=count||map.has(x.id)||typeof x.text!=='string'||!x.text.trim()||x.text.length>24000)throw Error(label+PublicLocale.t(' 返回条目无效，未保存本组译文'));map.set(x.id,x.text)}
  return {translations:Array.from({length:count},(_,i)=>map.get(i)),usage};
 }
 return {names,name,has,models,validKey,baseURL,config,credentialScope,requestSpec,parse};
})();

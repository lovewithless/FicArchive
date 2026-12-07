/* No network, no data translation, no mutation of filter or metadata identifiers. */
globalThis.PublicLocale=(()=>{
 const key='ficarchive.public.ui-language';
 const languages=['auto','zh-CN','zh-TW','en','ja'];
 function resolve(raw){const s=String(raw||'').toLowerCase().replaceAll('_','-');if(/^zh-(hant|tw|hk|mo)(-|$)/.test(s))return 'zh-TW';if(/^zh(-|$)/.test(s))return 'zh-CN';if(/^ja(-|$)/.test(s))return 'ja';return 'en'}
 function preference(){try{const v=localStorage.getItem(key);return languages.includes(v)?v:'auto'}catch{return 'auto'}}
 let nativeLanguage='';
 function current(){const pref=preference();return pref==='auto'?resolve(nativeLanguage||navigator.language):pref}
 function sync(){document.documentElement.lang=current()}
 const normalized=new Map();
 function canonical(key){const indices=[];const pattern=key.replace(/\{(\d+)\}/g,(_,n)=>{if(!indices.includes(n))indices.push(n);return '{'+indices.indexOf(n)+'}'});return {pattern,indices}}
 for(const catalog of [globalThis.PublicLocaleMessages,globalThis.PublicLocaleExtra])for(const [key,values] of Object.entries(catalog||{})){
  const {pattern,indices}=canonical(key);if(!indices.length)continue;normalized.set(pattern,values.map(v=>v.replace(/\{(\d+)\}/g,(whole,n)=>indices.includes(n)?'{'+indices.indexOf(n)+'}':whole)));
 }
 function t(text){if(typeof text!=='string')return text;const trim=text.trim();if(trim&&trim!==text)return text.replace(trim,()=>t(trim));const lang=current();if(lang==='zh-CN')return text;const i=lang==='en'?0:lang==='zh-TW'?1:2,extra=globalThis.PublicLocaleExtra,v=extra&&Object.hasOwn(extra,text)?extra[text]:(Object.hasOwn(globalThis.PublicLocaleMessages,text)?globalThis.PublicLocaleMessages[text]:null);
  const {pattern,indices}=canonical(text);let translated=v?.[i];if(!translated&&indices.length){translated=normalized.get(pattern)?.[i]?.replace(/\{(\d+)\}/g,(m,n)=>indices[Number(n)]===undefined?m:'{'+indices[Number(n)]+'}');}
  if(!translated)return text;const placeholders=s=>[...s.matchAll(/\{(\d+)\}/g)].map(m=>m[1]).sort().join(',');return placeholders(translated)===placeholders(text)?translated:text;
 }
 // History keeps the original file name and diagnostic. Translate the displayed reason only.
 function importError(line){
  const split=line.lastIndexOf(': ');
  const reason=split<0?line:line.slice(split+2);
  const match=/^当前版本尚不支持 ([A-Z0-9]+) 本地解析；未入库，原文件不变$/.exec(reason);
  const display=match?format('当前版本尚不支持 {0} 本地解析；未入库，原文件不变',match[1]):t(reason);
  return split<0?display:line.slice(0,split+2)+display;
 }
 function languageName(code){if(!code||code==='unknown')return t('未知语言');const tag=String(code).toLowerCase().replaceAll('_','-');if(/^zh-(hant|tw|hk|mo)(-|$)/.test(tag))return t('繁体中文');if(/^zh-(hans|cn|sg)(-|$)/.test(tag))return t('简体中文');if(current()==='zh-CN')return lname(code);try{return new Intl.DisplayNames([current()],{type:'language'}).of(code)||code}catch{return code}}
 function lengthUnit(unit,n){if(unit==='词')return current()==='en'?(n===1?'word':'words'):t('词');if(unit==='字'||unit==='汉字')return current()==='en'?(n===1?'character':'characters'):t(unit);return t(unit)}
 function chapters(m){if(m.chapters==null)return t('章节未知');if(m.chapterMismatch||Number.isFinite(m.total)&&m.chapters>m.total)return format('实收 {0} 章（待核对）',m.chapters);return format('{0}/{1} 章',m.chapters,m.total??'?')}
 function works(n){return current()==='en'?`${n} ${n===1?'work':'works'}`:format('{0} 部作品',n)}
 function versions(n){return current()==='en'?`${n} ${n===1?'version':'versions'}`:format('{0} 个版本',n)}
 // Templates are translated before interpolation. Values never enter the lookup table.
 const slots=/\uE100(\d+)\uE101/g;
 const slot=(i)=>'\uE100'+i+'\uE101';
 const template=(parts)=>parts.map((part,i)=>part+(i<parts.length-1?slot(i):'')).join('');
 const keyFor=text=>text.replace(slots,(_,i)=>'{'+i+'}');
 const fill=(text,values)=>text.replace(/\{(\d+)\}/g,(token,i)=>Number(i)<values.length?String(values[i]):token);
 const escape=value=>value.replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
 function format(key,...values){const body=key.trim();return body?key.replace(body,()=>fill(t(body),values)):key}
 function phrase(parts,...values){return format(keyFor(template(parts)),...values)}
 function markup(parts,...values){
  const source=typeof parts==='string'?parts:template(parts);
  const localize=value=>value.replace(/^\s*([\s\S]*?)\s*$/,(_all,body)=>{
   const key=keyFor(body),translated=t(key);
   const present=translated===key?body:escape(translated).replace(/\{(\d+)\}/g,(_match,i)=>slot(i));
   return value.slice(0,value.indexOf(body))+present+value.slice(value.indexOf(body)+body.length);
  });
  const translated=source.replace(/<!--[\s\S]*?-->|<(?:[^>"']|"[^"]*"|'[^']*')+>|[^<]+|</g,fragment=>{
   if(fragment.startsWith('<!--'))return fragment;
   if(!fragment.startsWith('<'))return localize(fragment);
   return fragment.replace(/(\s(?:title|aria-label|placeholder|alt)\s*=\s*)(["'])([\s\S]*?)\2/gi,
     (_all,name,quote,value)=>name+quote+localize(value)+quote);
  });
  return translated.replace(slots,(token,i)=>Number(i)<values.length?String(values[i]):token);
 }
 function set(v){if(!languages.includes(v))throw Error('Invalid UI language');localStorage.setItem(key,v);sync()}
 function setNative(v){nativeLanguage=String(v||'');sync()}
 return {resolve,preference,current,t,format,phrase,markup,set,setNative,sync,importError,languageName,lengthUnit,chapters,works,versions,languages:Object.freeze(languages)};
})();
PublicLocale.sync();

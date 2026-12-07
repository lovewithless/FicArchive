/* A6.2 pure display policy: no writes to work records. */
const A62Core=(()=>{
 const colors=['sage','gold','rose','blue','lilac','peach','gray'];
 const hex=x=>typeof x==='string'&&/^#[0-9a-f]{6}$/i.test(x)?x.toLowerCase():null;
 const preset={sage:'#dce7d7',gold:'#f2e4bd',rose:'#efcece',blue:'#dce5f0',lilac:'#e4d9ed',peach:'#eedbc9',gray:'#e3e1dc'};
 const validColor=x=>colors.includes(x)?x:hex(x);
 const colorHex=x=>Object.hasOwn(preset,x)?preset[x]:hex(x)||preset.sage;
 const defaults={light:{bg:'#f6f3ed',paper:'#fffdf8',accent:'#657b70',warm:'#976b53'},dark:{bg:'#202421',paper:'#292e2a',accent:'#a3c4af',warm:'#dbab8f'}};
 const tagCategories={fandoms:'原作分类',warnings:'警告',characters:'角色',tags:'普通 Tags',customTags:'自定义 Tag',relationships:'配对',category:'配对分类'};
 const themeKeys=['bg','paper','accent','warm'];
 const textKeys=['text','tag','summary','muted'];
 const textDefaults={light:{text:'#302e2a',tag:'#302e2a',summary:'#302e2a',muted:'#77776f'},dark:{text:'#e8e8df',tag:'#e8e8df',summary:'#e8e8df',muted:'#a5a9a0'}};
 function theme(raw){const out={};for(const mode of ['light','dark']){const palette={};for(const k of [...themeKeys,...textKeys]){const v=hex(raw?.[mode]?.[k]);if(v&&(textKeys.includes(k)||v!==defaults[mode][k]))palette[k]=v}if(Object.keys(palette).length)out[mode]=palette}return out}
 function palette(p,mode){return {...defaults[mode],...theme(p?.themeColors)[mode]}}
 const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
 function luminance(h){return rgb(h).map(v=>{const x=v/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0)}
 function contrast(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
 const ink=h=>contrast('#000000',h)>=contrast('#ffffff',h)?'#000000':'#ffffff';
 function mix(a,b,t){const x=rgb(a),y=rgb(b);return '#'+x.map((v,i)=>Math.round(v+(y[i]-v)*t).toString(16).padStart(2,'0')).join('')}
 function legible(c,bg,min=4.5){if(contrast(c,bg)>=min)return c;const target=ink(bg);for(let i=1;i<=20;i++){const n=mix(c,target,i/20);if(contrast(n,bg)>=min)return n}return target}
 function themeVars(p,mode){
  if(!theme(p?.themeColors)[mode])return {};
  const t=palette(p,mode),text=legible(t.text||ink(t.paper),t.paper),pageText=legible(t.text||ink(t.bg),t.bg),soft=mix(t.paper,t.accent,.13);
  const muted=bg=>legible(t.muted||mix(bg,ink(bg),.6),bg);
  return {'--bg':t.bg,'--paper':t.paper,'--accent':legible(t.accent,t.paper),
   '--warm':legible(t.warm,t.paper),'--ink':text,'--muted':muted(t.paper),
   '--soft':soft,'--line':mix(t.paper,text,.15),'--a63-page-ink':pageText,
   '--a63-page-muted':muted(t.bg),'--a63-page-accent':legible(t.accent,t.bg),
   '--a63-tag-ink':legible(t.tag||pageText,t.bg),'--a64-tag-ink':legible(t.tag||text,t.paper),'--a64-summary-ink':legible(t.summary||text,t.paper),'--a63-soft-ink':ink(soft),'--a63-soft-muted':muted(soft),
   '--a63-soft-accent':legible(t.accent,soft),'--a63-button-accent':t.accent,'--a63-button-ink':ink(t.accent)};
 }
 function readingCounts(works){const out={想读:0,在读:0,已读:0,未读:0,弃文:0};for(const w of works||[])if(!w.hidden&&Object.hasOwn(out,w.status||'未读'))out[w.status||'未读']++;return out}
 function tagIndex(works,meta,lookup){const tags=new Map();for(const w of works)for(const m of [meta(w),...(w.versions||[])])for(const k of ['tags','warnings','characters','relationships','category','fandoms'])for(const t of Array.isArray(m?.[k])?m[k]:[]){if(typeof t!=='string'||!key(t)||tags.has(key(t)))continue;const translated=lookup(t);tags.set(key(t),{tag:t,zh:typeof translated==='string'&&key(translated)!==key(t)?translated:''})}return [...tags.values()]}
 function suggest(index,q,limit=30){const v=key(q);if(!v)return [];const out=[];for(const r of index){const a=key(r.tag),b=key(r.zh);const score=a===v||b===v?0:a.startsWith(v)||b.startsWith(v)?1:a.includes(v)||b.includes(v)?2:3;if(score<3)out.push({r,score})}return out.sort((a,b)=>a.score-b.score||a.r.tag.localeCompare(b.r.tag)).slice(0,limit).map(x=>x.r)}
 const key=x=>String(x??'').trim().normalize('NFKC').toLowerCase();
 const size=(x,lo,hi)=>Number.isInteger(x)&&x>=lo&&x<=hi?x:null;
 function badgeColors(raw){const out={};for(const mode of ['light','dark']){const colors={};for(const [k,v] of Object.entries(raw?.[mode]||{}))if(/^(rating|category|warning|complete):[a-z]+$/.test(k)&&hex(v))colors[k]=hex(v);if(Object.keys(colors).length)out[mode]=colors}return out}
 function prefs(raw){
  raw=raw&&typeof raw==='object'?raw:{};
  const seen=new Set(),rules=[];
  for(const r of Array.isArray(raw.rules)?raw.rules:[]){
   const id=typeof r?.tag==='string'?key(r.tag):'',value=validColor(r?.color);
   if(!id||!value||seen.has(id))continue;
   seen.add(id);
   rules.push({tag:r.tag.trim(),color:value,...(r.originalOnly===true?{originalOnly:true}:{}),...(r.style==='outline'?{style:'outline'}:{})});
  }
  const t=theme(raw.themeColors);
  const brand=typeof raw.brandTitle==='string'?Array.from(raw.brandTitle.replace(/[\u0000-\u001f\u007f]/g,'').trim()).slice(0,60).join(''):'';
  const density=['compact','standard','loose'].includes(raw.density)?raw.density:'compact';
  const tagLines=size(raw.tagLines,1,12)??3;
  const foldedTagCategories=Array.isArray(raw.foldedTagCategories)?[...new Set(raw.foldedTagCategories.filter(k=>Object.hasOwn(tagCategories,k)))]:[];
  const schemes=Array.isArray(raw.schemes)?raw.schemes.slice(0,30).filter(x=>typeof x?.name==='string'&&x.name.trim()&&x.name.length<=80).map(x=>({name:x.name.trim(),colors:theme(x.colors),...(x.badgeColors?{badgeColors:badgeColors(x.badgeColors)}:{})})):[];
  return {badgeLayout:raw.badgeLayout==='horizontal'?'horizontal':'square',...(Object.keys(badgeColors(raw.badgeColors)).length?{badgeColors:badgeColors(raw.badgeColors)}:{}),...(Object.keys(t).length?{themeColors:t}:{}),...(size(raw.systemSize,12,20)!==null?{systemSize:size(raw.systemSize,12,20)}:{}),tagSize:size(raw.tagSize,9,22),summarySize:size(raw.summarySize,10,26),rules,...(brand&&brand!=='Fic Archive'?{brandTitle:brand}:{}),...(density!=='compact'?{density}:{}),...(raw.tagFoldEnabled===true?{tagFoldEnabled:true}:{}),...(tagLines!==3?{tagLines}:{}),...(raw.highlightPriority===false?{highlightPriority:false}:{}),...(schemes.length?{schemes}:{}),...(foldedTagCategories.length?{foldedTagCategories}:{})};
 }
 // One render-scoped index, no stale cross-render rule cache. Preserve first exact original, then first eligible translated match.
 function ruleLookup(p){const original=new Map(),displayed=new Map();for(const r of p.rules){const k=key(r.tag);if(!original.has(k))original.set(k,r);if(!r.originalOnly&&!displayed.has(k))displayed.set(k,r)}return (raw,text)=>original.get(key(raw))||displayed.get(key(text))}
 function rule(p,original,displayed){const a=key(original),b=key(displayed);return p.rules.find(r=>key(r.tag)===a)||p.rules.find(r=>!r.originalOnly&&key(r.tag)===b)}
 function color(p,original,displayed){
  const originalKey=key(original),displayedKey=key(displayed);
  return p.rules.find(r=>key(r.tag)===originalKey)?.color||
   p.rules.find(r=>!r.originalOnly&&key(r.tag)===displayedKey)?.color||'';
 }
 function complete(v){return v.fileComplete===true&&v.complete===true&&!v.chapterMismatch&&(!Number.isFinite(v.total)||Number.isFinite(v.chapters)&&v.chapters>=v.total)}
 function rank(v,lang){if(lang(v).startsWith('zh')&&complete(v)&&!v.identityConflict){if(v.kind==='proofread')return 0;if(v.kind==='translation')return 1}return v.kind==='original'?2:3}
 function sort(w,lang){return [...w.versions].sort((a,b)=>Number(b.hash===w.preferredHash)-Number(a.hash===w.preferredHash)||rank(a,lang)-rank(b,lang)||(b.chapters??-1)-(a.chapters??-1)||String(a.filename).localeCompare(String(b.filename)))}
 function completeness(v){if(v.fileComplete===false||v.chapterMismatch)return '缺章 / 章节需核对';if(complete(v))return '完整';if(v.complete===false)return '未完结';return '完整性未知'}
 return {rule,ruleLookup,badgeColors,tagCategories,colors,key,prefs,color,sort,complete,completeness,hex,colorHex,validColor,defaults,theme,palette,themeKeys,textKeys,textDefaults,themeVars,ink,contrast,legible,readingCounts,tagIndex,suggest};
})();

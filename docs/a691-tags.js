/* A6.9.1 display-only classification. No file or database mutation. */
const A691Tags=(()=>{
 const key=v=>String(v??'').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
 const list=v=>Array.isArray(v)?v:[];
 const redundant=new Set(['g','pg','pg-13','pg13','pg 13','r','nc-17','nc17','nc 17','m','t','e','general audiences','teen and up audiences','mature','explicit','not rated','unrated','全年龄','大众向','青少年及以上','青少年向','成熟向','成人向','成人露骨','未分级','未评级','分级未知','未分級','nr','teen','m/m','f/f','f/m','m/f','gen','multi','other','男/男','男男','女/女','女女','男/女','女/男','无配对','多配对','同人小说','同人小說','同人作品','同人文','fanfiction','fan fiction','fanfic'].map(key));
 const ratingPrefix=/^(?:rating|rated|分级|分級|评级|評級)\s*[:：]\s*(?:g|pg(?:[- ]?13)?|r|nc[- ]?17|m|t|e|general audiences|teen and up audiences|teen|mature|explicit|not rated|unrated|全年龄|成熟向|成人向|未分级)$/i;
 const generic=t=>redundant.has(key(t))||ratingPrefix.test(key(t));
 const dates=/^(?:last update(?: year\/month)?|最后更新(?:年月)?|最後更新(?:年月)?)\s*[:：]\s*\d{4}[-/]\d{1,2}(?:[-/]\d{1,2})?$/i;
 function visible(m,manual=false){const raw=list(m?.tags),explicit=!manual&&m?.tagSource==='explicit'&&Array.isArray(m.additionalTags),src=explicit?m.additionalTags:raw;
  // Exact duplicates of independently extracted fields only when a mixed source is known or evident.
  const other=new Set([m?.rating,...list(m?.category),...list(m?.warnings),...list(m?.fandoms),...list(m?.characters),...list(m?.relationships)].filter(Boolean).map(key));
  const overlap=src.filter(t=>other.has(key(t))&&!generic(t)).length;
  const mixed=!manual&&!explicit&&(m?.tagSource==='mixed'||(m?.tagSource!=='explicit'&&(overlap>=2||src.some(generic)&&overlap>=1)));
  return src.filter(t=>!generic(t)&&!(mixed&&(other.has(key(t))||dates.test(key(t))||['已完结','连载中','未完结','complete','completed','in-progress','in progress','wip'].includes(key(t)))));
 }
 return {visible,generic,key};
})();

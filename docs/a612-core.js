/* A6.1.2: derived work statistics; no network, files, or destructive writes. */
const A612Core=(()=>{
 const D=FicArchiveDomain, unique=a=>[...new Set(a)], valid=h=>/^[a-f0-9]{64}$/.test(h||''), ao=v=>typeof v.aoId==='string'&&/^\d+$/.test(v.aoId)?v.aoId:'';
 function stats(works,reviews={}){
  const all=works.filter(w=>!w.hidden&&!w.demo), byId=new Map(all.map(w=>[w.id,w])), parent=new Map(all.map(w=>[w.id,w.id])), members=new Map(all.map(w=>[w.id,[w]])), ids=new Map, exact=new Map, body=new Map, hashes=new Map, distinct=new Map;
  for(const [k,v] of Object.entries(reviews||{}))if(v==='distinct')try{const a=JSON.parse(k);if(Array.isArray(a))for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++)(distinct.has(a[i])||distinct.set(a[i],new Set()),distinct.get(a[i]).add(a[j]))}catch{}
  const root=id=>{while(parent.get(id)!==id)id=parent.get(id);return id};
  const add=(m,k,w)=>{if(!k)return;if(!m.has(k))m.set(k,new Set);m.get(k).add(w.id)};
  for(const w of all){const vs=w.versions||[], known=unique(vs.map(ao).filter(Boolean));ids.set(w.id,known);if(known.length>1||vs.some(v=>v.identityConflict||v.demo||v.aoId&&!ao(v)))continue;for(const v of vs){add(exact,ao(v),w);if(valid(v.hash))add(hashes,v.hash,w);add(body,D.crossFormatKey(v),w)}}
  function union(group,reason){const roots=unique([...group].map(root));if(roots.length<2)return;const joined=roots.flatMap(k=>members.get(k));if(unique(joined.flatMap(w=>ids.get(w.id))).length>1)return;if(distinct.size){const joinedIds=new Set(joined.map(w=>w.id));for(const w of joined)for(const excluded of distinct.get(w.id)||[])if(joinedIds.has(excluded))return;}const k=roots[0];for(const other of roots.slice(1)){parent.set(other,k);members.delete(other)}members.set(k,joined);}
  for(const g of exact.values())union(g,'AO3');for(const g of hashes.values())union(g,'hash');for(const [key,g] of body){const formats=new Set([...g].flatMap(id=>byId.get(id).versions.filter(v=>D.crossFormatKey(v)===key).map(v=>v.format)));if(formats.size>1)union(g,'body')}
  const groups=[...members.values()], counts=new Map, conflicts=[];for(const g of groups){const pairs=new Map(g.map(w=>D.primaryPair(w)).filter(Boolean).map(p=>[p.key,p.label]));if(pairs.size>1){conflicts.push(g.map(w=>w.id));continue}if(pairs.size===1){const [key,label]=[...pairs][0];let item=counts.get(key)||{key,label,count:0};item.count++;counts.set(key,item)}}
  const confirmed=groups.filter(g=>g.length>1);const suspects=D.duplicateCandidates(all).filter(g=>reviews[D.reviewKey(g)]!=='distinct'&&unique(g.map(w=>root(w.id))).length>1);
  return {records:all.length,unique:groups.length,versions:all.reduce((n,w)=>n+w.versions.length,0),confirmed,suspects,counts:[...counts.values()].sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label)),conflicts,root,groups};
 }
 return {stats};
})();

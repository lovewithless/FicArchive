/* Build45: original raster bytes, bounded decoding and device-local image permission. */
const FicSkinAssets=(()=>{
 'use strict';
 const MiB=1024*1024, STATIC=2*MiB, ANIM=1*MiB, TOTAL=8*MiB, COUNT=64;
 const obj=x=>x&&typeof x==='object'&&!Array.isArray(x)?x:{};
 const nameOK=n=>typeof n==='string'&&/^[\w-]{1,64}\.(?:png|jpe?g|webp|gif)$/.test(n);
 const extension={png:'png',jpeg:'jpg',webp:'webp',gif:'gif'};
 const matches=(n,m)=>nameOK(n)&&(n.endsWith('.'+extension[m])||m==='jpeg'&&n.endsWith('.jpeg'));
 const infoCache=new Map();let cacheBytes=0;
 function inspect(b,m){
  const v=new DataView(b.buffer,b.byteOffset,b.byteLength),u32=i=>v.getUint32(i),le=i=>v.getUint32(i,true),u16=i=>v.getUint16(i),l16=i=>v.getUint16(i,true),str=(i,n)=>String.fromCharCode(...b.subarray(i,i+n)),l24=i=>b[i]+256*b[i+1]+65536*b[i+2];
  let w=0,h=0,frames=0,pixels=0,animated=false;
  const dims=(x,y)=>x>0&&y>0&&x<=4096&&y<=4096&&x*y<=16777216;
  const frame=(x,y)=>{if(!dims(x,y)||++frames>120||(pixels+=x*y)>64000000)throw Error('Animation frame budget')};
  try{
   if(m==='png'){
    if(b.length<45||str(0,8)!=='\x89PNG\r\n\x1a\n'||u32(8)!==13||str(12,4)!=='IHDR')return null;w=u32(16);h=u32(20);let i=8,end=false,declared=0;
    while(i+12<=b.length){const n=u32(i),t=str(i+4,4),j=i+12+n;if(j>b.length)return null;if(t==='acTL'){if(n!==8)return null;animated=true;declared=u32(i+8);if(!declared||declared>120)return null}if(t==='fcTL'){if(n!==26)return null;frame(u32(i+12),u32(i+16))}if(t==='IEND'){end=n===0&&j===b.length;break}i=j}if(!end||animated&&frames!==declared)return null;
   }else if(m==='jpeg'){
    if(b.length<12||b[0]!==255||b[1]!==216||b.at(-2)!==255||b.at(-1)!==217)return null;let i=2;
    while(i+4<=b.length){if(b[i++]!==255)return null;while(b[i]===255)i++;const marker=b[i++];if(marker===0xda||marker===0xd9)break;const n=u16(i);if(n<2||i+n>b.length)return null;if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)){if(n<8)return null;h=u16(i+3);w=u16(i+5);break}i+=n}
   }else if(m==='webp'){
    if(b.length<20||str(0,4)!=='RIFF'||str(8,4)!=='WEBP'||le(4)+8!==b.length)return null;let i=12;
    while(i+8<=b.length){const t=str(i,4),n=le(i+4),p=i+8,j=p+n+(n&1);if(j>b.length)return null;if(t==='VP8X'){if(n!==10)return null;animated=!!(b[p]&2);w=l24(p+4)+1;h=l24(p+7)+1}else if(t==='VP8 '&&!w){if(n<10||str(p+3,3)!=='\x9d\x01\x2a')return null;w=l16(p+6)&16383;h=l16(p+8)&16383}else if(t==='VP8L'&&!w){if(n<5||b[p]!==47)return null;const n2=le(p+1);w=(n2&16383)+1;h=((n2>>>14)&16383)+1}else if(t==='ANMF'){if(n<16)return null;frame(l24(p+6)+1,l24(p+9)+1)}i=j}if(i!==b.length||animated&&!frames||!animated&&frames)return null;
   }else if(m==='gif'){
    if(b.length<14||!/^GIF8[79]a$/.test(str(0,6)))return null;w=l16(6);h=l16(8);animated=true;let i=13+(b[10]&128?3*(1<<((b[10]&7)+1)):0),end=false;const blocks=()=>{while(i<b.length){const n=b[i++];if(!n)return true;i+=n;if(i>b.length)return false}return false};while(i<b.length){const k=b[i++];if(k===0x3b){end=i===b.length;break}if(k===0x21){i++;if(!blocks())return null;continue}if(k!==0x2c||i+9>b.length)return null;const fw=l16(i+4),fh=l16(i+6),f=b[i+8];if(fw>w||fh>h)return null;frame(fw,fh);i+=9+(f&128?3*(1<<((f&7)+1)):0);i++;if(!blocks())return null}if(!end||!frames)return null;
   }else return null;
   if(!dims(w,h)||b.length>(animated?ANIM:STATIC)||animated&&w*h*Math.max(frames,1)>64000000)return null;
   return {mime:m,bytes:b.length,width:w,height:h,animated};
  }catch{return null}
 }
 function decode(d){const comma=d.indexOf(','),s=atob(d.slice(comma+1));return Uint8Array.from(s,c=>c.charCodeAt(0))}
 function info(d){if(typeof d!=='string'||d.length>Math.ceil(STATIC/3)*4+64)return null;if(infoCache.has(d))return infoCache.get(d);let r=null;try{const m=d.match(/^data:image\/(png|jpeg|webp|gif);base64,([A-Za-z0-9+/]+={0,2})$/);if(m)r=inspect(decode(d),m[1])}catch{}if(r){while(infoCache.size>=128||cacheBytes+d.length>16*MiB){const k=infoCache.keys().next().value;if(k===undefined)break;cacheBytes-=k.length;infoCache.delete(k)}infoCache.set(d,r);cacheBytes+=d.length}return r}
 function valid(n,d){const x=info(d);return !!x&&matches(n,x.mime)}
 function entries(assets,gifs){return {...obj(assets),...obj(gifs)}}
 function total(assets,gifs){return Object.values(entries(assets,gifs)).reduce((n,d)=>n+(info(d)?.bytes||0),0)}
 function check(assets,gifs){const all=entries(assets,gifs);if(Object.keys(obj(assets)).some(n=>Object.hasOwn(obj(gifs),n))||Object.keys(all).length>COUNT||Object.entries(all).some(([n,d])=>!valid(n,d))||total(assets,gifs)>TOTAL)throw Error('Invalid image or skin asset limit (2 MiB static, 1 MiB animated, 8 MiB total, 64 images)')}
 function normalize(raw,gifs={}){const out={};let bytes=total({},gifs),count=Object.keys(gifs).length;for(const [n,d] of Object.entries(obj(raw))){const x=info(d);if(x&&matches(n,x.mime)&&count<COUNT&&bytes+x.bytes<=TOTAL){out[n]=d;bytes+=x.bytes;count++}}return out}
 async function read(file){if(!file||file.size>STATIC)throw Error('Image > 2 MiB');const b=new Uint8Array(await file.arrayBuffer());const m=b[0]===137?'png':b[0]===255?'jpeg':b[0]===82?'webp':b[0]===71?'gif':'',x=inspect(b,m);if(!x)throw Error('Invalid or oversized image (static 2 MiB / animated 1 MiB, 4096 px, animation budget)');const blob=new Blob([b],{type:'image/'+m});const img=await createImageBitmap(blob);try{if(img.width!==x.width||img.height!==x.height){/* JPEG orientation may swap dimensions */if(m!=='jpeg'||img.width!==x.height||img.height!==x.width)throw Error('Image dimensions mismatch')}}finally{img.close()}const data=await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(blob)});const base=file.name.replace(/\.[^.]+$/,'').replace(/[^\w-]/g,'_').slice(0,60)||'image';return {name:base+'.'+extension[m],data,info:x}}
 // Short trusted object URLs avoid enormous duplicated base64 declarations. Persist only original data URLs.
 const urls=new Map();let cleanup;
 function cssURL(d){if(!info(d))return null;if(d.length<=100000)return d;let u=urls.get(d);if(!u){u=URL.createObjectURL(new Blob([decode(d)],{type:'image/'+info(d).mime}));urls.set(d,u)}clearTimeout(cleanup);cleanup=setTimeout(()=>{const styles=[...document.querySelectorAll('style')].map(x=>x.textContent).join('\n');for(const [key,url] of urls)if(!styles.includes(url)){URL.revokeObjectURL(url);urls.delete(key)}},1000);return u}
 // Grants are device-local and never included in skin/backup files. Root skin grant covers its parents.
 const grantKey='ficarchive.a732.remoteSkin.';
 function allowed(id){try{return !!id&&localStorage.getItem(grantKey+id)==='yes'}catch{return false}}
 function grant(id,on){try{if(!id)return false;if(on)localStorage.setItem(grantKey+id,'yes');else localStorage.removeItem(grantKey+id);return allowed(id)===on}catch{return false}}
 function activeAllowed(){try{const id=globalThis.FicSkinStudio?.activeId?.()||state.settings.a73ActiveSkinId;return allowed(id)}catch{return false}}
 return {STATIC,ANIM,TOTAL,COUNT,info,valid,total,check,normalize,read,cssURL,allowed,grant,activeAllowed};
})();globalThis.FicSkinAssets=FicSkinAssets;

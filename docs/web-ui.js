/* Browser layout and device-specific help. Core operations still run through IndexedDB. */
const webBaseHealth=renderHealth;
renderHealth=async function(){
 await webBaseHealth();
 if(page!=='health')return;
 const panel=document.createElement('section');
 panel.className='panel';
 const title=document.createElement('h2');
 title.textContent=PublicLocale.t('浏览器本地书库');
 const note=document.createElement('p');
 note.textContent=PublicLocale.t('书库保存在当前浏览器和站点。清除站点数据前请导出备份。网页不能读取 Android 文件授权。');
 panel.append(title,note);
 $('view').append(panel);
};
updateStorageBadge=function(){
 const badge=document.querySelector('.sidefooter');
 if(badge)badge.textContent='FicArchive · '+PublicLocale.t(storageMode==='local'?PublicLocale.t('本机保存'):PublicLocale.t('数据库尚未打开'));
};

// Platform-specific About panel. No change to library data or account requirements.
const webBaseSettings=renderSettings;
renderSettings=function(){
 webBaseSettings();
 if(page!=='settings')return;
 const panel=document.createElement('section');
 panel.className='panel a63-about';
 panel.innerHTML=PublicLocale.markup("<h3>Fic Archive</h3><p class=\"a63-about-sub\">私人同人书库 · 免费 · 无广告 · 本地优先</p><p>专为同人收藏者设计的私人书库。整理本地小说，按主 CP、作者和标签查找作品，管理阅读记录与原译本，并打造自己的书库外观。</p><details><summary>使用说明与数据保护</summary><p>书库保存在当前浏览器和网站地址下。备份不包含小说原文件或 API Key。清除站点数据、切换浏览器或设备前，请导出备份。</p><p>书库记录和译文保存在本机。仅在主动使用在线翻译时，将待译元数据发送给所选服务商；费用由服务商收取。允许图床图片后，会向图片服务器发送请求。</p><p>在线翻译需服务商允许浏览器跨域请求；网页关闭后不会继续后台翻译。</p></details><p>独立的非官方工具，与 AO3 或 OTW 无隶属关系。不提供小说下载站或公共小说分享服务。</p>");
 globalThis.FicRelease?.mount(panel);
 $('view').append(panel);
};

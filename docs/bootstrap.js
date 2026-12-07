/* Owner: Work. Startup only; keep after all UI and integration modules. */
globalThis.ficArchiveReady=(async()=>{try{db=await openDB();let saved=await readDB();if(saved)state={...state,...saved};await refreshPending();FicBrowsePosition.start();render();FicBoot.applySaved(state.settings.a714Splash,state.settings.theme);FicBoot.loaded()}catch(e){FicBoot.fail(e.message);render();notify(PublicLocale.format("本地数据库无法打开。请保留现有数据。错误：{0}",(e.message)),true)}})();

void globalThis.ficArchiveReady.then(()=>globalThis.ficA55RefreshBackground());

void globalThis.ficArchiveReady.then(()=>globalThis.ficPublicRefreshLocale?.());

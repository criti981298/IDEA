const CACHE='fiesta-admin-shell-v3';
const shell=['/admin/','/admin/index.html','/admin/manifest.webmanifest','/assets/css/admin.css','/assets/js/admin/main.js','/assets/js/icons.js','/assets/fonts/dm-sans-400.ttf','/assets/fonts/dm-sans-600.ttf','/assets/fonts/dm-sans-700.ttf','/admin/icons/icon-192.png','/assets/img/logo-fiesta-idea.jpeg'];
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(shell)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('fiesta-admin-shell-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 // Las sesiones, los datos y las subidas siempre usan la red; nunca se guardan en caché.
 if(event.request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/')||url.pathname.startsWith('/uploads/'))return;
 if(event.request.mode==='navigate'&&url.pathname.startsWith('/admin/')){event.respondWith(fetch(event.request).catch(()=>caches.match('/admin/')));return;}
 if(shell.includes(url.pathname))event.respondWith(fetch(event.request).then(response=>{if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(event.request,copy));}return response;}).catch(()=>caches.match(event.request)));
});

import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
const create=options=>new Miniflare(convertV4MiniflareOptions(options));
import {chromium,webkit} from '@playwright/test';
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const uid='ab'.repeat(16),streamCalls=[];
const serveAssets=async request=>{const pathname=new URL(request.url).pathname;let file=path.join(root,'dist',pathname);try{if((await stat(file)).isDirectory())file=path.join(file,'index.html');}catch{if(!path.extname(file))file+='.html';}try{const body=await readFile(file);const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.ttf':'font/ttf','.webmanifest':'application/manifest+json'};return new Response(body,{headers:{'Content-Type':types[path.extname(file)]||'application/octet-stream'}});}catch{return new Response('Not found',{status:404});}};
const common={modules:true,scriptPath:path.join(root,'dist/_worker.js'),compatibilityDate:'2026-11-01',serviceBindings:{ASSETS:serveAssets}};
const mf=create({...common,d1Databases:['DB'],r2Buckets:['MEDIA'],bindings:{CLOUDFLARE_ACCOUNT_ID:'test-account',CLOUDFLARE_STREAM_TOKEN:'test-token'},outboundService:async request=>{
 const url=new URL(request.url);assert.equal(url.hostname,'api.cloudflare.com');assert.equal(request.headers.get('Authorization'),'Bearer test-token');streamCalls.push([request.method,url.pathname]);
 if(url.pathname.endsWith('/direct_upload'))return Response.json({success:true,result:{uid,uploadURL:'https://upload.videodelivery.net/test'}});
 if(request.method==='DELETE')return Response.json({success:true,result:{uid}});
 return Response.json({success:true,result:{uid,readyToStream:true,duration:2,thumbnail:`https://videodelivery.net/${uid}/thumbnails/thumbnail.jpg`,playback:{hls:`https://videodelivery.net/${uid}/manifest/video.m3u8`}}});
}});
let cookie='',csrf='';
const origin='http://localhost';
async function request(url,method='GET',body,expected=200,extra={}){
 const response=await mf.dispatchFetch(origin+url,{method,headers:{...(method!=='GET'?{Origin:origin}:{}),...(body?{'Content-Type':'application/json'}:{}),Cookie:cookie,'X-CSRF-Token':csrf,...extra},body:body?JSON.stringify(body):undefined});const result=await response.json();assert.equal(response.status,expected,`${method} ${url}: ${JSON.stringify(result)}`);return {result,response};
}
try{
 const missing=create(common);try{const response=await missing.dispatchFetch(origin+'/api/session');assert.equal(response.status,503);assert.match((await response.json()).error,/D1/);assert.equal((await missing.dispatchFetch(origin+'/')).status,200);}finally{await missing.dispose();}
 await request('/api/status');await request('/api/session','GET',undefined,401);
 await request('/api/login','POST',{username:'admin',password:'incorrecta'},401);
 await request('/api/login','POST',{username:'admin',password:'12345'},403,{Origin:'https://otro-sitio.invalid'});
 const login=await request('/api/login','POST',{username:'admin',password:'12345'});cookie=login.response.headers.get('Set-Cookie').split(';')[0];csrf=login.result.csrf;assert.match(login.response.headers.get('Set-Cookie'),/HttpOnly/);
 await request('/api/session');await request('/api/admin/events','POST',{},403,{'X-CSRF-Token':'incorrecto'});
 for(const url of ['/_worker.js','/server/store.mjs','/var/fiesta.sqlite','/shared/validation.js','/package.json'])assert.equal((await mf.dispatchFetch(origin+url)).status,404,url);
 console.log('PASS Cloudflare: D1 inicializa, login/sesión, origen, CSRF, configuración ausente y fuentes privadas.');
 const data=(await request('/api/admin/content')).result;
 const event=(await request('/api/admin/events','POST',{...data.events[0],name:'Evento Cloudflare de prueba',published:false},201)).result;
 assert.ok(!(await request('/api/content')).result.events.some(x=>x.id===event.id));
 const live=(await request('/api/admin/events/'+event.id,'PUT',{...event,published:true,status:'Cancelado'})).result;
 assert.equal((await request('/api/content')).result.events.find(x=>x.id===event.id).status,'Cancelado');
 await request('/api/admin/events/'+event.id,'PUT',event,409);
 const photoBody=await readFile(path.join(root,'assets/img/logo-fiesta-idea.jpeg'));const form=new FormData();form.append('file',new Blob([photoBody],{type:'image/jpeg'}),'logo.jpg');
 const encoded=new Request(origin+'/api/admin/media',{method:'POST',body:form});const response=await mf.dispatchFetch(origin+'/api/admin/media',{method:'POST',headers:{Origin:origin,Cookie:cookie,'X-CSRF-Token':csrf,'Content-Type':encoded.headers.get('Content-Type')},body:await encoded.arrayBuffer()});const photo=await response.json();assert.equal(response.status,201,JSON.stringify(photo));
 const downloaded=await mf.dispatchFetch(origin+photo.url);assert.equal(downloaded.status,200);assert.deepEqual(Buffer.from(await downloaded.arrayBuffer()),photoBody);
 const album=(await request('/api/admin/albums','POST',{name:'Álbum Cloudflare',category:'Cumpleaños',images:[photo.url],image:photo.url,published:true},201)).result;
 await request('/api/admin/media/'+photo.id,'DELETE',{},409);
 const upload=(await request('/api/admin/video-upload','POST',{name:'video.mp4',seconds:2,size:500},201)).result;
 const videoMedia=(await request('/api/admin/video-upload/'+upload.id)).result;assert.equal(videoMedia.minutes,2/60);
 const video=(await request('/api/admin/videos','POST',{title:'Video Stream de prueba',category:'Celebraciones',src:videoMedia.url,poster:videoMedia.poster,published:true,minutes:1000},201)).result;
 assert.equal(video.provider,'stream');assert.equal(video.streamId,uid);assert.equal(video.minutes,2/60);
 const db=await mf.getD1Database('DB');await db.prepare('UPDATE media SET minutes=26 WHERE id=?').bind(videoMedia.id).run();
 const long=(await request('/api/admin/videos','POST',{...video,title:'Video largo',published:false},201)).result;await request('/api/admin/videos','POST',{...video,title:'Excede 50 minutos'},400);
 await request('/api/admin/videos/'+long.id,'DELETE',{version:long.version});await db.prepare('UPDATE media SET minutes=? WHERE id=?').bind(2/60,videoMedia.id).run();
 const records=[];for(let i=0;i<8;i++)records.push((await request('/api/admin/videos','POST',{...video,title:'Cupo '+i,published:false},201)).result);
 const race=await Promise.all([1,2].map(n=>mf.dispatchFetch(origin+'/api/admin/videos',{method:'POST',headers:{Origin:origin,Cookie:cookie,'X-CSRF-Token':csrf,'Content-Type':'application/json'},body:JSON.stringify({...video,title:'Concurrente '+n,published:false})})));
 assert.deepEqual(race.map(r=>r.status).sort(),[201,400]);for(const r of race)await r.text();
 console.log('PASS Cloudflare: CRUD, borradores, actualización pública, R2 real local, archivos protegidos y límites atómicos. Stream usa una API simulada, sin consumir servicios de la cuenta.');
 const base=(await mf.ready).origin;
 for(const engine of [chromium,webkit]){
  const browser=await engine.launch();const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'es-MX'});const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  try{
   await page.route('https://videodelivery.net/**',route=>route.fulfill({status:200,contentType:'image/jpeg',body:photoBody}));
   await page.goto(base+'/admin/');await page.locator('#login-form').waitFor();await page.locator('[name=username]').fill('admin');await page.locator('[name=password]').fill('12345');await page.getByRole('button',{name:'Iniciar sesión',exact:true}).tap();await page.locator('#workspace').waitFor();
   await page.goto(base+'/admin/#albums');await page.locator('[data-new=albums]').tap();const editor=page.locator('#record-form');await editor.locator('[name=name]').fill('Fotos desde '+engine.name());await editor.locator('[data-upload=images]').setInputFiles(path.join(root,'assets/img/logo-fiesta-idea.jpeg'));await editor.locator('.photo-choice').waitFor();await editor.locator('[name=visibility]').selectOption('Publicado');await editor.getByRole('button',{name:'Guardar cambios'}).tap();await page.locator('#editor').waitFor({state:'hidden'});
   for(const section of ['inicio','events','albums','videos','packages','posts','settings','media','account']){
    await page.goto(base+'/admin/#'+section);await page.locator('#workspace').waitFor();for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:900});await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${engine.name()} ${section} ${width}`);}
   }
   await page.setViewportSize({width:390,height:844});await page.goto(base+'/galeria');await page.getByText('Fotos desde '+engine.name(),{exact:true}).waitFor();await page.goto(base+'/admin/');await page.locator('#workspace').waitFor();await page.screenshot({path:path.join(root,`artifacts/cloudflare-${engine.name()}.png`),scale:'css'});assert.deepEqual(errors,[]);console.log(`PASS Cloudflare ${engine.name()}: login, subir imagen, publicar álbum, web actualizada y 9 pantallas adaptativas.`);
  }finally{await browser.close();}
 }
 await request('/api/admin/events/'+live.id,'DELETE',{version:live.version});await request('/api/admin/albums/'+album.id,'DELETE',{version:album.version});await request('/api/admin/media/'+photo.id,'DELETE',{});assert.equal((await mf.dispatchFetch(origin+photo.url)).status,404);
 await request('/api/password','POST',{current:'12345',next:'clave-cloudflare-123'});await request('/api/logout','POST',{});await request('/api/session','GET',undefined,401);await request('/api/login','POST',{username:'admin',password:'12345'},401);
 for(let i=0;i<5;i++)await request('/api/login','POST',{username:'inexistente',password:'no'},401);await request('/api/login','POST',{username:'inexistente',password:'no'},429);
 assert.ok(streamCalls.length>=2);console.log('PASS Cloudflare: borrado persistente, cambio de contraseña, cierre de sesión y limitación de intentos.');
}finally{await mf.dispose();}

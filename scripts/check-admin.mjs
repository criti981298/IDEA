import assert from 'node:assert/strict';
import {spawn,execFile} from 'node:child_process';
import {once} from 'node:events';
import {promisify} from 'node:util';
import {mkdtemp,readFile,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createServer} from 'node:net';
import ffmpeg from 'ffmpeg-static';
import {DatabaseSync} from 'node:sqlite';
import {chromium,webkit} from '@playwright/test';

const root=fileURLToPath(new URL('../',import.meta.url));
const tempRoot=path.resolve(tmpdir()),temporary=await mkdtemp(path.join(tempRoot,'fiesta-admin-'));
const reservation=createServer();reservation.listen(0,'127.0.0.1');await once(reservation,'listening');const port=reservation.address().port;await new Promise(r=>reservation.close(r));
const base=`http://localhost:${port}`;
let processLog='',child;
const start=async()=>{child=spawn(process.execPath,['scripts/serve.mjs'],{cwd:root,env:{...process.env,PORT:String(port),DATA_DIR:path.join(temporary,'data')},windowsHide:true,stdio:['ignore','pipe','pipe']});child.stdout.on('data',x=>processLog+=x);child.stderr.on('data',x=>processLog+=x);for(let i=0;i<100;i++){try{if((await fetch(base+'/api/content')).ok)return;}catch{}await new Promise(r=>setTimeout(r,100));}throw new Error('No inició el servidor: '+processLog);};
const stop=async()=>{if(child&&child.exitCode===null){const closed=once(child,'exit');child.kill();await closed;}};
let cookie='',csrf='';
async function request(url,method='GET',body,expected=200,authenticated=true,extra={}){
 const response=await fetch(base+url,{method,headers:{...(method!=='GET'?{Origin:base}:{}),...(body?{'Content-Type':'application/json'}:{}),...(authenticated?{Cookie:cookie,'X-CSRF-Token':csrf}:{}),...extra},body:body?JSON.stringify(body):undefined});
 const result=await response.json();assert.equal(response.status,expected,`${method} ${url}: ${JSON.stringify(result)}`);return {response,result};
}
const remove=(collection,item)=>request(`/api/admin/${collection}/${item.id}`,'DELETE',{version:item.version});
await mkdir(path.join(root,'artifacts'),{recursive:true});
try{
 await start();
 await request('/api/admin/content','GET',undefined,401,false);
 await request('/api/admin/events','POST',{},401,false);
 await request('/api/login','POST',{username:'admin',password:'incorrecta'},401,false);
 await request('/api/login','POST',{username:'admin',password:'12345'},403,false,{Origin:'https://otro-sitio.invalid'});
 const login=await request('/api/login','POST',{username:'admin',password:'12345'},200,false);
 cookie=login.response.headers.get('set-cookie').split(';')[0];csrf=login.result.csrf;
 assert.match(login.response.headers.get('set-cookie'),/HttpOnly/);assert.match(login.response.headers.get('set-cookie'),/SameSite=Strict/);
 await request('/api/admin/events','POST',{},403,true,{'X-CSRF-Token':'inválido'});
 assert.equal((await fetch(base+'/server/store.mjs')).status,404);assert.equal((await fetch(base+'/var/fiesta.sqlite')).status,404);
 assert.ok(!(await readFile(path.join(root,'assets/js/admin/main.js'),'utf8')).match(/(['"])12345\1/));
 console.log('PASS: login real, cookie HttpOnly, CSRF, control de origen, rutas privadas y credenciales fuera del cliente.');
 const initial=(await request('/api/content')).result;
 const event={name:'Prueba funcional móvil',category:'Shows',date:'2027-01-16',time:'16:00',end:'18:00',location:'Salón de pruebas',image:'/assets/img/globos.jpg',description:'Un evento creado desde el panel.',status:'Confirmado',published:false,position:0};
 const created=(await request('/api/admin/events','POST',event,201)).result;
 assert.ok(!(await request('/api/content')).result.events.some(x=>x.id===created.id),'El borrador no es público');
 const updated=(await request('/api/admin/events/'+created.id,'PUT',{...created,published:true,status:'Cancelado'})).result;
 assert.equal((await request('/api/content')).result.events.find(x=>x.id===created.id).status,'Cancelado');
 await request('/api/admin/events/'+created.id,'PUT',created,409);
 const pack=(await request('/api/admin/packages','POST',{name:'Paquete de prueba',tag:'Prueba',category:'Decoración',image:'/assets/img/globos.jpg',description:'Paquete personalizado',includes:['Globos','Animación'],price:'Desde $2,500 MXN',published:true},201)).result;
 const post=(await request('/api/admin/posts','POST',{title:'Aviso desde el celular',category:'Promociones',image:'/assets/img/pastel.jpg',excerpt:'Promoción de prueba',body:'Condiciones de la promoción.',published:true},201)).result;
 let settings=(await request('/api/admin/content')).result.settings;
 settings=(await request('/api/admin/settings','PUT',{...settings,phone:'55 1234 5678',heroHighlight:'Celebración de prueba.'})).result;
 assert.equal((await request('/api/content')).result.settings.phone,'55 1234 5678');
 console.log('PASS: crear, publicar, editar, cancelar, precios, noticias, datos de empresa y control de cambios simultáneos.');
 const upload=async(file,name,type)=>{const form=new FormData();form.append('file',new Blob([file],{type}),name);const response=await fetch(base+'/api/admin/media',{method:'POST',headers:{Origin:base,Cookie:cookie,'X-CSRF-Token':csrf},body:form});const result=await response.json();assert.equal(response.status,201,JSON.stringify(result));return result;};
 const photo=await upload(await readFile(path.join(root,'assets/img/logo-fiesta-idea.jpeg')),'foto.jpeg','image/jpeg');
 assert.equal((await fetch(base+photo.url)).status,200);
 const album=(await request('/api/admin/albums','POST',{name:'Álbum de prueba',category:'Cumpleaños',image:photo.url,images:[photo.url,'/assets/img/pastel.jpg'],published:true},201)).result;
 await request('/api/admin/media/'+photo.id,'DELETE',{},409);
 const fixture=path.join(temporary,'video.mp4');await promisify(execFile)(ffmpeg,['-y','-f','lavfi','-i','color=c=blue:s=320x240:d=2','-c:v','libx264','-pix_fmt','yuv420p',fixture],{windowsHide:true});
 const media=await upload(await readFile(fixture),'video.mp4','video/mp4');assert.ok(media.minutes>0);assert.equal((await fetch(base+media.poster)).status,200);
 const video=(await request('/api/admin/videos','POST',{title:'Video verificado',category:'Celebraciones',src:media.url,poster:media.poster,published:true,minutes:999},201)).result;
 assert.ok(video.minutes<1,'Se usa la duración real del archivo');
 await request('/api/admin/videos','POST',{title:'URL sin verificación',category:'Celebraciones',src:'https://example.com/video.mp4',poster:media.poster,published:true,minutes:1},400);
 const fixtureDb=new DatabaseSync(path.join(temporary,'data','fiesta.sqlite'));
 fixtureDb.prepare('UPDATE media SET minutes=26 WHERE id=?').run(media.id);
 const longVideo=(await request('/api/admin/videos','POST',{title:'Duración larga de prueba',category:'Celebraciones',src:media.url,poster:media.poster,published:false},201)).result;
 await request('/api/admin/videos','POST',{title:'Excede 50 minutos',category:'Celebraciones',src:media.url,poster:media.poster,published:true},400);
 await remove('videos',longVideo);fixtureDb.prepare('UPDATE media SET minutes=? WHERE id=?').run(media.minutes,media.id);fixtureDb.close();
 const extraVideos=[];for(let i=0;i<9;i++)extraVideos.push((await request('/api/admin/videos','POST',{title:'Cupo '+i,category:'Celebraciones',src:media.url,poster:media.poster,published:false},201)).result);
 await request('/api/admin/videos','POST',{title:'Video número 11',category:'Celebraciones',src:media.url,poster:media.poster,published:true},400);
 for(const item of extraVideos)await remove('videos',item);
 console.log('PASS: imágenes persistentes, álbumes, archivos en uso protegidos, video MP4 procesado, portada, duración real y límites de 10 videos / 50 minutos.');
 // Reabrir el proceso con la misma carpeta verifica persistencia de datos y sesiones.
 await stop();await start();assert.ok((await request('/api/content')).result.events.some(x=>x.id===updated.id));assert.equal((await request('/api/session')).result.username,'admin');
 console.log('PASS: contenido y sesión persisten al reiniciar el servidor.');
 for(const engine of [chromium,webkit]){
  const browser=await engine.launch();const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'es-MX'});const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  try{
   await page.goto(base+'/admin/');await page.locator('#login-form').waitFor();await page.locator('[name=username]').fill('admin');await page.locator('[name=password]').fill('12345');await page.getByRole('button',{name:'Iniciar sesión',exact:true}).tap();await page.locator('#workspace').waitFor();
   for(const route of ['inicio','events','albums','videos','packages','posts','settings','media','account']){
    await page.goto(base+'/admin/#'+route);await page.locator('#workspace').waitFor();
    for(const width of [320,390,768,1024,1440]){await page.setViewportSize({width,height:900});await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),engine.name()+' overflow '+route+' '+width);}
   }
   await page.setViewportSize({width:390,height:844});await page.goto(base+'/admin/#events');await page.locator('[data-new=events]').tap();const form=page.locator('#record-form');await form.locator('[name=name]').fill('Evento desde interfaz '+engine.name());await form.locator('[name=date]').fill('2027-03-20');await form.locator('[name=time]').fill('14:00');await form.locator('[name=end]').fill('16:00');await form.locator('[name=location]').fill('Lugar de prueba');await form.locator('[name=description]').fill('Creado con un control táctil.');await form.locator('[name=image]').fill(photo.url);await form.locator('[name=visibility]').selectOption('Publicado');await form.getByRole('button',{name:'Guardar cambios'}).tap();await page.locator('#editor').waitFor({state:'hidden'});
   const publicPage=await context.newPage();await publicPage.goto(base+'/eventos.html');await publicPage.getByRole('heading',{name:'Evento desde interfaz '+engine.name(),exact:true}).waitFor();await publicPage.close();
   await page.goto(base+'/admin/#inicio');await page.locator('#workspace').waitFor();await page.screenshot({path:path.join(root,`artifacts/admin-${engine.name()}.png`),scale:'css'});
   const manifest=await (await fetch(base+'/admin/manifest.webmanifest')).json();assert.equal(manifest.scope,'/admin/');for(const i of manifest.icons)assert.equal((await fetch(base+i.src)).status,200);
   await page.evaluate(()=>navigator.serviceWorker.ready);assert.ok(await page.evaluate(()=>navigator.serviceWorker.controller!==null));
   await context.setOffline(true);await page.reload();await page.locator('#login-form').waitFor();assert.match(await page.locator('body').innerText(),/Sin conexión|No hay conexión/);await context.setOffline(false);
   assert.deepEqual(errors,[]);console.log(`PASS ${engine.name()}: login, 9 pantallas en 5 anchos, creación táctil visible en web, manifest, service worker y apertura sin conexión.`);
  }finally{await browser.close();}
 }
 // Cambiar la contraseña revoca las otras sesiones y no altera la cuenta inicial del proyecto: esta base es temporal.
 await request('/api/password','POST',{current:'incorrecta',next:'nueva-clave-123'},400);
 const otherLogin=await request('/api/login','POST',{username:'admin',password:'12345'},200,false);
 await request('/api/password','POST',{current:'12345',next:'nueva-clave-123'});
 await request('/api/session','GET',undefined,401,true,{Cookie:otherLogin.response.headers.get('set-cookie').split(';')[0]});
 await request('/api/logout','POST',{});await request('/api/session','GET',undefined,401);
 await request('/api/login','POST',{username:'admin',password:'12345'},401,false);
 await request('/api/login','POST',{username:'admin',password:'nueva-clave-123'},200,false);
 for(let i=0;i<5;i++)await request('/api/login','POST',{username:'desconocido',password:'no'},401,false);
 await request('/api/login','POST',{username:'desconocido',password:'no'},429,false);
 console.log('PASS: cambio de contraseña, cierre de sesión, invalidación del acceso anterior y bloqueo por intentos fallidos.');
 assert.equal(initial.events.length,3);
}catch(error){console.error(processLog);throw error;}
finally{await stop();if(path.dirname(temporary)===tempRoot&&path.basename(temporary).startsWith('fiesta-admin-'))await rm(temporary,{recursive:true,force:true});}

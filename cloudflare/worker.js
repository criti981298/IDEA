import {initialize,collections,list,content,settings,audit} from './store.js';
import {random,digest,hashPassword,checkPassword,cookieToken,sessionCookie,escapeHtml} from './security.js';
import {fail,validateRecord,validateSettings} from '../shared/validation.js';
import {imageUpload,createVideoUpload,videoStatus,streamApi,streamConfigured,mediaResponse} from './media.js';
const json=(value,status=200,headers={})=>Response.json(value,{status,headers:{'Cache-Control':'no-store',...headers}});
async function readJson(request){
 if(!request.headers.get('content-type')?.includes('application/json'))fail('Envía los datos como JSON.');
 const reader=request.body?.getReader();if(!reader)fail('No se recibieron datos.');const chunks=[];let size=0;
 while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>256*1024){await reader.cancel();fail('La solicitud es demasiado grande.',413);}chunks.push(value);}
 const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}
 try{const result=JSON.parse(new TextDecoder().decode(bytes));if(!result||Array.isArray(result)||typeof result!=='object')fail('Revisa los datos enviados.');return result;}catch{fail('Revisa los datos enviados.');}
}
async function authorize(request,env){
 const token=cookieToken(request),session=token&&await env.DB.prepare('SELECT sessions.*,users.username FROM sessions JOIN users ON users.id=sessions.user_id WHERE token=? AND expires>?').bind(await digest(token),Date.now()).first();
 if(!session)fail('Inicia sesión para continuar.',401);
 if(!['GET','HEAD'].includes(request.method)&&request.headers.get('X-CSRF-Token')!==session.csrf)fail('La sesión cambió. Actualiza el panel e inténtalo de nuevo.',403);return session;
}
async function login(request,env){
 const value=await readJson(request),username=String(value.username||'').slice(0,80),password=String(value.password||'');
 const ip=request.headers.get('CF-Connecting-IP')||'local',key=await digest(ip+':'+username.toLowerCase()),now=Date.now();
 const attempt=await env.DB.prepare('SELECT * FROM attempts WHERE key=?').bind(key).first();if(attempt&&attempt.expires>now&&attempt.count>=5)fail('Demasiados intentos. Espera 15 minutos para volver a entrar.',429);
 const user=await env.DB.prepare('SELECT * FROM users WHERE username=?').bind(username).first();
 const fallback=user||await env.DB.prepare('SELECT * FROM users LIMIT 1').first();const valid=await checkPassword(password.slice(0,256),fallback.password);
 if(!user||!valid||password.length>256){await env.DB.prepare('INSERT INTO attempts(key,count,expires) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN expires<? THEN 1 ELSE count+1 END,expires=CASE WHEN expires<? THEN excluded.expires ELSE expires END').bind(key,now+900000,now,now).run();fail('Usuario o contraseña incorrectos.',401);}
 const token=random(),csrf=random(),old=cookieToken(request);const statements=[env.DB.prepare('DELETE FROM attempts WHERE key=?').bind(key),env.DB.prepare('DELETE FROM sessions WHERE expires<?').bind(now),env.DB.prepare('INSERT INTO sessions(token,user_id,csrf,expires) VALUES(?,?,?,?)').bind(await digest(token),user.id,csrf,now+43200000)];if(old)statements.push(env.DB.prepare('DELETE FROM sessions WHERE token=?').bind(await digest(old)));await env.DB.batch(statements);await audit(env.DB,username,'login','sesión');return json({username,csrf},200,{'Set-Cookie':sessionCookie(request,token)});
}
async function api(request,env){
 const url=new URL(request.url),path=url.pathname,method=request.method;
 if(!['GET','HEAD','OPTIONS'].includes(method)&&request.headers.get('Origin')!==url.origin)fail('La solicitud no viene de este sitio.',403);
 if(path==='/api/status'&&method==='GET'){
  if(env.DB)await initialize(env);
  return json({runtime:'cloudflare-pages',database:!!env.DB,images:!!env.MEDIA,videos:streamConfigured(env),missing:[...(!env.DB?['DB (base de datos D1)']:[]),...(!env.MEDIA?['MEDIA (bucket R2)']:[])]},env.DB?200:503);
 }
 await initialize(env);
 if(path==='/api/content'&&method==='GET')return json(await content(env.DB,true));
 if(path==='/api/login'&&method==='POST')return login(request,env);
 const session=await authorize(request,env);
 if(path==='/api/session'&&method==='GET')return json({username:session.username,csrf:session.csrf});
 if(path==='/api/logout'&&method==='POST'){await env.DB.prepare('DELETE FROM sessions WHERE token=?').bind(session.token).run();return json({ok:true},200,{'Set-Cookie':sessionCookie(request,'',true)});}
 if(path==='/api/password'&&method==='POST'){
  const value=await readJson(request),user=await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(session.user_id).first();
  if(typeof value.current!=='string'||!await checkPassword(value.current.slice(0,256),user.password))fail('La contraseña actual no es correcta.');
  if(typeof value.next!=='string'||value.next.length<8||value.next.length>128)fail('La contraseña nueva debe tener entre 8 y 128 caracteres.');
  await env.DB.batch([env.DB.prepare('UPDATE users SET password=? WHERE id=?').bind(await hashPassword(value.next),user.id),env.DB.prepare('DELETE FROM sessions WHERE user_id=? AND token<>?').bind(user.id,session.token)]);await audit(env.DB,session.username,'cambiar contraseña','cuenta');return json({ok:true});
 }
 if(path==='/api/admin/content'&&method==='GET'){
  const [value,media,activity]=await Promise.all([content(env.DB),env.DB.prepare('SELECT * FROM media ORDER BY created DESC').all(),env.DB.prepare('SELECT * FROM audit ORDER BY id DESC LIMIT 12').all()]);
  return json({...value,media:media.results,activity:activity.results,capabilities:{runtime:'cloudflare-pages',videoUpload:'stream',videoConfigured:streamConfigured(env),imageConfigured:!!env.MEDIA}});
 }
 if(path==='/api/admin/settings'&&method==='PUT'){
  const body=await readJson(request),value=validateSettings(body);const result=await env.DB.prepare('UPDATE settings SET payload=?,version=version+1 WHERE id=1 AND version=?').bind(JSON.stringify(value),body.version||0).run();
  if(!result.meta.changes)fail('Otra sesión cambió los datos de la empresa. Actualiza antes de guardar.',409);await audit(env.DB,session.username,'actualizar','empresa');return json(await settings(env.DB));
 }
 if(path==='/api/admin/media'&&method==='POST'){const result=await imageUpload(request,env);await audit(env.DB,session.username,'subir archivo',result.id);return json(result,201);}
 if(path==='/api/admin/video-upload'&&method==='POST')return json(await createVideoUpload(env,await readJson(request),url.origin),201);
 const video=path.match(/^\/api\/admin\/video-upload\/([a-f0-9-]{36})$/);if(video&&method==='GET')return json(await videoStatus(env,video[1]));
 const mediaMatch=path.match(/^\/api\/admin\/media\/([a-f0-9-]{36})$/);
 if(mediaMatch&&method==='DELETE'){
  const media=await env.DB.prepare('SELECT * FROM media WHERE id=?').bind(mediaMatch[1]).first();if(!media)fail('El archivo ya no existe.',404);
  const {results}=await env.DB.prepare('SELECT payload FROM records UNION ALL SELECT payload FROM settings').all();if(results.some(r=>r.payload.includes(media.url)||(media.poster&&r.payload.includes(media.poster))))fail('El archivo se usa en una publicación. Quítalo de ahí antes de eliminarlo.',409);
  if(media.stream_uid)await streamApi(env,'/'+encodeURIComponent(media.stream_uid),{method:'DELETE'});else {if(!env.MEDIA)fail('Falta conectar el bucket R2 MEDIA.',503);await env.MEDIA.delete(media.url.slice('/uploads/'.length));}
  await env.DB.prepare('DELETE FROM media WHERE id=?').bind(media.id).run();await audit(env.DB,session.username,'eliminar archivo',media.id);return json({ok:true});
 }
 const match=path.match(/^\/api\/admin\/(packages|events|albums|videos|posts)(?:\/([a-zA-Z0-9-]+))?$/);if(!match)fail('Ruta no encontrada.',404);
 const [,collection,id]=match;const body=await readJson(request);
 if(method==='DELETE'&&id){const result=await env.DB.prepare('DELETE FROM records WHERE collection=? AND id=? AND version=?').bind(collection,id,body.version||0).run();if(!result.meta.changes)fail('La publicación cambió o ya fue eliminada. Actualiza el panel.',409);await audit(env.DB,session.username,'eliminar',collection+'/'+id);return json({ok:true});}
 if((method==='POST'&&!id)||(method==='PUT'&&id)){
  const media=collection==='videos'?await env.DB.prepare("SELECT * FROM media WHERE url=? AND kind='video' AND state='ready'").bind(body.src||'').first():null;
  const value=validateRecord(collection,body,id,media,collection==='videos'?await list(env.DB,'videos'):[]),now=new Date().toISOString(),recordId=id||crypto.randomUUID();
  if(id){const result=await env.DB.prepare('UPDATE records SET payload=?,version=version+1,updated=? WHERE collection=? AND id=? AND version=?').bind(JSON.stringify(value),now,collection,id,body.version||0).run();if(!result.meta.changes)fail('Otra sesión cambió la publicación. Actualiza antes de guardar.',409);}else await env.DB.prepare('INSERT INTO records(collection,id,payload,updated) VALUES(?,?,?,?)').bind(collection,recordId,JSON.stringify(value),now).run();
  await audit(env.DB,session.username,id?'actualizar':'crear',collection+'/'+recordId);return json({...value,id:recordId,version:id?body.version+1:1,updated:now},id?200:201);
 }
 fail('Operación no disponible.',405);
}
const csp="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src 'self' blob: https:; connect-src 'self' https://upload.videodelivery.net https://*.videodelivery.net https://*.cloudflarestream.com; frame-src https://iframe.videodelivery.net https://*.cloudflarestream.com; font-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'; manifest-src 'self'; worker-src 'self'";
export default {
 async fetch(request,env){
  const url=new URL(request.url),path=url.pathname;let response;
  try{
   if(path==='/api'||path.startsWith('/api/'))response=await api(request,env);
   else if(path.startsWith('/uploads/'))response=await mediaResponse(request,env);
   else if(path==='/_worker.js'||path.startsWith('/_worker.js/')||/^\/(server|database|shared|cloudflare|scripts|var|personalizacion|node_modules|\.git)(\/|$)/.test(path)||/\.(sqlite|mjs|sql)$/.test(path)||path.startsWith('/.env'))response=new Response('Página no encontrada',{status:404});
   else {
    response=await env.ASSETS.fetch(request);
    if(env.DB&&response.headers.get('Content-Type')?.includes('text/html')&&!path.startsWith('/admin')){
     await initialize(env);const current=await settings(env.DB);let html=await response.text();
     html=html.replaceAll('Fiesta IDEA',escapeHtml(current.name)).replaceAll('/assets/img/logo-fiesta-idea.jpeg',escapeHtml(new URL(current.logo,url.origin).href));response=new Response(html,{status:response.status,headers:response.headers});response.headers.delete('ETag');response.headers.delete('Content-Length');response.headers.delete('Content-Encoding');response.headers.set('Cache-Control','no-cache');
    }
   }
  }catch(error){
   let status=error.status||500;if(String(error.message).includes('VIDEO_QUOTA'))status=400;
   if(status>=500)console.error('Cloudflare backend:',error.message);
   response=json({error:status===500?'No pudimos completar la operación en Cloudflare. Revisa los enlaces D1 y R2 y vuelve a intentarlo.':String(error.message).includes('VIDEO_QUOTA')?'El catálogo admite 10 videos y 50 minutos en total.':error.message},status);
  }
  const result=new Response(response.body,response);result.headers.set('X-Content-Type-Options','nosniff');result.headers.set('Referrer-Policy','same-origin');result.headers.set('X-Frame-Options','DENY');result.headers.set('Content-Security-Policy',csp);
  if(path.startsWith('/api')||path.startsWith('/admin')){result.headers.set('X-Robots-Tag','noindex, nofollow');result.headers.set('Cache-Control',path.endsWith('/sw.js')?'no-cache':'no-store');}
  return result;
 }
};

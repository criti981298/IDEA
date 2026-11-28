import express from 'express';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {unlink,readFile} from 'node:fs/promises';
import {randomUUID,randomBytes,timingSafeEqual} from 'node:crypto';
import {db,collections,settings,content,list,checkPassword,hashPassword,tokenHash,audit} from './store.mjs';
import {fail,validateRecord,validateSettings} from './validation.mjs';
import {upload,processUpload,uploadDirectory} from './media.mjs';

export const app=express();
const root=fileURLToPath(new URL('../',import.meta.url));
app.disable('x-powered-by');
if(process.env.TRUST_PROXY==='1')app.set('trust proxy',1);
app.use((req,res,next)=>{
 res.set({'X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','X-Frame-Options':'DENY','Permissions-Policy':'camera=(), microphone=(), geolocation=()','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src 'self' blob: https:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'; manifest-src 'self'; worker-src 'self'"});
 if(req.path.startsWith('/admin')||req.path.startsWith('/api'))res.set({'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow'});
 next();
});
app.use('/api',express.json({limit:'256kb'}));
app.use('/api',(req,res,next)=>{
 if(!['GET','HEAD','OPTIONS'].includes(req.method)){
  const expected=process.env.PUBLIC_URL?new URL(process.env.PUBLIC_URL).origin:`${req.protocol}://${req.get('host')}`;
  if(req.get('origin')!==expected)return res.status(403).json({error:'La solicitud no viene de este sitio.'});
 }
 next();
});
const cookieOptions=req=>({httpOnly:true,sameSite:'strict',secure:req.secure||process.env.COOKIE_SECURE==='1',path:'/api',maxAge:12*60*60*1000});
const cookieToken=req=>{const value=(req.get('cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('fiesta_session='));return value?.slice('fiesta_session='.length);};
function authorize(req,res,next){
 const token=cookieToken(req);const row=token&&db.prepare('SELECT sessions.*,users.username FROM sessions JOIN users ON users.id=sessions.user_id WHERE token=? AND expires>?').get(tokenHash(token),Date.now());
 if(!row)return res.status(401).json({error:'Inicia sesión para continuar.'});
 req.session=row;
 if(!['GET','HEAD'].includes(req.method)){const sent=Buffer.from(req.get('X-CSRF-Token')||'');const expected=Buffer.from(row.csrf);if(sent.length!==expected.length||!timingSafeEqual(sent,expected))return res.status(403).json({error:'La sesión cambió. Actualiza el panel e inténtalo de nuevo.'});}
 next();
}
app.get('/api/content',(req,res)=>res.json(content(true)));
app.post('/api/login',async(req,res)=>{
 const key=tokenHash((req.ip||'unknown')+':'+String(req.body.username||'').toLowerCase().slice(0,80)),now=Date.now();
 const attempt=db.prepare('SELECT * FROM attempts WHERE key=?').get(key);
 if(attempt&&attempt.expires>now&&attempt.count>=5)return res.status(429).json({error:'Demasiados intentos. Espera 15 minutos para volver a entrar.'});
 const user=db.prepare('SELECT * FROM users WHERE username=?').get(String(req.body.username||'').slice(0,80));
 const password=String(req.body.password||'');
 // Derivación también para usuarios inexistentes: evita una respuesta inmediata distinta.
 const valid=await checkPassword(password.slice(0,256),user?.password||db.prepare('SELECT password FROM users LIMIT 1').get().password);
 if(!user||!valid||password.length>256){db.prepare('INSERT INTO attempts(key,count,expires) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN expires<? THEN 1 ELSE count+1 END,expires=CASE WHEN expires<? THEN excluded.expires ELSE expires END').run(key,now+900_000,now,now);return res.status(401).json({error:'Usuario o contraseña incorrectos.'});}
 db.prepare('DELETE FROM attempts WHERE key=?').run(key);db.prepare('DELETE FROM sessions WHERE expires<?').run(now);
 const old=cookieToken(req);if(old)db.prepare('DELETE FROM sessions WHERE token=?').run(tokenHash(old));
 const token=randomBytes(32).toString('hex'),csrf=randomBytes(32).toString('hex');db.prepare('INSERT INTO sessions(token,user_id,csrf,expires) VALUES(?,?,?,?)').run(tokenHash(token),user.id,csrf,now+12*60*60*1000);
 res.cookie('fiesta_session',token,cookieOptions(req));audit(user.username,'login','sesión');res.json({username:user.username,csrf});
});
app.get('/api/session',authorize,(req,res)=>res.json({username:req.session.username,csrf:req.session.csrf}));
app.post('/api/logout',authorize,(req,res)=>{db.prepare('DELETE FROM sessions WHERE token=?').run(req.session.token);res.clearCookie('fiesta_session',{...cookieOptions(req),maxAge:undefined});res.json({ok:true});});
app.post('/api/password',authorize,async(req,res)=>{
 const user=db.prepare('SELECT * FROM users WHERE id=?').get(req.session.user_id);
 if(typeof req.body.current!=='string'||!await checkPassword(req.body.current.slice(0,256),user.password))fail('La contraseña actual no es correcta.');
 if(typeof req.body.next!=='string'||req.body.next.length<8||req.body.next.length>128)fail('La contraseña nueva debe tener entre 8 y 128 caracteres.');
 db.prepare('UPDATE users SET password=? WHERE id=?').run(await hashPassword(req.body.next),user.id);
 db.prepare('DELETE FROM sessions WHERE user_id=? AND token<>?').run(user.id,req.session.token);audit(user.username,'cambiar contraseña','cuenta');res.json({ok:true});
});
app.get('/api/admin/content',authorize,(req,res)=>res.json({...content(),media:db.prepare('SELECT * FROM media ORDER BY created DESC').all(),activity:db.prepare('SELECT * FROM audit ORDER BY id DESC LIMIT 12').all()}));
app.put('/api/admin/settings',authorize,(req,res)=>{
 const value=validateSettings(req.body),current=settings();if(req.body.version!==current.version)fail('Otra sesión cambió los datos de la empresa. Actualiza antes de guardar.',409);
 db.prepare('UPDATE settings SET payload=?,version=version+1 WHERE id=1').run(JSON.stringify(value));audit(req.session.username,'actualizar','empresa');res.json(settings());
});
app.post('/api/admin/media',authorize,upload,async(req,res)=>{const result=await processUpload(req.file);audit(req.session.username,'subir archivo',result.id);res.status(201).json(result);});
app.delete('/api/admin/media/:id',authorize,async(req,res)=>{
 const media=db.prepare('SELECT * FROM media WHERE id=?').get(req.params.id);if(!media)fail('El archivo ya no existe.',404);
 const texts=[...db.prepare('SELECT payload FROM records').all().map(r=>r.payload),JSON.stringify(settings())];
 if(texts.some(s=>s.includes(media.url)||(media.poster&&s.includes(media.poster))))fail('El archivo se usa en una publicación. Cámbialo o elimina esa publicación antes de borrarlo.',409);
 for(const url of [media.url,media.poster].filter(Boolean))await unlink(path.join(uploadDirectory,path.basename(url))).catch(e=>{if(e.code!=='ENOENT')throw e;});
 db.prepare('DELETE FROM media WHERE id=?').run(media.id);audit(req.session.username,'eliminar archivo',media.id);res.json({ok:true});
});
app.post('/api/admin/:collection',authorize,(req,res)=>{
 const c=req.params.collection;if(!collections.includes(c))fail('Apartado no encontrado.',404);
 const id=randomUUID(),value=validateRecord(c,req.body,id),now=new Date().toISOString();db.prepare('INSERT INTO records(collection,id,payload,updated) VALUES(?,?,?,?)').run(c,id,JSON.stringify(value),now);audit(req.session.username,'crear',c+'/'+id);res.status(201).json({...value,id,version:1,updated:now});
});
app.put('/api/admin/:collection/:id',authorize,(req,res)=>{
 const {collection:c,id}=req.params;if(!collections.includes(c))fail('Apartado no encontrado.',404);
 const record=db.prepare('SELECT * FROM records WHERE collection=? AND id=?').get(c,id);if(!record)fail('La publicación ya no existe.',404);
 if(req.body.version!==record.version)fail('Otra sesión modificó esta publicación. Actualiza antes de guardar.',409);
 const value=validateRecord(c,req.body,id),now=new Date().toISOString();db.prepare('UPDATE records SET payload=?,version=version+1,updated=? WHERE collection=? AND id=?').run(JSON.stringify(value),now,c,id);audit(req.session.username,'actualizar',c+'/'+id);res.json({...value,id,version:record.version+1,updated:now});
});
app.delete('/api/admin/:collection/:id',authorize,(req,res)=>{
 const {collection:c,id}=req.params;if(!collections.includes(c))fail('Apartado no encontrado.',404);
 const record=db.prepare('SELECT version FROM records WHERE collection=? AND id=?').get(c,id);if(!record)fail('La publicación ya no existe.',404);
 if(req.body.version!==record.version)fail('Esta publicación cambió. Actualiza antes de eliminarla.',409);
 db.prepare('DELETE FROM records WHERE collection=? AND id=?').run(c,id);audit(req.session.username,'eliminar',c+'/'+id);res.json({ok:true});
});
app.use('/api',(req,res)=>res.status(404).json({error:'Ruta no encontrada.'}));
app.use('/uploads',express.static(uploadDirectory,{dotfiles:'deny',index:false,maxAge:'1d',setHeaders:res=>res.set('Content-Disposition','inline')}));
app.use('/assets',express.static(path.join(root,'assets'),{dotfiles:'deny',index:false}));
app.use('/admin',express.static(path.join(root,'admin'),{dotfiles:'deny',setHeaders:res=>res.set('Cache-Control','no-cache')}));
app.get('/manifest.webmanifest',(req,res)=>res.redirect(302,'/admin/manifest.webmanifest'));
const htmlEscape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function sendPublic(req,res,page,status=200){
 const current=settings();
 const origin=process.env.PUBLIC_URL||`${req.protocol}://${req.get('host')}`;
 const logo=new URL(current.logo,origin).href;
 let html=await readFile(path.join(root,page+'.html'),'utf8');
 html=html.replaceAll('Fiesta IDEA',htmlEscape(current.name)).replaceAll('/assets/img/logo-fiesta-idea.jpeg',htmlEscape(logo));
 if(page==='index')html=html.replace(/(<meta (?:name="description"|property="og:description") content=")[^"]*(">)/g,(_,start,end)=>start+htmlEscape(current.heroDescription||'Celebraciones a tu medida.')+end);
 res.status(status).set('Cache-Control','no-cache').type('html').send(html);
}
app.get('/',(req,res)=>sendPublic(req,res,'index'));
const pages=['index','nosotros','servicios','eventos','galeria','videos','promociones','contacto','404'];
for(const page of pages)app.get('/'+page+'.html',(req,res)=>sendPublic(req,res,page));
app.use((req,res)=>sendPublic(req,res,'404',404));
app.use((error,req,res,next)=>{if(res.headersSent)return next(error);const status=error.status||(error.code==='LIMIT_FILE_SIZE'?413:error.name==='MulterError'?400:500);if(status>=500)console.error(error);res.status(status).json({error:error.code==='LIMIT_FILE_SIZE'?'El archivo supera el límite de 200 MB.':status>=500?'No pudimos completar la operación. Inténtalo nuevamente.':error.message||'Revisa los datos enviados.'});});

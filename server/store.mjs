import {DatabaseSync} from 'node:sqlite';
import {mkdir,readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes,scrypt,timingSafeEqual,createHash} from 'node:crypto';
import {promisify} from 'node:util';
import * as initial from '../assets/js/data.js';
import {config} from '../assets/js/config.js';

const derive=promisify(scrypt);
export const collections=['packages','events','albums','videos','posts'];
export const dataDirectory=path.resolve(process.env.DATA_DIR||fileURLToPath(new URL('../var/',import.meta.url)));
await mkdir(dataDirectory,{recursive:true});
export const db=new DatabaseSync(path.join(dataDirectory,'fiesta.sqlite'));
db.exec(await readFile(new URL('../database/schema.sql',import.meta.url),'utf8'));
export async function hashPassword(value){const salt=randomBytes(16).toString('hex');return salt+':'+Buffer.from(await derive(value,salt,64)).toString('hex');}
export async function checkPassword(value,stored){const [salt,digest]=stored.split(':');const actual=await derive(value,salt,64);return timingSafeEqual(Buffer.from(digest,'hex'),actual);}
export const tokenHash=value=>createHash('sha256').update(value).digest('hex');
if(!db.prepare('SELECT id FROM users LIMIT 1').get())db.prepare('INSERT INTO users(username,password) VALUES(?,?)').run('admin',await hashPassword(process.env.INITIAL_ADMIN_PASSWORD||'12345'));
if(!db.prepare('SELECT id FROM settings WHERE id=1').get()){
 db.exec('BEGIN');
 try{
  db.prepare('INSERT INTO settings(id,payload) VALUES(1,?)').run(JSON.stringify({...config,heroTitle:'Su día especial.\nTu sonrisa.',heroHighlight:'Nuestra magia.',heroDescription:'Creamos fiestas infantiles llenas de color, imaginación y alegría. Para que tú también disfrutes de cada momento.',story:'Fiesta IDEA nace de una idea sencilla: que las familias disfruten juntas y que cada celebración refleje la imaginación de sus peques.'}));
  for(const collection of collections)for(const [position,item] of initial[collection].entries())db.prepare('INSERT INTO records(collection,id,payload,updated) VALUES(?,?,?,?)').run(collection,item.id,JSON.stringify({...item,published:true,position}),new Date().toISOString());
  db.exec('COMMIT');
 }catch(error){db.exec('ROLLBACK');throw error;}
}
export function list(collection,publicOnly=false){return db.prepare('SELECT * FROM records WHERE collection=? ORDER BY json_extract(payload,\'$.position\'),updated DESC').all(collection).map(row=>({...JSON.parse(row.payload),id:row.id,version:row.version,updated:row.updated})).filter(item=>!publicOnly||item.published);}
export function settings(){const row=db.prepare('SELECT * FROM settings WHERE id=1').get();return {...config,heroImage:initial.photos.hero,featureImage:initial.photos.table,...JSON.parse(row.payload),version:row.version};}
export function content(publicOnly=false){return {...Object.fromEntries(collections.map(c=>[c,list(c,publicOnly)])),settings:settings()};}
export function audit(username,action,target){db.prepare('INSERT INTO audit(username,action,target,created) VALUES(?,?,?,?)').run(username,action,target,new Date().toISOString());}

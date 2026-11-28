import * as initial from '../assets/js/data.js';
import {config} from '../assets/js/config.js';
import {hashPassword} from './security.js';
export const collections=['packages','events','albums','videos','posts'];
export const schema=[
 'CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,username TEXT UNIQUE NOT NULL,password TEXT NOT NULL)',
 'CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id INTEGER REFERENCES users(id),csrf TEXT NOT NULL,expires INTEGER NOT NULL)',
 'CREATE TABLE IF NOT EXISTS records(collection TEXT NOT NULL,id TEXT NOT NULL,payload TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,updated TEXT NOT NULL,PRIMARY KEY(collection,id))',
 'CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY CHECK(id=1),payload TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1)',
 "CREATE TABLE IF NOT EXISTS media(id TEXT PRIMARY KEY,url TEXT UNIQUE NOT NULL,poster TEXT,kind TEXT NOT NULL,minutes REAL NOT NULL DEFAULT 0,bytes INTEGER NOT NULL,created TEXT NOT NULL,stream_uid TEXT,state TEXT NOT NULL DEFAULT 'ready')",
 'CREATE TABLE IF NOT EXISTS attempts(key TEXT PRIMARY KEY,count INTEGER NOT NULL,expires INTEGER NOT NULL)',
 'CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY,username TEXT NOT NULL,action TEXT NOT NULL,target TEXT NOT NULL,created TEXT NOT NULL)',
 `CREATE TRIGGER IF NOT EXISTS video_quota_insert BEFORE INSERT ON records WHEN NEW.collection='videos' BEGIN SELECT CASE WHEN (SELECT COUNT(*) FROM records WHERE collection='videos')>=10 OR COALESCE((SELECT SUM(json_extract(payload,'$.minutes')) FROM records WHERE collection='videos'),0)+json_extract(NEW.payload,'$.minutes')>50.0001 THEN RAISE(ABORT,'VIDEO_QUOTA') END; END`,
 `CREATE TRIGGER IF NOT EXISTS video_quota_update BEFORE UPDATE ON records WHEN NEW.collection='videos' BEGIN SELECT CASE WHEN (SELECT COUNT(*) FROM records WHERE collection='videos' AND id<>NEW.id)>=10 OR COALESCE((SELECT SUM(json_extract(payload,'$.minutes')) FROM records WHERE collection='videos' AND id<>NEW.id),0)+json_extract(NEW.payload,'$.minutes')>50.0001 THEN RAISE(ABORT,'VIDEO_QUOTA') END; END`,
];
const initialized=new WeakMap();
export async function initialize(env){
 if(!env.DB){const error=new Error('Falta conectar la base de datos D1 con el nombre de enlace DB en Cloudflare Pages.');error.status=503;throw error;}
 if(initialized.has(env.DB))return initialized.get(env.DB);
 const work=(async()=>{
  await env.DB.batch(schema.map(sql=>env.DB.prepare(sql)));
  if(!await env.DB.prepare('SELECT id FROM users LIMIT 1').first())await env.DB.prepare('INSERT OR IGNORE INTO users(username,password) VALUES(?,?)').bind('admin',await hashPassword(env.INITIAL_ADMIN_PASSWORD||'12345')).run();
  if(!await env.DB.prepare('SELECT id FROM settings WHERE id=1').first()){
   const settings={...config,heroImage:initial.photos.hero,featureImage:initial.photos.table,heroTitle:'Su día especial.\nTu sonrisa.',heroHighlight:'Nuestra magia.',heroDescription:'Creamos fiestas infantiles llenas de color, imaginación y alegría. Para que tú también disfrutes de cada momento.',story:'Fiesta IDEA nace de una idea sencilla: que las familias disfruten juntas y que cada celebración refleje la imaginación de sus peques.'};
   const statements=[env.DB.prepare('INSERT OR IGNORE INTO settings(id,payload) VALUES(1,?)').bind(JSON.stringify(settings))];
   for(const c of collections)for(const [position,item] of initial[c].entries())statements.push(env.DB.prepare('INSERT OR IGNORE INTO records(collection,id,payload,updated) VALUES(?,?,?,?)').bind(c,item.id,JSON.stringify({...item,published:true,position}),new Date().toISOString()));
   await env.DB.batch(statements);
  }
 })();initialized.set(env.DB,work);
 try{await work;}catch(error){initialized.delete(env.DB);throw error;}
}
export async function list(db,c,publicOnly=false){const {results}=await db.prepare("SELECT * FROM records WHERE collection=? ORDER BY json_extract(payload,'$.position'),updated DESC").bind(c).all();return results.map(row=>({...JSON.parse(row.payload),id:row.id,version:row.version,updated:row.updated})).filter(v=>!publicOnly||v.published);}
export async function settings(db){const row=await db.prepare('SELECT * FROM settings WHERE id=1').first();return {...JSON.parse(row.payload),version:row.version};}
export async function content(db,publicOnly=false){const items=await Promise.all(collections.map(async c=>[c,await list(db,c,publicOnly)]));return {...Object.fromEntries(items),settings:await settings(db)};}
export async function audit(db,username,action,target){await db.prepare('INSERT INTO audit(username,action,target,created) VALUES(?,?,?,?)').bind(username,action,target,new Date().toISOString()).run();}

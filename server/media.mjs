import multer from 'multer';
import sharp from 'sharp';
import ffmpeg from 'ffmpeg-static';
import ffprobe from 'ffprobe-static';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdir,unlink,stat} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import path from 'node:path';
import {db,dataDirectory} from './store.mjs';
import {fail} from './validation.mjs';
const exec=promisify(execFile);
export const uploadDirectory=path.join(dataDirectory,'uploads');
const tempDirectory=path.join(dataDirectory,'tmp');
await mkdir(uploadDirectory,{recursive:true});await mkdir(tempDirectory,{recursive:true});
export const upload=multer({dest:tempDirectory,limits:{fileSize:200*1024*1024,files:1,fields:2,parts:3},fileFilter(req,file,cb){const valid=/^image\/(jpeg|png|webp|avif|gif|heic|heif)$/.test(file.mimetype)||/^video\/(mp4|webm|quicktime|x-m4v)$/.test(file.mimetype);cb(valid?null:Object.assign(new Error('Formato no compatible. Usa JPG, PNG, WebP o un video MP4, MOV o WebM.'),{status:400}),valid);}}).single('file');
let processing=false;
export async function processUpload(file){
 if(!file)fail('Selecciona un archivo.');
 const id=randomUUID(),isVideo=file.mimetype.startsWith('video/'),output=path.join(uploadDirectory,id+(isVideo?'.mp4':'.jpg')),poster=path.join(uploadDirectory,id+'-poster.jpg');
 try{
  if(isVideo&&processing)fail('Hay otro video procesándose. Espera un momento e inténtalo de nuevo.',409);
  if(!isVideo){
   if(file.size>12*1024*1024)fail('Cada imagen puede pesar hasta 12 MB.');
   await sharp(file.path,{limitInputPixels:50_000_000}).rotate().resize({width:2000,height:2000,fit:'inside',withoutEnlargement:true}).flatten({background:'#fff'}).jpeg({quality:86}).toFile(output);
   const bytes=(await stat(output)).size,url='/uploads/'+id+'.jpg';db.prepare('INSERT INTO media(id,url,kind,bytes,created) VALUES(?,?,\'image\',?,?)').run(id,url,bytes,new Date().toISOString());return {id,url,kind:'image',bytes};
  }
  processing=true;
  try{
   const {stdout}=await exec(process.env.FFPROBE_PATH||ffprobe.path,['-v','error','-show_format','-show_streams','-of','json',file.path],{timeout:30_000,maxBuffer:2*1024*1024});
   const info=JSON.parse(stdout),seconds=Number(info.format?.duration);
   if(!info.streams?.some(s=>s.codec_type==='video')||!Number.isFinite(seconds)||seconds<=0||seconds>3000)fail('El archivo debe ser un video válido de hasta 50 minutos.');
   const binary=process.env.FFMPEG_PATH||ffmpeg;
   await exec(binary,['-y','-i',file.path,'-map','0:v:0','-map','0:a:0?','-vf','scale=1280:1280:force_original_aspect_ratio=decrease:force_divisible_by=2','-c:v','libx264','-preset','veryfast','-crf','25','-pix_fmt','yuv420p','-c:a','aac','-b:a','128k','-movflags','+faststart','-map_metadata','-1',output],{timeout:900_000,maxBuffer:8*1024*1024,windowsHide:true});
   await exec(binary,['-y','-i',output,'-frames:v','1','-vf','scale=1000:-2',poster],{timeout:30_000,maxBuffer:2*1024*1024,windowsHide:true});
   const bytes=(await stat(output)).size,url='/uploads/'+id+'.mp4',posterUrl='/uploads/'+id+'-poster.jpg',minutes=seconds/60;
   db.prepare('INSERT INTO media(id,url,poster,kind,minutes,bytes,created) VALUES(?,?,?,\'video\',?,?,?)').run(id,url,posterUrl,minutes,bytes,new Date().toISOString());return {id,url,poster:posterUrl,kind:'video',minutes,bytes};
  }finally{processing=false;}
 }catch(error){await Promise.allSettled([unlink(output),unlink(poster)]);if(error.status)throw error;fail(isVideo?'No pudimos procesar el video. Revisa el formato o prueba con otro archivo.':'No pudimos leer la imagen. Prueba con una fotografía JPG o PNG.');}
 finally{await unlink(file.path).catch(()=>{});}
}

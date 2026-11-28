import {fail} from '../shared/validation.js';
export const streamConfigured=env=>Boolean(env.CLOUDFLARE_ACCOUNT_ID&&env.CLOUDFLARE_STREAM_TOKEN);
export async function streamApi(env,path,options={}){
 if(!streamConfigured(env))fail('Falta activar Stream y configurar CLOUDFLARE_ACCOUNT_ID y CLOUDFLARE_STREAM_TOKEN para subir videos.',503);
 const response=await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(env.CLOUDFLARE_ACCOUNT_ID)}/stream${path}`,{...options,headers:{Authorization:`Bearer ${env.CLOUDFLARE_STREAM_TOKEN}`,'Content-Type':'application/json'}});
 if(options.method==='DELETE'&&(response.status===404||response.status===204))return null;
 const body=await response.json();if(!response.ok||body.success===false)fail('Cloudflare Stream no pudo completar la operación. Revisa los permisos del token y la disponibilidad del servicio.',502);return body.result;
}
export async function imageUpload(request,env){
 if(!env.MEDIA)fail('Falta conectar el bucket R2 con el nombre de enlace MEDIA para guardar imágenes.',503);
 const length=Number(request.headers.get('content-length'));if(length>13*1024*1024)fail('Cada imagen admite hasta 12 MB.',413);
 const reader=request.body?.getReader();if(!reader)fail('Selecciona una imagen.');const chunks=[];let size=0;
 while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>13*1024*1024){await reader.cancel();fail('Cada imagen admite hasta 12 MB.',413);}chunks.push(value);}
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
 const parsed=await new Request(request.url,{method:'POST',headers:{'Content-Type':request.headers.get('content-type')||''},body:bytes}).formData();const file=parsed.get('file');
 if(!file||typeof file.arrayBuffer!=='function'||!file.size)fail('Selecciona una imagen.');if(file.size>12*1024*1024)fail('Cada imagen admite hasta 12 MB.',413);
 const buffer=await file.arrayBuffer(),head=new Uint8Array(buffer);let type,ext;
 if(head[0]===255&&head[1]===216&&head[2]===255){type='image/jpeg';ext='jpg';}
 else if(head.length>24&&head[0]===137&&String.fromCharCode(...head.slice(1,4))==='PNG'){type='image/png';ext='png';}
 else if(String.fromCharCode(...head.slice(0,4))==='RIFF'&&String.fromCharCode(...head.slice(8,12))==='WEBP'){type='image/webp';ext='webp';}
 else fail('Usa una fotografía JPG, PNG o WebP. Los videos se suben directamente a Stream.');
 const id=crypto.randomUUID(),key=id+'.'+ext,url='/uploads/'+key;await env.MEDIA.put(key,buffer,{httpMetadata:{contentType:type,cacheControl:'public, max-age=86400'}});
 try{await env.DB.prepare("INSERT INTO media(id,url,kind,bytes,created,state) VALUES(?,?,'image',?,?,'ready')").bind(id,url,file.size,new Date().toISOString()).run();}catch(error){await env.MEDIA.delete(key);throw error;}return {id,url,kind:'image',bytes:file.size};
}
export async function createVideoUpload(env,value,origin){
 if(!Number.isFinite(value.size)||value.size<=0||value.size>200*1024*1024)fail('Elige un video de hasta 200 MB.');
 if(!Number.isFinite(value.seconds)||value.seconds<=0||value.seconds>3000)fail('El video debe durar como máximo 50 minutos.');
 const count=await env.DB.prepare("SELECT COUNT(*) AS n FROM media WHERE kind='video'").first();if(count.n>=20)fail('Limpia los videos que ya no uses en Archivos antes de subir más.');
 const result=await streamApi(env,'/direct_upload',{method:'POST',body:JSON.stringify({maxDurationSeconds:Math.min(3000,Math.ceil(value.seconds)+5),expiry:new Date(Date.now()+30*60*1000).toISOString(),meta:{name:String(value.name||'Video').slice(0,180)},requireSignedURLs:false,allowedOrigins:[new URL(origin).hostname]})});
 if(!/^[a-f0-9]{32}$/.test(result.uid)||!/^https:\/\//.test(result.uploadURL))fail('Stream devolvió un identificador no válido.',502);
 const id=crypto.randomUUID();await env.DB.prepare("INSERT INTO media(id,url,kind,bytes,created,stream_uid,state) VALUES(?,?,'video',?,?,?,'uploading')").bind(id,'stream:'+result.uid,value.size,new Date().toISOString(),result.uid).run();return {id,uid:result.uid,uploadURL:result.uploadURL};
}
export async function videoStatus(env,id){
 const media=await env.DB.prepare("SELECT * FROM media WHERE id=? AND kind='video'").bind(id).first();if(!media)fail('No se encontró el video.',404);if(media.state==='ready')return media;
 const result=await streamApi(env,'/'+encodeURIComponent(media.stream_uid));
 if(result.status?.state==='error'){await env.DB.prepare("UPDATE media SET state='error' WHERE id=?").bind(id).run();fail('Stream no pudo procesar este archivo. Elimínalo en Archivos y prueba con otro video.');}
 if(!result.readyToStream)return {...media,state:'processing'};
 const seconds=Number(result.duration);if(!Number.isFinite(seconds)||seconds<=0||seconds>3000)fail('La duración verificada excede los 50 minutos o no está disponible.');
 const url=result.playback?.hls,poster=result.thumbnail;if(!url?.startsWith('https://')||!poster?.startsWith('https://'))fail('Stream todavía está preparando la reproducción. Inténtalo de nuevo.',409);
 await env.DB.prepare("UPDATE media SET url=?,poster=?,minutes=?,state='ready' WHERE id=?").bind(url,poster,seconds/60,id).run();return {...media,url,poster,minutes:seconds/60,state:'ready'};
}
export async function mediaResponse(request,env){
 if(!env.MEDIA)return new Response('Almacenamiento no configurado',{status:503});
 const key=new URL(request.url).pathname.slice('/uploads/'.length);if(!/^[a-f0-9-]{36}\.(jpg|png|webp)$/.test(key))return new Response('Archivo no encontrado',{status:404});
 const object=await env.MEDIA.get(key);if(!object)return new Response('Archivo no encontrado',{status:404});const headers=new Headers({'X-Content-Type-Options':'nosniff'});object.writeHttpMetadata(headers);headers.set('ETag',object.httpEtag);return new Response(request.method==='HEAD'?null:object.body,{headers});
}

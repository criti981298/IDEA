import {db,list} from './store.mjs';
export function fail(message,status=400){const error=new Error(message);error.status=status;throw error;}
const text=(v,label,max=180,required=true)=>{if(typeof v!=='string'||v.length>max||(required&&!v.trim()))fail(`${label}: revisa este campo.`);return v.trim();};
export function mediaUrl(value,label='Imagen',required=true){if(!value&&!required)return '';const v=text(value,label,2000,required);if(/^\/assets\/img\/[a-zA-Z0-9._/-]+$/.test(v)||/^\/uploads\/[a-f0-9-]{36}(?:-poster)?\.jpg$/.test(v))return v;try{if(new URL(v).protocol==='https:')return v;}catch{}fail(`${label}: usa una imagen subida o una URL HTTPS.`);}
const choice=(v,values,label)=>{if(!values.includes(v))fail(`${label}: elige una opción válida.`);return v;};
const common=(v)=>({published:v.published===true,position:Number.isInteger(v.position)&&Math.abs(v.position)<100000?v.position:0});
export function validateRecord(collection,v,id){
 const result=common(v);
 if(['packages','events','albums'].includes(collection))result.name=text(v.name,'Nombre');else result.title=text(v.title,'Título');
 if(collection==='packages')Object.assign(result,{tag:text(v.tag,'Nombre del paquete'),category:choice(v.category,['Decoración','Animación','Experiencia completa'],'Categoría'),image:mediaUrl(v.image),description:text(v.description,'Descripción',2000),includes:(Array.isArray(v.includes)?v.includes:[]).map(x=>text(x,'Incluye',250)),featured:v.featured===true,price:text(v.price||'','Precio',100,false)});
 if(collection==='packages'&&!result.includes.length)fail('Agrega al menos un elemento a lo que incluye el paquete.');
 if(collection==='events'){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(v.date)||isNaN(Date.parse(v.date))||new Date(v.date).toISOString().slice(0,10)!==v.date)fail('Revisa la fecha del evento.');
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(v.time)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(v.end)||v.end<=v.time)fail('El horario de fin debe ser posterior al de inicio.');
  Object.assign(result,{category:choice(v.category,['Shows','Talleres','Especiales'],'Categoría'),date:v.date,time:v.time,end:v.end,location:text(v.location,'Lugar',300),image:mediaUrl(v.image),description:text(v.description,'Descripción',5000),status:choice(v.status,['Próximamente','Confirmado','Cancelado','Pospuesto','Finalizado'],'Estado')});
 }
 if(collection==='albums'){
  if(!Array.isArray(v.images)||!v.images.length||v.images.length>60)fail('El álbum debe tener de 1 a 60 fotografías.');
  const images=[...new Set(v.images.map(x=>mediaUrl(x)))];Object.assign(result,{category:choice(v.category,['Cumpleaños','Decoración'],'Categoría'),images,image:images.includes(v.image)?v.image:images[0]});
 }
 if(collection==='posts')Object.assign(result,{category:choice(v.category,['Consejos','Novedades','Promociones'],'Categoría'),image:mediaUrl(v.image),excerpt:text(v.excerpt,'Resumen',600),body:text(v.body,'Contenido',12000)});
 if(collection==='videos'){
  const media=db.prepare('SELECT * FROM media WHERE url=? AND kind=\'video\'').get(v.src);
  if(!media)fail('Sube un video desde el dispositivo para verificar su duración.');
  const other=list('videos').filter(x=>x.id!==id);
  if(other.length>=10||other.reduce((sum,x)=>sum+x.minutes,0)+media.minutes>50+0.0001)fail('El catálogo admite 10 videos y 50 minutos en total.');
  Object.assign(result,{category:text(v.category||'Celebraciones','Categoría',80),description:text(v.description||'','Descripción del video',5000,false),src:media.url,poster:mediaUrl(v.poster||media.poster,'Portada'),minutes:media.minutes});
 }
 return result;
}
export function validateSettings(v){
 const result={};
 for(const [key,label,max,required] of [['name','Nombre de la empresa',100,true],['whatsapp','WhatsApp',20,false],['phone','Teléfono',40,false],['email','Correo',180,false],['city','Ciudad',160,false],['address','Dirección',400,false],['hours','Horario',180,false],['instagram','Instagram',1000,false],['heroTitle','Título del inicio',180,true],['heroHighlight','Texto destacado',100,true],['heroDescription','Descripción de inicio',1000,true],['story','Historia de la empresa',5000,true]])result[key]=text(v[key]||'',label,max,required);
 if(result.whatsapp&&!/^\d{10,15}$/.test(result.whatsapp))fail('WhatsApp debe incluir código de país y solo dígitos.');
 if(result.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result.email))fail('Revisa el correo electrónico.');
 if(result.instagram){try{if(new URL(result.instagram).protocol!=='https:')fail('La red social debe usar HTTPS.');}catch{fail('Revisa la URL de la red social.');}}
 return {...result,logo:mediaUrl(v.logo,'Logo'),heroImage:mediaUrl(v.heroImage,'Fotografía principal'),featureImage:mediaUrl(v.featureImage,'Fotografía de presentación'),demo:v.demo===true};
}

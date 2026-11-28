const encode=new TextEncoder();
const hex=bytes=>[...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,'0')).join('');
export const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
export const digest=async value=>hex(await crypto.subtle.digest('SHA-256',encode.encode(value)));
async function derive(value,salt){const key=await crypto.subtle.importKey('raw',encode.encode(value),'PBKDF2',false,['deriveBits']);return hex(await crypto.subtle.deriveBits({name:'PBKDF2',salt:encode.encode(salt),iterations:100000,hash:'SHA-256'},key,256));}
export async function hashPassword(value){const salt=random();return `pbkdf2:${salt}:${await derive(value,salt)}`;}
export async function checkPassword(value,stored){const [,salt,hash]=stored.split(':');const actual=await derive(value,salt);let diff=actual.length^hash.length;for(let i=0;i<actual.length;i++)diff|=actual.charCodeAt(i)^hash.charCodeAt(i);return diff===0;}
export const cookieToken=request=>(request.headers.get('cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('fiesta_session='))?.slice(15);
export function sessionCookie(request,token,clear=false){const secure=new URL(request.url).protocol==='https:'?'; Secure':'';return `fiesta_session=${token}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${clear?0:43200}${secure}`;}
export const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

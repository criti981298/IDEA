// Solo contenido publicado. Las credenciales y las rutas de escritura viven en el servidor.
export async function getPublicContent(){
 try{
  const response=await fetch('/api/content',{cache:'no-store',credentials:'omit',headers:{Accept:'application/json'}});
  if(!response.ok)return null;
  const type=response.headers.get('content-type')||'';
  if(!type.includes('application/json'))return null;
  return await response.json();
 }catch{return null;}
}

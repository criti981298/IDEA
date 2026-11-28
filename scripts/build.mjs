import {cp,mkdir,rm,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {build} from 'esbuild';
const root=fileURLToPath(new URL('../',import.meta.url)),output=path.resolve(root,'dist');
// Solo se limpia la salida generada dentro de este proyecto; nunca datos persistentes.
if(path.relative(root,output)!=='dist')throw new Error('Directorio de salida no válido.');
console.log('Preparando la salida generada:',output);
await rm(output,{recursive:true,force:true});await mkdir(output,{recursive:true});
for(const file of ['index.html','nosotros.html','servicios.html','eventos.html','galeria.html','videos.html','promociones.html','contacto.html','404.html','_headers','assets','admin','manifest.webmanifest'])await cp(path.join(root,file),path.join(output,file),{recursive:true});
await build({entryPoints:[path.join(root,'cloudflare/worker.js')],outfile:path.join(output,'_worker.js'),bundle:true,format:'esm',platform:'browser',target:'es2022',legalComments:'none'});
await writeFile(path.join(output,'_routes.json'),JSON.stringify({version:1,include:['/*'],exclude:['/assets/*']},null,2));
console.log('Cloudflare Pages preparado: dist/. Conecta los enlaces DB (D1) y MEDIA (R2) en el panel de Cloudflare.');

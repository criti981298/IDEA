import {cp,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root=new URL('../',import.meta.url),output=new URL('../dist-node/',import.meta.url);
await mkdir(output,{recursive:true});
for(const file of ['index.html','nosotros.html','servicios.html','eventos.html','galeria.html','videos.html','promociones.html','contacto.html','404.html','_headers','assets','admin','server','shared','database','manifest.webmanifest','package.json','package-lock.json','.env.example','README.md']){
 await cp(new URL(file,root),new URL(file,output),{recursive:true});
}
await mkdir(new URL('scripts/',output),{recursive:true});
await cp(new URL('scripts/serve.mjs',root),new URL('scripts/serve.mjs',output));
console.log(`Web + panel + servidor preparados en ${fileURLToPath(output)}. Requiere Node.js 24 y almacenamiento persistente; ejecutar npm ci --omit=dev y npm start.`);

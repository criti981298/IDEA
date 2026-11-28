import {cp,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root=new URL('../',import.meta.url),output=new URL('../dist/',import.meta.url);
await mkdir(output,{recursive:true});
for(const file of ['index.html','nosotros.html','servicios.html','eventos.html','galeria.html','videos.html','promociones.html','contacto.html','404.html','_headers','assets']){
  await cp(new URL(file,root),new URL(file,output),{recursive:true});
}
console.log(`Página pública preparada en ${fileURLToPath(output)}`);

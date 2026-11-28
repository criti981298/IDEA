import {app} from '../server/app.mjs';
const port=Number(process.env.PORT)||4173;
export const server=app.listen(port,process.env.HOST||'127.0.0.1',()=>console.log(`Fiesta IDEA: http://localhost:${port} · Panel: http://localhost:${port}/admin/`));
server.requestTimeout=900_000;

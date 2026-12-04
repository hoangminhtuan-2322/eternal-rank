import {fileURLToPath} from 'node:url';
import {buildApp} from './app.ts';
import {openDb} from './db.ts';
const origin=process.env.CLIENT_ORIGIN||process.env.RENDER_EXTERNAL_URL||'http://localhost:5173';
const clientRoot=process.env.ER_SERVE_CLIENT==='1'?fileURLToPath(new URL('../../client/dist/',import.meta.url)):undefined;
const secure=process.env.NODE_ENV==='production';
if(secure&&!origin.startsWith('https://'))throw Error('HTTPS required in production');
const db=process.env.DATABASE_URL?openDb(process.env.DATABASE_URL):undefined;
const app=await buildApp({db,origin,secure,logger:true,clientRoot});
if(db){db.on('error',()=>app.log.error('Idle database connection error'));app.addHook('onClose',async()=>db.end());}
const port=Number(process.env.PORT??3001);
if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid PORT');
await app.listen({port,host:'0.0.0.0'});
for(const signal of ['SIGINT','SIGTERM'] as const)process.once(signal,()=>{void app.close().catch(()=>{process.exitCode=1;});});

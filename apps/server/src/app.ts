import Fastify,{LogController} from 'fastify';
import cors from '@fastify/cors';
import {health} from './health.ts';
import {installAccounts} from './accounts.ts';
import {installBetaClient} from './beta-client.ts';
import {schemaVersion} from './migrate.ts';
import {DB_POOL_MAX,type Db} from './db.ts';
import {createReadiness,canProbePool} from './readiness.ts';
export async function buildApp(options:{db?:Db;origin?:string;secure?:boolean;logger?:boolean;clientRoot?:string}={}){
 const origin=options.origin||'http://localhost:5173';
 if(new URL(origin).origin!==origin)throw Error('CLIENT_ORIGIN must be an exact origin');
 const app=Fastify({
  logger:options.logger??false,
  logController:new LogController({disableRequestLogging:true}),
  bodyLimit:16384,
  requestTimeout:30000
 });
 app.addHook('onRequest',async(_req,reply)=>{
  reply.header('Cache-Control','no-store')
   .header('X-Content-Type-Options','nosniff')
   .header('Content-Security-Policy',"default-src 'none'; frame-ancestors 'none'")
   .header('X-Frame-Options','DENY')
   .header('Referrer-Policy','no-referrer');
  if(options.secure)reply.header('Strict-Transport-Security','max-age=31536000');
 });
 app.addHook('onResponse',async(req,reply)=>{
  req.log.info({
   method:req.method,
   route:req.is404?'not-found':req.routeOptions.url,
   statusCode:reply.statusCode,
   responseTime:reply.elapsedTime
  },'Request completed');
 });
 await app.register(cors,{origin,credentials:true,methods:['GET','POST','OPTIONS']});
 app.get('/health',async()=>health(!!options.db));
 const db=options.db;
 const readiness=createReadiness(db?async()=>{
  if(!canProbePool(db,DB_POOL_MAX))return false;
  const result=await db.query('SELECT version FROM er.schema_migrations WHERE version=$1',[schemaVersion]);
  return result.rowCount===1;
 }:undefined);
 app.get('/ready',async(_req,reply)=>{
  const status=await readiness();
  return reply.code(status==='ready'?200:503).send({status});
 });
 if(options.clientRoot)await installBetaClient(app,options.clientRoot);
 installAccounts(app,options.db,origin,options.secure??false);
 return app;
}

import Fastify from 'fastify';
import cors from '@fastify/cors';
import {health} from './health.ts';
import {installAccounts} from './accounts.ts';
import type {Db} from './db.ts';
export async function buildApp(options:{db?:Db;origin?:string;secure?:boolean;logger?:boolean}={}){
 const origin=options.origin||'http://localhost:5173';
 if(new URL(origin).origin!==origin)throw Error('CLIENT_ORIGIN must be an exact origin');
 const app=Fastify({logger:options.logger??false,bodyLimit:16384});
 await app.register(cors,{origin,credentials:true,methods:['GET','POST','OPTIONS']});
 app.get('/health',async(_req,reply)=>reply.header('Cache-Control','no-store').send(health(!!options.db)));
 app.get('/ready',async(_req,reply)=>{
  reply.header('Cache-Control','no-store');
  if(!options.db)return reply.code(503).send({status:'not-configured'});
  try{const r=await options.db.query('SELECT version FROM er.schema_migrations WHERE version=10');return r.rowCount?{status:'ready'}:reply.code(503).send({status:'not-ready'});}
  catch{return reply.code(503).send({status:'not-ready'});}
 });
 installAccounts(app,options.db,origin,options.secure??false);
 return app;
}

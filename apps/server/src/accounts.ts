import type { FastifyInstance,FastifyRequest,FastifyReply } from 'fastify';
import { transaction,type Db,type Tx } from './db.ts';
import { fixedWindowLimiter } from './rate-limit.ts';
import {apiOriginAllowed,accountAttemptLimits} from './request-security.ts';
import { installTraining } from './training.ts';
import { installActiveTraining } from './active-training.ts';
import { installSpatialTraining } from './spatial-training.ts';
import {installProgression} from './progression.ts';
import {levelFor} from '../../../packages/game-core/src/progression.ts';
import {installEconomy} from './economy.ts';
import {installPvp} from './pvp.ts';
import {installMarketplace} from './marketplace.ts';
import {installLeaderboard} from './leaderboard.ts';
import {installAdmin,adminLock} from './admin.ts';
import {installSeason} from './season.ts';
import {installUnifiedWorld} from './unified-world.ts';
import {installAccountSync} from './account-sync.ts';
import { hashPassword,verifyPassword,randomToken,tokenHash,isToken,username,passwordOk,characterName } from './crypto.ts';
class Rejected extends Error{}
const cookieName='er_session';
function sessionToken(req:FastifyRequest){const values=(req.headers.cookie||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(cookieName+'='));const v=values.length===1?values[0].slice(cookieName.length+1):null;return isToken(v)?v:null;}
const body=(req:FastifyRequest):Record<string,unknown>=>req.body&&typeof req.body==='object'&&!Array.isArray(req.body)?req.body as Record<string,unknown>:{};
const err=(reply:FastifyReply,status:number,code:string)=>reply.code(status).send({error:code});
const only=(data:Record<string,unknown>,keys:string[])=>Object.keys(data).every(k=>keys.includes(k));
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export function installAccounts(app:FastifyInstance,db:Db|undefined,origin:string,secure:boolean){
 const syncActors=new WeakMap<FastifyRequest,string>();
 const rateLimited=fixedWindowLimiter(4096,60000);
 const accountLimited=accountAttemptLimits();
 const limited=(req:FastifyRequest,key:string,max:number)=>rateLimited(key+':'+req.ip,max);
 const setCookie=(reply:FastifyReply,token:string,maxAge:number)=>reply.header('Set-Cookie',cookieName+'='+token+'; Path=/api; HttpOnly; SameSite=Lax; Max-Age='+maxAge+(secure?'; Secure':''));
 const sessionHash=(req:FastifyRequest)=>{const token=sessionToken(req);return token?tokenHash(token):null;};
 async function auth(req:FastifyRequest,connection:Db|Tx|undefined=db){
  const hash=sessionHash(req);if(!connection||!hash)return null;
  const user=(await connection.query("SELECT u.id,u.username,u.role FROM er.sessions s JOIN er.users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.revoked_at IS NULL AND s.expires_at>clock_timestamp() AND u.status='active'",[hash])).rows[0]||null;
  if(user&&req.method==='POST')syncActors.set(req,user.id);
  return user;
 }
 app.register(async api=>{
  api.addHook('onRequest',async(req,reply)=>{
   if(!apiOriginAllowed(req.method,req.headers.origin,req.headers['sec-fetch-site'],origin))return err(reply,403,'ORIGIN_DENIED');
   if(!db)return err(reply,503,'DATABASE_UNAVAILABLE');
  });
  api.setErrorHandler((error,req,reply)=>{
   if(error instanceof Rejected)return err(reply,409,'REGISTRATION_REJECTED');
   if(error instanceof Error&&error.message==='AUTH_BUSY')return err(reply,429,'TRY_LATER');
   const info=error&&typeof error==='object'?error as {code?:unknown;statusCode?:unknown}:{};
   if(info.code==='23505')return err(reply,409,'CONFLICT');
   if(typeof info.statusCode==='number'&&Number.isInteger(info.statusCode)&&info.statusCode>=400&&info.statusCode<500)return err(reply,info.statusCode,'INVALID_INPUT');
   req.log.error({code:typeof info.code==='string'?info.code:'INTERNAL'},'Account request failed');
   return err(reply,503,'DATABASE_UNAVAILABLE');
  });
  installAccountSync(api,auth,sessionHash,syncActors);
  installUnifiedWorld(api,db,auth,sessionHash);
  installTraining(api,db,auth);
  installActiveTraining(api,db,auth);
  installSpatialTraining(api,db,auth);
  installProgression(api,db,auth);
  installEconomy(api,db,auth);
  installPvp(api,db,auth);
  installMarketplace(api,db,auth);
  installLeaderboard(api,db,auth);
  installSeason(api,db,auth);
  installAdmin(api,db,auth,sessionHash);
  api.post('/register',async(req,reply)=>{
   if(limited(req,'register',6))return err(reply,429,'TRY_LATER');
   const data=body(req),name=username(data.username),password=data.password,invite=data.invite;
   if(!only(data,['username','password','invite'])||!name||!passwordOk(password)||!isToken(invite))return err(reply,400,'INVALID_INPUT');
   const hash=await hashPassword(password);
   await transaction(db!,async tx=>{
    const cap=(await tx.query('SELECT used FROM er.account_capacity WHERE id=1 FOR UPDATE')).rows[0];
    if(!cap||cap.used>=50)throw new Rejected();
    const i=(await tx.query('SELECT id FROM er.invites WHERE token_hash=$1 AND redeemed_at IS NULL AND revoked_at IS NULL AND expires_at>now() FOR UPDATE',[tokenHash(invite)])).rows[0];
    if(!i)throw new Rejected();
    if((await tx.query('SELECT 1 FROM er.users WHERE username=$1',[name])).rowCount)throw new Rejected();
    const u=(await tx.query('INSERT INTO er.users(username,password_hash,slot) VALUES($1,$2,$3) RETURNING id',[name,hash,cap.used+1])).rows[0];
    await tx.query('UPDATE er.invites SET redeemed_at=now(),redeemed_by=$2 WHERE id=$1',[i.id,u.id]);
    await tx.query('UPDATE er.account_capacity SET used=used+1 WHERE id=1');
   });
   return reply.code(201).send({ok:true});
  });
  api.post('/login',async(req,reply)=>{
   if(limited(req,'login',8))return err(reply,429,'TRY_LATER');
   const data=body(req),name=username(data.username),password=data.password;
   if(!only(data,['username','password'])||!name||!passwordOk(password))return err(reply,400,'INVALID_INPUT');
   if(accountLimited('login',name))return err(reply,429,'TRY_LATER');
   const u=(await db!.query('SELECT id,username,role,status,password_hash FROM er.users WHERE username=$1',[name])).rows[0];
   const valid=await verifyPassword(password,u?.password_hash||'');
   if(!u||!valid||u.status!=='active')return err(reply,401,'INVALID_CREDENTIALS');
   const token=randomToken(),old=sessionToken(req);
   const logged=await transaction(db!,async tx=>{
    await adminLock(tx);
    if(!(await tx.query("SELECT 1 FROM er.users WHERE id=$1 AND username=$2 AND password_hash=$3 AND status='active'",[u.id,name,u.password_hash])).rowCount)return false;
    if(old)await tx.query('UPDATE er.sessions SET revoked_at=now() WHERE token_hash=$1 AND revoked_at IS NULL',[tokenHash(old)]);
    await tx.query("DELETE FROM er.sessions WHERE user_id=$1 AND (expires_at<=now() OR revoked_at IS NOT NULL)",[u.id]);
    await tx.query("INSERT INTO er.sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '7 days')",[tokenHash(token),u.id]);return true;
   });
   if(!logged)return err(reply,401,'INVALID_CREDENTIALS');
   setCookie(reply,token,604800);
   return {user:{id:u.id,username:u.username,role:u.role}};
  });
  api.post('/password-recovery/code',async(req,reply)=>{
   const user=await auth(req);
   if(!user)return err(reply,401,'UNAUTHORIZED');
   if(limited(req,'recovery-code',5))return err(reply,429,'TRY_LATER');
   const data=body(req),password=data.password;
   if(!only(data,['password'])||!passwordOk(password))return err(reply,400,'INVALID_INPUT');
   if(accountLimited('recovery',user.id))return err(reply,429,'TRY_LATER');
   const {rows}=await db!.query("SELECT password_hash FROM er.users WHERE id=$1 AND status='active'",[user.id]);
   const expected=rows[0]?.password_hash;
   if(!expected||!await verifyPassword(password,expected))return err(reply,401,'INVALID_CREDENTIALS');
   const code=randomToken();
   const issued=(await db!.query('SELECT er.issue_password_recovery($1,$2,$3) AS issued',[sessionHash(req),expected,tokenHash(code)])).rows[0]?.issued;
   if(!issued)return err(reply,401,'UNAUTHORIZED');
   return reply.code(201).send({code});
  });
  api.post('/password-recovery/reset',async(req,reply)=>{
   if(limited(req,'password-reset',5))return err(reply,429,'TRY_LATER');
   const data=body(req),name=username(data.username),code=data.code,password=data.password;
   if(!only(data,['username','code','password'])||!name||!isToken(code)||!passwordOk(password))return err(reply,400,'INVALID_INPUT');
   if(accountLimited('reset',name))return err(reply,429,'TRY_LATER');
   const hash=await hashPassword(password);
   const reset=(await db!.query('SELECT er.reset_account_password($1,$2,$3) AS reset',[name,tokenHash(code),hash])).rows[0]?.reset;
   if(!reset)return err(reply,400,'RECOVERY_REJECTED');
   setCookie(reply,'',0);
   return {ok:true};
  });
  api.post('/logout',async(req,reply)=>{
   const token=sessionToken(req);if(token)await transaction(db!,async tx=>{await adminLock(tx);await tx.query('UPDATE er.sessions SET revoked_at=clock_timestamp() WHERE token_hash=$1 AND revoked_at IS NULL',[tokenHash(token)]);});
   setCookie(reply,'',0);return {ok:true};
  });
  api.get('/me',async(req,reply)=>{
   const user=await auth(req);if(!user)return err(reply,401,'UNAUTHORIZED');
   const c=(await db!.query('SELECT c.id,c.name,c.class_id,c.level,COALESCE(p.exp,c.exp) AS exp,COALESCE(p.gold,c.gold) AS gold FROM er.characters c LEFT JOIN er.progression p ON p.character_id=c.id WHERE c.owner_id=$1',[user.id])).rows[0]||null;
   if(c)c.level=levelFor(Number(c.exp));
   return {user,character:c};
  });
  api.post('/characters',async(req,reply)=>{
   const user=await auth(req);if(!user)return err(reply,401,'UNAUTHORIZED');
   const data=body(req),name=characterName(data.name),classId=data.classId;
   if(!only(data,['name','classId'])||!name||typeof classId!=='string'||!['berserker','ranger','elementalist'].includes(classId))return err(reply,400,'INVALID_INPUT');
   const c=(await db!.query('INSERT INTO er.characters(owner_id,name,name_key,class_id) VALUES($1,$2,$3,$4) RETURNING id,name,class_id,level,exp,gold',[user.id,name.name,name.key,classId])).rows[0];
   return reply.code(201).send({character:c});
  });
  api.post('/admin/invites',async(req,reply)=>{
   const user=await auth(req);if(!user)return err(reply,401,'UNAUTHORIZED');if(user.role!=='admin')return err(reply,403,'FORBIDDEN');
   if(limited(req,'invite',10))return err(reply,429,'TRY_LATER');
   if(!only(body(req),[]))return err(reply,400,'INVALID_INPUT');
   const token=randomToken();
   const row=await transaction(db!,async tx=>{
    await adminLock(tx);if(!(await auth(req,tx)))return {code:'UNAUTHORIZED'};
    return (await tx.query("SELECT * FROM er.admin_invite($1,'issue',NULL,$2)",[sessionHash(req),tokenHash(token)])).rows[0];
   });
   if(row.code!=='OK')return err(reply,row.code==='UNAUTHORIZED'?401:403,row.code);
   return reply.code(201).send({id:row.invite_id,expiresAt:row.expiry,invite:token});
  });
  api.post('/admin/invites/:id/revoke',async(req,reply)=>{
   const user=await auth(req);if(!user)return err(reply,401,'UNAUTHORIZED');if(user.role!=='admin')return err(reply,403,'FORBIDDEN');
   const id=(req.params as {id?:unknown}).id;if(!uuid(id)||!only(body(req),[]))return err(reply,400,'INVALID_INPUT');
   const row=await transaction(db!,async tx=>{
    await adminLock(tx);if(!(await auth(req,tx)))return {code:'UNAUTHORIZED'};
    return (await tx.query("SELECT * FROM er.admin_invite($1,'revoke',$2,NULL)",[sessionHash(req),id])).rows[0];
   });
   return row.code==='OK'?{ok:true}:err(reply,row.code==='UNAUTHORIZED'?401:row.code==='NOT_FOUND'?404:403,row.code);
  });
 },{prefix:'/api'});
}

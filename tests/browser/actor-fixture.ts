import type {Page} from '@playwright/test';
import {openDb,transaction,type Db} from '../../apps/server/src/db.ts';
import {hashPassword,randomToken,tokenHash} from '../../apps/server/src/crypto.ts';

export function openBrowserFixtureDb(){
 const owner=new URL(process.env.ER_TEST_OWNER_URL||'http://invalid');
 const runtime=new URL(process.env.DATABASE_URL||'http://invalid');
 const loopback=(url:URL,path:string)=>url.protocol==='postgresql:'&&url.hostname==='127.0.0.1'&&url.port==='5432'&&url.pathname===path;
 if(process.env.ER_BROWSER_DB!=='1'||!loopback(owner,'/eternal_test')||!loopback(runtime,'/eternal_browser')){
  throw Error('Disposable loopback browser database required');
 }
 owner.pathname='/eternal_browser';
 return openDb(owner.toString());
}

// Domain-test fixtures only. Account.spec.ts still exercises real invitation,
// registration, password login and logout; integration tests enforce auth limits.
// Never weaken application rate limits or add a server-side bypass.
export async function createBrowserActor(owner:Db,username:string,name:string,kind:'berserker'|'ranger'|'elementalist'){
 if(process.env.ER_BROWSER_DB!=='1')throw Error('Isolated browser fixture required');
 const identity=(await owner.query("SELECT current_database() AS db,current_user AS role,host(inet_server_addr()) AS address")).rows[0];
 // The existing spec guards require both owner and runtime URLs on loopback.
 // Docker's server-side interface can be a bridge address; the database/role
 // check is in addition to, not a replacement for, those strict URL guards.
 if(identity.db!=='eternal_browser'||identity.role!=='er_ci_owner')throw Error('Disposable browser owner required');
 const hash=await hashPassword(randomToken()),token=randomToken();
 return transaction(owner,async tx=>{
  const cap=(await tx.query('SELECT used FROM er.account_capacity WHERE id=1 FOR UPDATE')).rows[0];
  if(!cap||cap.used>=50)throw Error('Browser fixture capacity exceeded');
  const u=(await tx.query('INSERT INTO er.users(username,password_hash,slot) VALUES($1,$2,$3) RETURNING id',[username,hash,cap.used+1])).rows[0];
  const c=(await tx.query('INSERT INTO er.characters(owner_id,name,name_key,class_id) VALUES($1,$2,$3,$4) RETURNING id',[u.id,name,name.toLowerCase().normalize('NFC'),kind])).rows[0];
  await tx.query('UPDATE er.account_capacity SET used=used+1 WHERE id=1');
  await tx.query("INSERT INTO er.sessions(token_hash,user_id,expires_at) VALUES($1,$2,clock_timestamp()+interval '1 hour')",[tokenHash(token),u.id]);
  return {id:c.id as string,token};
 });
}
export async function useBrowserActor(page:Page,actor:{token:string}){
 await page.context().clearCookies({name:'er_session'});
 await page.context().addCookies([{name:'er_session',value:actor.token,domain:'localhost',path:'/api',httpOnly:true,secure:false,sameSite:'Lax'}]);
}

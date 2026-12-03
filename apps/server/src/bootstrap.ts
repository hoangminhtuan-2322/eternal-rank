import { openDb,transaction,type Db } from './db.ts';
import { username,passwordOk,hashPassword } from './crypto.ts';
import { pathToFileURL } from 'node:url';
export async function bootstrap(db:Db,rawName:unknown,password:unknown){
 const name=username(rawName);if(!name||!passwordOk(password))throw Error('Invalid bootstrap credentials');
 const hash=await hashPassword(password);
 return transaction(db,async tx=>{
  const cap=(await tx.query('SELECT used FROM er.account_capacity WHERE id=1 FOR UPDATE')).rows[0];
  if(!cap||cap.used!==0||(await tx.query('SELECT 1 FROM er.users LIMIT 1')).rowCount)throw Error('Bootstrap allowed only on empty account database');
  const r=await tx.query("INSERT INTO er.users(username,password_hash,slot,role) VALUES($1,$2,1,'admin') RETURNING id,username,role",[name,hash]);
  await tx.query('UPDATE er.account_capacity SET used=1 WHERE id=1');
  await tx.query("INSERT INTO er.audit_events(actor_id,action,target_id) VALUES($1,'bootstrap',$1)",[r.rows[0].id]);
  return r.rows[0];
 });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const url=process.env.DATABASE_OWNER_URL;const name=process.env.BOOTSTRAP_USERNAME;
 if(!url||!name||process.stdin.isTTY)throw Error('Set DATABASE_OWNER_URL and BOOTSTRAP_USERNAME; pass password through protected stdin (not command-line args)');
 let password='';for await(const chunk of process.stdin){password+=chunk;if(password.length>512)throw Error('Password too long');}
 password=password.replace(/\r?\n$/,'');
 const db=openDb(url);try{await bootstrap(db,name,password);console.log('Admin account initialized; no password printed');}finally{await db.end();}
}

import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { openDb,transaction,type Db } from './db.ts';
export async function migrationStatements(){return (await readFile(new URL('../../../packages/database/migrations/001_accounts.sql',import.meta.url),'utf8')).split('-- @split').map(x=>x.trim()).filter(Boolean);}
export async function migrate(db:Db){
 await transaction(db,async tx=>{
  await tx.query('SELECT pg_advisory_xact_lock(874301)');
  const r=await tx.query("SELECT to_regclass('er.schema_migrations') AS existing");
  if(r.rows[0].existing){const v=await tx.query('SELECT version FROM er.schema_migrations ORDER BY version');if(v.rows.length!==1||v.rows[0].version!==1)throw Error('Unsupported migration state');return;}
  for(const statement of await migrationStatements())await tx.query(statement);
 });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const url=process.env.DATABASE_OWNER_URL;if(!url)throw Error('DATABASE_OWNER_URL required');const db=openDb(url);
 try{await migrate(db);console.log('Account migration v1 verified');}finally{await db.end();}
}

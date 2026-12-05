import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {openDb,transaction,type Db} from './db.ts';
const names=['001_accounts.sql','002_progression.sql','003_economy.sql','004_dungeons.sql','005_quest_tower.sql','006_unbounded_level.sql','007_pvp.sql','008_marketplace.sql','009_leaderboard.sql','010_season_event.sql','011_admin_dashboard.sql','012_password_recovery.sql'];
export const schemaVersion=names.length;
export async function migrationStatements(version=1){const name=names[version-1];if(!name)throw Error('Unknown migration');return (await readFile(new URL('../../../packages/database/migrations/'+name,import.meta.url),'utf8')).split('-- @split').map(x=>x.trim()).filter(Boolean);}
export async function migrate(db:Db,target=schemaVersion){
 if(!Number.isInteger(target)||target<1||target>names.length)throw Error('Invalid migration target');
 await transaction(db,async tx=>{
  await tx.query('SELECT pg_advisory_xact_lock(874301)');
  const r=await tx.query("SELECT to_regclass('er.schema_migrations') AS existing");
  const versions=r.rows[0].existing?(await tx.query('SELECT version FROM er.schema_migrations ORDER BY version')).rows.map(x=>x.version):[];
  if(versions.length>target||versions.some((v,i)=>v!==i+1))throw Error('Unsupported migration state');
  for(let v=versions.length+1;v<=target;v++)for(const statement of await migrationStatements(v))await tx.query(statement);
 });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const url=process.env.DATABASE_OWNER_URL;if(!url)throw Error('DATABASE_OWNER_URL required');const db=openDb(url);
 try{await migrate(db);console.log('Migrations through v'+schemaVersion+' verified');}finally{await db.end();}
}

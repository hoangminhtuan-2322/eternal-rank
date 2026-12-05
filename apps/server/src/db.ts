import pg from 'pg';
export const { Pool } = pg;
export type Db = pg.Pool;
export type Tx = pg.PoolClient;
export const DB_POOL_MAX=4;
export function openDb(url:string) {
 return new Pool({connectionString:url,max:DB_POOL_MAX,idleTimeoutMillis:10000,connectionTimeoutMillis:10000,statement_timeout:10000,application_name:'eternal-rank'});
}
export async function transaction<T>(db:Db,work:(tx:Tx)=>Promise<T>):Promise<T>{
 const tx=await db.connect();let broken=false;
 try{await tx.query('BEGIN');const value=await work(tx);await tx.query('COMMIT');return value;}
 catch(e){try{await tx.query('ROLLBACK');}catch{broken=true;}throw e;}
 finally{tx.release(broken);}
}

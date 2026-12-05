import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import {ACCOUNT_CODE_PATTERN,PASSWORD_MIN_LENGTH,PASSWORD_MAX_LENGTH} from '../../../packages/shared/src/account-policy.ts';
const params={N:32768,r:8,p:3,maxmem:64*1024*1024};
let pending=0;
async function derive(password:string,salt:Buffer):Promise<Buffer>{
 if(pending>=4)throw new Error('AUTH_BUSY');
 pending++;
 try{return await new Promise<Buffer>((resolve,reject)=>scrypt(password,salt,64,params,(err,key)=>err?reject(err):resolve(key)));}
 finally{pending--;}
}
export async function hashPassword(password:string){const salt=randomBytes(16);return 'scrypt-v1$'+salt.toString('hex')+'$'+(await derive(password,salt)).toString('hex');}
export async function verifyPassword(password:string,stored:string){
 const parts=stored.split('$');const valid=parts.length===3&&parts[0]==='scrypt-v1'&&/^[0-9a-f]{32}$/.test(parts[1])&&/^[0-9a-f]{128}$/.test(parts[2]);
 const salt=valid?Buffer.from(parts[1],'hex'):Buffer.alloc(16);
 const expected=valid?Buffer.from(parts[2],'hex'):Buffer.alloc(64);
 const actual=await derive(password,salt);
 return timingSafeEqual(actual,expected)&&valid;
}
export const randomToken=()=>randomBytes(32).toString('base64url');
export const tokenHash=(value:string)=>createHash('sha256').update(value).digest('hex');
export const isToken=(value:unknown):value is string=>typeof value==='string'&&ACCOUNT_CODE_PATTERN.test(value);
export function username(value:unknown){if(typeof value!=='string')return null;const v=value.trim().toLowerCase();return /^[a-z0-9_]{3,24}$/.test(v)?v:null;}
export function passwordOk(value:unknown):value is string{return typeof value==='string'&&value.length>=PASSWORD_MIN_LENGTH&&value.length<=PASSWORD_MAX_LENGTH&&Buffer.byteLength(value,'utf8')<=512;}
export function characterName(value:unknown){if(typeof value!=='string')return null;const name=value.normalize('NFC').trim();if(!/^[\p{L}\p{M}\p{N}_ -]{3,24}$/u.test(name))return null;return {name,key:name.toLowerCase().normalize('NFC')};}

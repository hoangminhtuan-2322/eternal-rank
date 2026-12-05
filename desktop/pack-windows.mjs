import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {copyFile,mkdir,mkdtemp,readFile,rename,rm,stat} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {dirname,join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';

const electronVersion='45.6.1';
const electronSha256='e7677a96d51a3c6f4eb6b3d9fc68600f50720e31b9d9ce2f5afab1bbe091348d';
const rceditSha256='3e7801db1a5edbec91b49a24a094aad776cb4515488ea5a4ca2289c400eade2a';
const root=dirname(fileURLToPath(import.meta.url));
const windows=process.platform==='win32';
const input=process.argv[2];
const editorPath=process.env.ER_RCEDIT;
if(!input||!editorPath)throw new Error('Set ER_RCEDIT to rcedit v2.0.0 x64, then run: node desktop/pack-windows.mjs <official Electron ZIP> [output directory]');
const editor=resolve(editorPath);
const archive=resolve(input);
const output=resolve(process.argv[3]??'dist-desktop');
const buildName='EXTERNAL-RANK-Desktop-Windows-x64';
const destination=join(output,buildName+'.zip');

function run(executable,args,cwd){
 execFileSync(executable,args,{cwd,stdio:'inherit'});
}
function ps(script,source,target){
 execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{stdio:'inherit',env:{...process.env,ER_ARCHIVE_SOURCE:source,ER_ARCHIVE_TARGET:target}});
}

async function sha256(file){
 const hash=createHash('sha256');
 for await(const chunk of createReadStream(file))hash.update(chunk);
 return hash.digest('hex');
}

if(await sha256(archive)!==electronSha256){
 throw new Error('The Electron ZIP does not match the published SHA-256 for '+electronVersion);
}
if(await sha256(editor)!==rceditSha256)throw new Error('Unexpected rcedit executable');
// Refuse to package an unapproved or partially imported crest.
run(process.execPath,[join(root,'..','scripts','import-brand-assets.mjs'),'--check'],join(root,'..'));
const icon=join(root,'eternal-rank.ico');
const staging=await mkdtemp(join(tmpdir(),'er-desktop-build-'));
try{
 const app=join(staging,buildName);
 await mkdir(app);
 if(windows){
  run('tar.exe',['-xf',archive,'-C',app]);
 }else{
  run('unzip',['-q',archive,'-d',app]);
 }
 const original=join(app,'electron.exe');
 if(!(await stat(original)).isFile())throw new Error('The runtime does not contain electron.exe');
 const executable=join(app,'EXTERNAL RANK.exe');
 await rename(original,executable);
 if(windows){
  run(editor,[executable,'--set-icon',icon]);
 }else{
  const winePath=file=>execFileSync('winepath',['-w',file],{encoding:'utf8'}).trim();
  run('wine',[editor,winePath(executable),'--set-icon',winePath(icon)]);
 }
 const entry=join(app,'resources','app');
 await rm(join(app,'resources','default_app.asar'),{force:true});
 await mkdir(entry,{recursive:true});
 await copyFile(join(root,'main.cjs'),join(entry,'main.cjs'));
 await copyFile(icon,join(entry,'eternal-rank.ico'));
 await copyFile(join(root,'splash.html'),join(entry,'splash.html'));
 await copyFile(join(root,'..','apps','client','src','art','eternal-rank-logo.webp'),join(entry,'eternal-rank-logo.webp'));
 await copyFile(join(root,'package.json'),join(entry,'package.json'));
 await copyFile(join(root,'README.txt'),join(app,'BAT-DAU.txt'));
 const boot=JSON.parse(await readFile(join(entry,'package.json'),'utf8'));
 if(boot.main!=='main.cjs')throw new Error('Unexpected desktop entry point');

 await mkdir(output,{recursive:true});
 const packaged=join(staging,buildName+'.zip');
 if(windows){
  ps("$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::CreateFromDirectory($env:ER_ARCHIVE_SOURCE,$env:ER_ARCHIVE_TARGET,[System.IO.Compression.CompressionLevel]::Fastest,$true)",app,packaged);
 }else{
  run('zip',['-q','-3','-r',packaged,buildName],staging);
 }
 await copyFile(packaged,destination);
 console.log(destination);
}finally{
 await rm(staging,{recursive:true,force:true});
}

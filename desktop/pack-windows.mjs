import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {copyFile,mkdir,mkdtemp,readFile,rename,rm,stat} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {dirname,join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';

const electronVersion='45.6.1';
const electronSha256='e7677a96d51a3c6f4eb6b3d9fc68600f50720e31b9d9ce2f5afab1bbe091348d';
const root=dirname(fileURLToPath(import.meta.url));
const windows=process.platform==='win32';
const input=process.argv[2];
if(!input)throw new Error('Usage: node desktop/pack-windows.mjs <official Electron ZIP> [output directory]');
const archive=resolve(input);
const output=resolve(process.argv[3]??'dist-desktop');
const buildName='ETERNAL-RANK-Desktop-Windows-x64';
const destination=join(output,buildName+'.zip');

function run(executable,args,cwd){
 execFileSync(executable,args,{cwd,stdio:'inherit'});
}
function ps(script,source,target){
 execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{stdio:'inherit',env:{...process.env,ER_ARCHIVE_SOURCE:source,ER_ARCHIVE_TARGET:target}});
}

const hash=createHash('sha256');
for await(const chunk of createReadStream(archive))hash.update(chunk);
if(hash.digest('hex')!==electronSha256){
 throw new Error('The Electron ZIP does not match the published SHA-256 for '+electronVersion);
}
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
 await rename(original,join(app,'ETERNAL RANK.exe'));
 const entry=join(app,'resources','app');
 await rm(join(app,'resources','default_app.asar'),{force:true});
 await mkdir(entry,{recursive:true});
 await copyFile(join(root,'main.cjs'),join(entry,'main.cjs'));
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

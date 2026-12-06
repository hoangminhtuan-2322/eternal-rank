// Run explicitly; no CI trigger and no production files are written.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
const dest=process.argv[2];if(!dest)throw Error('Usage: node export-atlases.mjs <output-directory> [class] [action]');
const output=resolve(dest),kindFilter=process.argv[3],actionFilter=process.argv[4];
const data=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const src=async p=>readFile(new URL(p,import.meta.url),'utf8');
const pose=data(await src('../animation-v7/pose.mjs'));
const art=data((await src('../animation-v8/art.mjs')).replaceAll('../animation-v7/pose.mjs',pose));
const atlas=data((await src('./atlas.mjs')).replaceAll('../animation-v8/art.mjs',art));
const {chromium}=await import(process.env.ER_PLAYWRIGHT_MODULE||'@playwright/test');
const classes=['berserker','ranger','elementalist'],actions=['idle','walk','run','turn','attack','dodge'];
if(kindFilter&&!classes.includes(kindFilter)||actionFilter&&!actions.includes(actionFilter))throw Error('Invalid filter');
await mkdir(output,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.ER_CHROMIUM_PATH||undefined,args:['--no-sandbox']});
const manifest={version:1,source:'V8 experimental art; not approved for release',classes:{},frameCount:0};
try{
 const page=await browser.newPage();
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 for(const k of classes.filter(k=>!kindFilter||k===kindFilter)){
  manifest.classes[k]={};
  for(const a of actions.filter(a=>!actionFilter||a===actionFilter)){
   const pages=await page.evaluate(async ([url,k,a])=>await (await import(url)).buildAtlas(k,a),[atlas,k,a]);
   const records=[];
   for(const p of pages){const png=Buffer.from(p.image,'base64');await writeFile(join(output,p.name+'.png'),png);await writeFile(join(output,p.name+'.json'),JSON.stringify(p.json));const frames=Object.keys(p.json.frames).length;manifest.frameCount+=frames;records.push({name:p.name,width:p.json.meta.size.w,height:p.json.meta.size.h,frames,decodedBytes:p.decodedBytes,pngBytes:png.length});}
   manifest.classes[k][a]=records;
  }
 }
 if(errors.length)throw Error(errors.join('\n'));
 await writeFile(join(output,'manifest.json'),JSON.stringify(manifest,null,2));
 console.log('Exported '+manifest.frameCount+' frames to '+output);
}finally{await browser.close();}

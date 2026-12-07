import {defineConfig} from '@playwright/test';
import base from './playwright.config.ts';
// Fail before starting a server unless both DB connections and the built client target are explicitly local.
const owner=new URL(process.env.ER_TEST_OWNER_URL||'http://invalid'),runtime=new URL(process.env.DATABASE_URL||'http://invalid');
const local=(u:URL,name:string)=>u.protocol==='postgresql:'&&u.hostname==='127.0.0.1'&&u.port==='5432'&&u.pathname===name;
if(process.env.ER_BROWSER_DB!=='1'||!local(owner,'/eternal_test')||!local(runtime,'/eternal_browser')||runtime.username!=='er_ci_login'||owner.username!=='er_ci_owner'||process.env.VITE_API_URL!=='http://localhost:3001')throw Error('UGW04 requires explicit disposable loopback DB and client API');
for(const key of ['ER_UNIFIED_WORLD','ER_OPEN_WORLD_COMBAT','ER_INTERACTIVE_WORLD','VITE_ER_UNIFIED_WORLD','VITE_ER_OPEN_WORLD_COMBAT','VITE_ER_INTERACTIVE_WORLD'])if(process.env[key]!=='1')throw Error('Missing isolated interactive flag: '+key);
export default defineConfig({...base,testDir:'./tools/unified-world',testMatch:'interactive-runtime.spec.ts',workers:1,retries:0,timeout:180000,globalTimeout:360000,outputDir:'test-results/ugw-interactive',use:{...base.use,reducedMotion:'no-preference',trace:'off',screenshot:'only-on-failure',video:{mode:'on',size:{width:960,height:600}}}});

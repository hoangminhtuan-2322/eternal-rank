import { defineConfig } from '@playwright/test';
export default defineConfig({
 testDir:'./tests/browser',
 fullyParallel:false, workers:1, retries:0, timeout:60000, globalTimeout:process.env.CI ? 480000 : 240000,
 reporter:[['list'],['./tests/browser/diagnostic-reporter.ts']],
 use:{browserName:'chromium',baseURL:'http://localhost:5173',headless:true,viewport:{width:1280,height:800},reducedMotion:'reduce',launchOptions:{executablePath:process.env.ER_CHROMIUM_PATH||undefined,args:['--enable-unsafe-swiftshader']}},
 webServer:[
  {command:'node --experimental-strip-types apps/server/src/index.ts',url:'http://localhost:3001/health',reuseExistingServer:false,timeout:20000,env:{PORT:'3001',CLIENT_ORIGIN:'http://localhost:5173'}},
  {command:'npm exec -w @eternal/client -- vite preview --host 127.0.0.1 --port 5173 --strictPort',url:'http://localhost:5173',reuseExistingServer:false,timeout:20000}
 ]
});

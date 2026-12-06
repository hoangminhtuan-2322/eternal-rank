import {defineConfig} from '@playwright/test';
import base from './playwright.config.ts';
// Explicit local-only acceptance run. Ordinary CI remains unchanged.
export default defineConfig({...base,testDir:'./tools/animation-v9',testMatch:'runtime.spec.ts',workers:1,retries:0,timeout:90000,globalTimeout:300000,outputDir:'test-results/v9',use:{...base.use,reducedMotion:'no-preference',trace:'retain-on-failure',screenshot:'only-on-failure',video:{mode:'on',size:{width:960,height:600}}}});

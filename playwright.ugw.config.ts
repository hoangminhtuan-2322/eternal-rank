import {defineConfig} from '@playwright/test';
import base from './playwright.config.ts';
// Isolated UGW acceptance only. No production host or paid runner.
export default defineConfig({...base,testDir:'./tools/unified-world',testMatch:'runtime.spec.ts',workers:1,retries:0,timeout:90000,globalTimeout:210000,outputDir:'test-results/ugw',use:{...base.use,reducedMotion:'no-preference',trace:'retain-on-failure',screenshot:'only-on-failure',video:{mode:'on',size:{width:960,height:600}}}});

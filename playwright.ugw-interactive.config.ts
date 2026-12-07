import {defineConfig} from '@playwright/test';
import base from './playwright.config.ts';
// Explicitly selected, disposable loopback runtime only. No workflow invocation.
export default defineConfig({...base,testDir:'./tools/unified-world',testMatch:'interactive-runtime.spec.ts',workers:1,retries:0,timeout:180000,globalTimeout:360000,outputDir:'test-results/ugw-interactive',use:{...base.use,reducedMotion:'no-preference',trace:'off',screenshot:'only-on-failure',video:{mode:'on',size:{width:960,height:600}}}});

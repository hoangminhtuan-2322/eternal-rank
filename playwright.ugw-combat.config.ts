import {defineConfig} from '@playwright/test';
import base from './playwright.ugw.config.ts';
export default defineConfig({...base,testMatch:'open-world-runtime.spec.ts',outputDir:'test-results/ugw-combat',timeout:120000,globalTimeout:150000});

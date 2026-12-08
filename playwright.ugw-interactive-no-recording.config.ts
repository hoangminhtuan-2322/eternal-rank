import {defineConfig} from '@playwright/test';
import base from './playwright.ugw-interactive.config.ts';
// Inherit the original disposable database and feature-flag checks.
export default defineConfig({...base,metadata:{...base.metadata,ugwRecordingMode:'off'},outputDir:'test-results/ugw-interactive-no-recording',use:{...base.use,video:'off'}});

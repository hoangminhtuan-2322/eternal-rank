import {defineConfig} from 'vite';

// The manifest is a build diagnostic; the server only serves allowlisted assets.
export default defineConfig({build:{manifest:true}});

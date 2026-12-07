import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { api } from './server/api.ts';

const projects = fileURLToPath(new URL('./projects', import.meta.url));

export default defineConfig({
  plugins: [react(), api(projects)],
  server: { host: '127.0.0.1', port: 5180, watch: { ignored: ['**/projects/**'] } },
  preview: { host: '127.0.0.1', port: 5180 },
});

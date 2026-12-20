import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

/**
 * `npm run dev:mock` previews the app with no AWS account: the API module is swapped
 * for src/dev/mock-api.ts, which runs the real Lambda logic in the browser.
 */
const mock = process.env.VITE_MOCK === '1';

const mockApi = (): Plugin => ({
  name: 'santa-mock-api',
  enforce: 'pre',
  resolveId(source, importer) {
    if (!importer || importer.includes('/src/dev/')) return null;
    if (/^\.\.?\/(\.\.\/)*api$/.test(source) && importer.includes('/src/')) return path.resolve('src/dev/mock-api.ts');
    if (source === 'node:crypto') return path.resolve('src/dev/crypto-shim.ts');
    return null;
  },
});

export default defineConfig({
  plugins: [react(), ...(mock ? [mockApi()] : [])],
});

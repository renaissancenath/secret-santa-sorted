import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

/**
 * `npm run dev:mock` (vite --mode mock) previews the app with no AWS account: the API module
 * is swapped for src/dev/mock-api.ts, which runs the real Lambda logic in the browser.
 * Works the same on Windows, macOS and Linux.
 */
const mockApi = (): Plugin => ({
  name: 'santa-mock-api',
  enforce: 'pre',
  resolveId(source, importer) {
    if (!importer) return null;
    if (source.endsWith('amplify_outputs.json')) return path.resolve('src/dev/outputs-stub.json');
    if (importer.includes('/src/dev/') || importer.includes('\\src\\dev\\')) return null;
    if (/^\.\.?\/(\.\.\/)*api$/.test(source) && /[\\/]src[\\/]/.test(importer)) return path.resolve('src/dev/mock-api.ts');
    if (source === 'node:crypto') return path.resolve('src/dev/crypto-shim.ts');
    return null;
  },
});

export default defineConfig(({ mode }) => {
  const mock = mode === 'mock';
  return {
    plugins: [react(), ...(mock ? [mockApi()] : [])],
    define: mock ? { 'import.meta.env.VITE_MOCK': JSON.stringify('1') } : {},
  };
});

import { defineConfig } from 'vite';

// The client is a static site (Cloudflare Pages). The API address comes from VITE_API_BASE at build time.
// The 3D engine is loaded with a dynamic import after the first screen shows, so it lands in its own chunk.
export default defineConfig({
  base: '/',
  server: { host: '127.0.0.1', port: 5190, strictPort: true, fs: { allow: ['..'] } },
  preview: { host: '127.0.0.1', port: 5191, strictPort: true },
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 800 },
});

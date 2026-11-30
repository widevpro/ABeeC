import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {defineConfig, type UserConfig} from 'vite';

const rootDir = import.meta.dirname;

export default defineConfig((): UserConfig => {
  // Public URL prefix. '/' for AI Studio and local dev; set BASE_PATH (e.g.
  // '/abc/') when deploying under a sub-path on play.widev.pro.
  const base = process.env.BASE_PATH || '/';

  return {
    base,
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(rootDir, 'dist');
          const srcAssets = path.resolve(rootDir, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      // AI Studio drops reference screenshots/notes into public/assets/aistudio/.
      // Keep them in the repo, but never ship them.
      {
        name: 'strip-aistudio-assets',
        apply: 'build',
        closeBundle(): void {
          fs.rmSync(path.resolve(rootDir, 'dist/assets/aistudio'), {
            recursive: true,
            force: true,
          });
        },
      },
      // Offline play: after the build, list every shipped file and write dist/sw.js
      // from sw-template.js. The version is a hash of the files, so each deploy
      // replaces the copy kept on players' phones.
      {
        name: 'offline-service-worker',
        apply: 'build',
        closeBundle(): void {
          const distDir = path.resolve(rootDir, 'dist');
          const files: string[] = [];
          const walk = (dir: string): void => {
            for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
              const full = path.join(dir, entry.name);
              if (entry.isDirectory()) walk(full);
              else files.push(path.relative(distDir, full).split(path.sep).join('/'));
            }
          };
          walk(distDir);
          const precache = files
            // The admin world editor (lazy chunk 'admin-*') is never kept on players' phones.
            .filter((f) => f !== 'sw.js' && !f.endsWith('.map') && !/^assets\/admin-/.test(f))
            .sort()
            .map((f) => (f === 'index.html' ? './' : `./${f}`));
          const hash = crypto.createHash('sha256');
          for (const f of files.filter((name) => name !== 'sw.js').sort()) {
            hash.update(f);
            hash.update(fs.readFileSync(path.join(distDir, f)));
          }
          const sw = fs
            .readFileSync(path.resolve(rootDir, 'sw-template.js'), 'utf8')
            .replace('__VERSION__', hash.digest('hex').slice(0, 12))
            .replace('__PRECACHE__', JSON.stringify(precache));
          fs.writeFileSync(path.join(distDir, 'sw.js'), sw);
        },
      },
    ],
    build: {
      rollupOptions: {
        output: {
          manualChunks(id: string): string | undefined {
            if (id.includes('/src/admin/')) {
              return 'admin';
            }
            if (id.includes('node_modules/three')) {
              return 'three';
            }
            if (
              id.includes('node_modules/react/') ||
              id.includes('node_modules/react-dom/') ||
              id.includes('node_modules/scheduler/')
            ) {
              return 'react';
            }
            return undefined;
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(rootDir, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

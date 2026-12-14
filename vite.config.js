import {cpSync, existsSync, mkdirSync, readFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {defineConfig} from 'vite';

const root = fileURLToPath(new URL('.', import.meta.url));

const staticTrees = [
  {from: 'data', url: '/data'},
  {from: 'docs/roi-simulator/data', url: '/docs/roi-simulator/data'},
];

const mime = {
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

function copyStaticTrees(outDir) {
  for (const {from} of staticTrees) {
    const src = join(root, from);
    const dest = join(outDir, from);
    mkdirSync(dirname(dest), {recursive: true});
    cpSync(src, dest, {recursive: true});
  }
}

function careDaoStaticAssets() {
  return {
    name: 'care-dao-static-assets',
    configureServer(server) {
      for (const {from, url} of staticTrees) {
        server.middlewares.use(url, (req, res, next) => {
          const pathname = decodeURIComponent((req.url || '/').split('?')[0]);
          const file = join(root, from, pathname);
          const base = join(root, from);
          if (!file.startsWith(base) || !existsSync(file)) {
            next();
            return;
          }
          const ext = pathname.slice(pathname.lastIndexOf('.'));
          res.setHeader('Content-Type', mime[ext] || 'application/octet-stream');
          res.setHeader('Cache-Control', 'no-store');
          res.end(readFileSync(file));
        });
      }
    },
    writeBundle(options) {
      copyStaticTrees(options.dir);
    },
  };
}

export default defineConfig({
  plugins: [careDaoStaticAssets()],
  server: {
    port: 4175,
    strictPort: true,
    host: '127.0.0.1',
  },
  preview: {
    port: 4175,
    strictPort: false,
    host: true,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
  },
});
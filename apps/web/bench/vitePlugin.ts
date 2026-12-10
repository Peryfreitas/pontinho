/**
 * Dev-server only (never in the built app): lets the picture scorecard page save its results and read private photos.
 *   POST /__bench/save/<name>   → bench/out/<name> (results, overlay pictures; git-ignored)
 *   POST /__bench/baseline      → bench/baseline.json (the scores later runs are compared with)
 *   GET  /__bench/photos        → names of the photos in the folder named by bench/local.json {"photos": "<folder>"}
 *   GET  /__bench/photo/<name>  → one of those photos
 *   GET  /__bench/frames        → <folder>/frames.json, the frame drawn around the character in each photo
 * Real photos never go into the repository: bench/local.json is git-ignored and points outside it.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';

const here = path.dirname(fileURLToPath(import.meta.url));
const safe = (name: string) => /^[\w.-]+$/.test(name) && !name.startsWith('.');

function photoDir(): string | null {
  try {
    const dir = JSON.parse(fs.readFileSync(path.join(here, 'local.json'), 'utf8')).photos;
    return typeof dir === 'string' && fs.existsSync(dir) ? dir : null;
  } catch {
    return null;
  }
}

export function benchPlugin(): Plugin {
  return {
    name: 'pontinho-bench',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__bench', (req, res) => {
        const url = decodeURIComponent((req.url ?? '/').split('?')[0]);
        const [, action, name = ''] = url.split('/');
        const send = (code: number, body: string | Buffer, type = 'text/plain') => {
          res.statusCode = code;
          res.setHeader('Content-Type', type);
          res.end(body);
        };
        if (req.method === 'POST' && (action === 'save' || action === 'baseline')) {
          if (action === 'save' && !safe(name)) return send(400, 'bad name');
          const chunks: Buffer[] = [];
          req.on('data', (c: Buffer) => chunks.push(c));
          req.on('end', () => {
            const file = action === 'save' ? path.join(here, 'out', name) : path.join(here, 'baseline.json');
            fs.mkdirSync(path.dirname(file), { recursive: true });
            fs.writeFileSync(file, Buffer.concat(chunks));
            send(200, 'ok');
          });
          return;
        }
        const dir = photoDir();
        if (action === 'photos') {
          const list = dir ? fs.readdirSync(dir).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)) : [];
          return send(200, JSON.stringify(list), 'application/json');
        }
        if (action === 'frames') {
          const file = dir && path.join(dir, 'frames.json');
          return send(200, file && fs.existsSync(file) ? fs.readFileSync(file) : '{}', 'application/json');
        }
        if (action === 'photo' && dir && safe(name) && fs.existsSync(path.join(dir, name))) return send(200, fs.readFileSync(path.join(dir, name)), 'application/octet-stream');
        send(404, 'not found');
      });
    },
  };
}

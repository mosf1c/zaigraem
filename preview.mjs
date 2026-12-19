import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const types = {
  html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8', json: 'application/json; charset=utf-8',
  svg: 'image/svg+xml', png: 'image/png', txt: 'text/plain; charset=utf-8',
  mp3: 'audio/mpeg', wav: 'audio/wav', webm: 'audio/webm',
  m4a: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac', ogg: 'audio/ogg',
};

const server = createServer(async (req, res) => {
  if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405, { Allow: 'GET, HEAD' }).end();
  const path = req.url.split('?')[0];
  if (path === '/' || path === '/zaigraem') return res.writeHead(302, { Location: '/zaigraem/' }).end();
  const file = path.match(/^\/zaigraem\/((?:audio\/)?[\w-]+\.[a-z0-9]+)?$/)?.[1]
    ?? (path === '/zaigraem/' ? 'index.html' : '');
  const type = types[file.split('.').pop()];
  if (!type) return res.writeHead(404).end();
  try {
    const data = await readFile(new URL('./docs/' + file, import.meta.url));
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store', 'Content-Length': data.length });
    res.end(req.method === 'HEAD' ? undefined : data);
  } catch {
    res.writeHead(404).end();
  }
});
server.listen(Number(process.env.PORT ?? 4174), '127.0.0.1', () =>
  console.log(`http://127.0.0.1:${server.address().port}/zaigraem/`));

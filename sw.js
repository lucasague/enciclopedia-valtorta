// Descifra al vuelo la web (cada fichero va como <ruta>.cif). Sin texto de la obra.
const R = new URL('./', self.location).href, BASE = new URL(R).pathname;
const CLARO = new Set(['', 'index.html', 'sw.js', 'visor.html', 'v.json', 'datos.bin', 'robots.txt', '404.html']);
const TIPOS = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8', json: 'application/json; charset=utf-8', txt: 'text/plain; charset=utf-8', svg: 'image/svg+xml',
  webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', woff2: 'font/woff2', woff: 'font/woff',
  ttf: 'font/ttf', otf: 'font/otf', pdf: 'application/pdf', mp3: 'audio/mpeg' };
const b64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - s.length % 4) % 4)), c => c.charCodeAt(0));
let llave = null;
const leerLlave = () => new Promise(ok => {
  const q = indexedDB.open('vt', 1);
  q.onupgradeneeded = () => q.result.createObjectStore('k');
  q.onerror = () => ok(null);
  q.onsuccess = () => { try { const g = q.result.transaction('k').objectStore('k').get('llave'); g.onsuccess = () => ok(g.result || null); g.onerror = () => ok(null); } catch (_) { ok(null); } };
});
async function laLlave() {
  if (llave) return llave;
  const k = await leerLlave();
  if (!k) return null;
  llave = await crypto.subtle.importKey('raw', b64(k), 'AES-GCM', false, ['decrypt']);
  return llave;
}
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('message', e => { if (e.data === 'llave') llave = null; });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(BASE)) return;
  let rel;
  try { rel = decodeURIComponent(u.pathname.slice(BASE.length)); } catch (_) { return; }
  if (rel.endsWith('/')) rel += 'index.html';
  if (CLARO.has(rel) || rel.startsWith('imagenes/')) return;
  e.respondWith(servir(rel));
});
async function servir(rel) {
  const k = await laLlave();
  if (!k) return new Response('Falta la llave', { status: 403 });
  const url = R + rel.split('/').map(encodeURIComponent).join('/') + '.cif';
  let r = null;
  try {
    r = await fetch(url, { cache: 'no-cache' });
    if (r.ok) caches.open('vt').then(c => c.put(url, r.clone())).catch(() => {});
    else if (r.status !== 404) r = null;
  } catch (_) { r = null; }
  if (!r) r = await caches.match(url);
  if (!r || !r.ok) return new Response('No está', { status: 404 });
  const buf = new Uint8Array(await r.clone().arrayBuffer());
  let claro;
  try { claro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(1, 13) }, k, buf.slice(13)); }
  catch (_) { return new Response('La llave no abre', { status: 403 }); }
  const cuerpo = buf[0] === 1 ? await new Response(new Blob([claro]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : claro;
  const ext = (rel.match(/\.([a-z0-9]+)$/i) || [, ''])[1].toLowerCase();
  return new Response(cuerpo, { headers: { 'Content-Type': TIPOS[ext] || 'application/octet-stream', 'Cache-Control': 'no-cache' } });
}

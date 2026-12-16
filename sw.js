// Service worker do MY FINANCE: abre mesmo sem internet (os dados vêm do servidor, o app em si fica no aparelho).
// Aumente a versão ao publicar mudanças.
const V = 'myfinance-v3';
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/css/app.css', '/js/core.js', '/js/telas.js', '/js/mercado.js',
  '/vendor/supabase.js', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== location.origin) return;            // dados financeiros nunca passam pelo cache
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then(res => { const cp = res.clone(); caches.open(V).then(c => c.put('/', cp)); return res; }).catch(() => caches.match('/')));
    return;
  }
  // arquivos do app: rede primeiro (pega a versão nova), cache se estiver offline
  e.respondWith(fetch(r).then(res => { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); return res; }).catch(() => caches.match(r)));
});

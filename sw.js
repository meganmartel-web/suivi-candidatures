// Book It : service worker (version installable)
// Les fichiers de l'app sont pris sur le réseau en priorité, pour toujours avoir la dernière version,
// et gardés en réserve pour que l'app s'ouvre même avec une connexion faible.
// Les données (Supabase) ne passent jamais par ce cache.
// Après une mise à jour du site, changez le numéro ci-dessous pour vider l'ancienne réserve.
const VERSION = 'book-it-v5';
const FICHIERS = ['./', 'index.html', 'style.css', 'app.js', 'config.js', 'logo.svg', 'logo-fond-clair.svg', 'icone.svg', 'manifest.webmanifest',
  'icones/icone-192.png', 'icones/icone-512.png', 'icones/apple-touch-icon.png'];
const EXTERNES = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FICHIERS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request; if(req.method !== 'GET') return;
  const url = new URL(req.url);
  if(url.origin === location.origin){
    // Réseau d'abord, réserve si hors ligne
    e.respondWith(fetch(req).then(r => { if(r.ok){ const copie = r.clone(); caches.open(VERSION).then(c => c.put(req, copie)); } return r; })
      .catch(() => caches.match(req, {ignoreSearch:true}).then(r => r || caches.match('index.html'))));
  }else if(EXTERNES.includes(url.hostname)){
    // Bibliothèque Supabase et polices : réserve d'abord (elles ne changent pas)
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(n => { if(n.ok || n.type === 'opaque'){ const copie = n.clone(); caches.open(VERSION).then(c => c.put(req, copie)); } return n; })));
  }
});

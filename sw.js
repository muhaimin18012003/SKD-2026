/* =========================================================
   SW.JS — SERVICE WORKER FULL OFFLINE (CAT SKD CPNS 2026)
   ========================================================= */

   const CACHE_NAME = 'cat-skd-2026-v3';
   const CORE_ASSETS = [
     './',
     './index.html',
     './style.css',
     './manifest.json',
     './icon.svg',
     './js/data.js',
     './js/ai-service.js',
     './js/helper.js',
     './js/app.js'
   ];
   
   // Install: simpan semua file inti aplikasi ke cache lokal
   self.addEventListener('install', event => {
     event.waitUntil(
       caches.open(CACHE_NAME)
         .then(cache => cache.addAll(CORE_ASSETS))
         .then(() => self.skipWaiting())
     );
   });
   
   // Activate: bersihkan cache versi lama & langsung ambil alih halaman
   self.addEventListener('activate', event => {
     event.waitUntil(
       caches.keys()
         .then(keys => Promise.all(
           keys
             .filter(key => key !== CACHE_NAME)
             .map(key => caches.delete(key))
         ))
         .then(() => self.clients.claim())
     );
   });
   
   // Fetch: Network-First + Cache Fallback (selalu update saat online, 100% jalan saat offline)
   self.addEventListener('fetch', event => {
     const req = event.request;
     if (req.method !== 'GET') return;
   
     const url = new URL(req.url);
   
     // Jangan pernah cache panggilan Gemini API (selalu langsung ke jaringan)
     if (url.hostname.includes('generativelanguage.googleapis.com')) {
       return;
     }
   
     // Untuk file aplikasi sendiri (same-origin)
     if (url.origin === self.location.origin) {
       event.respondWith(
         fetch(req)
           .then(networkRes => {
             if (networkRes && networkRes.status === 200) {
               const copy = networkRes.clone();
               caches.open(CACHE_NAME).then(cache => cache.put(req, copy));
             }
             return networkRes;
           })
           .catch(() =>
             caches.match(req).then(cached => cached || caches.match('./index.html'))
           )
       );
       return;
     }
   
     // Untuk aset eksternal (seperti Google Fonts): Cache-First agar cepat & tidak error saat offline
     if (url.hostname.includes('fonts.googleapis.com') || url.hostname.includes('fonts.gstatic.com')) {
       event.respondWith(
         caches.match(req).then(cached => {
           if (cached) return cached;
           return fetch(req)
             .then(networkRes => {
               if (networkRes && networkRes.status === 200) {
                 const copy = networkRes.clone();
                 caches.open(CACHE_NAME).then(cache => cache.put(req, copy));
               }
               return networkRes;
             })
             .catch(() => new Response('', { status: 200 }));
         })
       );
     }
   });
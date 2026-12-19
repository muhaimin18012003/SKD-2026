/* =========================================================
   SW.JS — SERVICE WORKER FULL OFFLINE + FIREBASE GUARD
   ========================================================= */

   const CACHE_NAME = 'cat-skd-2026-v6';
   const CORE_ASSETS = [
     './',
     './index.html',
     './style.css',
     './manifest.json',
     './icon.svg',
     './js/data.js',
     './js/ai-service.js',
     './js/helper.js',
     './js/cloud-sync.js',
     './js/figural-svg.js',
     './js/review-drilling.js',
     './js/app.js'
   ];
   
   self.addEventListener('install', event => {
     event.waitUntil(
       caches.open(CACHE_NAME)
         .then(cache => cache.addAll(CORE_ASSETS))
         .then(() => self.skipWaiting())
     );
   });
   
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
   
   self.addEventListener('fetch', event => {
     const req = event.request;
     if (req.method !== 'GET') return;
   
     const url = new URL(req.url);
   
     // Jangan intersep panggilan Gemini API maupun Firebase / Google Auth / Firestore
     if (
       url.hostname.includes('generativelanguage.googleapis.com') ||
       url.hostname.includes('googleapis.com') ||
       url.hostname.includes('firebaseapp.com') ||
       url.hostname.includes('gstatic.com')
     ) {
       return;
     }
   
     // Aset aplikasi sendiri: Network-First saat online, Cache Fallback saat offline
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
   
     // Aset eksternal lain (mis. Google Fonts): Cache-First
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
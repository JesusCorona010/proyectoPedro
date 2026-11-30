// SERVICE WORKER - Magic Star
// Caché estático: archivos base de la app (se guardan al instalar)
// Caché dinámico: lo que se va consultando mientras se usa (API, fuentes, etc.)

const CACHE_ESTATICO = 'magicstar-estatico-v6';
const CACHE_DINAMICO = 'magicstar-dinamico-v6';

const ARCHIVOS_ESTATICOS = [
    '/',
    '/index.html',
    '/css/styles.css',
    '/js/app.js',
    '/js/pwa/registro-sw.js',
    '/js/pwa/datos-locales.js',
    '/js/pwa/sincronizacion.js',
    '/js/pwa/notificaciones.js',
    '/js/pwa/camara-escaner.js',
    '/manifest.json',
    '/icons/icon-192.png',
    '/icons/icon-512.png'
];

// Librerías externas (CDN). Se guardan aparte para que si una falla no se caiga la instalación.
const ARCHIVOS_CDN = [
    'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.0/css/all.min.css',
    'https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js'
];

// INSTALACIÓN: se llena el caché estático
self.addEventListener('install', (e) => {
    e.waitUntil(
        caches.open(CACHE_ESTATICO).then(async (cache) => {
            await cache.addAll(ARCHIVOS_ESTATICOS);
            await Promise.all(ARCHIVOS_CDN.map(url => cache.add(url).catch(() => {})));
        })
    );
    self.skipWaiting();
});

// ACTIVACIÓN: se borran cachés de versiones anteriores
self.addEventListener('activate', (e) => {
    e.waitUntil(
        caches.keys().then(nombres => Promise.all(
            nombres
                .filter(n => n !== CACHE_ESTATICO && n !== CACHE_DINAMICO)
                .map(n => caches.delete(n))
        ))
    );
    self.clients.claim();
});

// Estrategia para la API: primero red, si no hay conexión se usa lo último guardado
async function redPrimero(request) {
    try {
        const respuesta = await fetch(request);

        // Solo se guarda si la respuesta no es un error (404, 500, etc.)
        if(respuesta.status < 400) {
            const cache = await caches.open(CACHE_DINAMICO);
            cache.put(request, respuesta.clone());
        }
        return respuesta;
    } catch (error) {
        const enCache = await caches.match(request);
        if(enCache) return enCache;

        return new Response(
            JSON.stringify({ success: false, offline: true, message: 'Sin conexión', data: [] }),
            { headers: { 'Content-Type': 'application/json' } }
        );
    }
}

// Estrategia para archivos: primero caché, si no está se descarga y se guarda
async function cachePrimero(request) {
    const enCache = await caches.match(request);
    if(enCache) return enCache;

    try {
        const respuesta = await fetch(request);

        if(respuesta.status < 400) {
            const cache = await caches.open(CACHE_DINAMICO);
            cache.put(request, respuesta.clone());
        }
        return respuesta;
    } catch (error) {
        // Si es una página y no hay red, se muestra la app guardada
        if(request.mode === 'navigate') return caches.match('/index.html');
        return new Response('', { status: 503, statusText: 'Sin conexión' });
    }
}

self.addEventListener('fetch', (e) => {
    // Solo se cachean las consultas (GET). Los POST/PUT/DELETE van directo al servidor.
    if(e.request.method !== 'GET') return;

    const url = e.request.url;
    const esApi = url.includes('/productos') || url.includes('/categorias') || url.includes('/ventas');

    if(esApi) {
        e.respondWith(redPrimero(e.request));
    } else {
        e.respondWith(cachePrimero(e.request));
    }
});

// SINCRONIZACIÓN EN SEGUNDO PLANO (Background Sync)
// Se dispara cuando el navegador detecta que regresó la conexión
self.addEventListener('sync', (e) => {
    if(e.tag === 'sync-ventas') {
        e.waitUntil(avisarALaPagina());
    }
});

// El service worker solo avisa a la página, y la página (sincronizacion.js) sube las ventas
async function avisarALaPagina() {
    const clientes = await self.clients.matchAll({ type: 'window' });
    clientes.forEach(c => c.postMessage({ tipo: 'sincronizar' }));
}

// Al tocar una notificación se abre (o enfoca) la app
self.addEventListener('notificationclick', (e) => {
    e.notification.close();
    e.waitUntil(
        self.clients.matchAll({ type: 'window' }).then(clientes => {
            if(clientes.length > 0) return clientes[0].focus();
            return self.clients.openWindow('/');
        })
    );
});
